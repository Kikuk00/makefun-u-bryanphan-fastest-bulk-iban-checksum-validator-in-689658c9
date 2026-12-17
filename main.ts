import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

// One sweep over the input bytes, one small hot function: scored CPU includes
// the JIT compiler threads, so the loop is kept compact with a single emit
// site and a single skip site instead of a phased state machine.
//
// The b < 33 test deliberately comes before the digit test even though
// digits are ~68% of practice bytes: hoisting the digit test first measured
// ~8 ms slower whole-process on p1 (median of 26 interleaved runs), so the
// branch order is a measured choice, not an oversight. Spaces are skipped
// and a-z is upper-cased inline: (b | 32) - 97 lands in
// 0..25 exactly for A-Z and a-z, and the unsigned compare rejects every
// other byte (punctuation and non-ASCII bytes included) in one test. The
// mod-97 order is chars[4..] then chars[0..3], so the body accumulates as it
// is scanned and the first four characters are appended at the end of the
// line. The running value is reduced only once it passes 2e7: before an
// append it is at most 2e7, so a letter append (x100 + 35) stays inside
// int32 and the arithmetic never leaves the fast integer path.
//
// `count` doubles as the line state. A plain 0..34 is the compact length so
// far; anything above 34 ends the line at the single emit block below:
// 35 = a 35th character (too long), 110/111 = CC known but invalid (a letter
// in the check digits, or punctuation / a non-ASCII byte inside), 200..234 =
// LF reached with length count-200, 300/301 = fewer than two leading
// letters (XX). Invalid lines skip to the LF instead of scanning the rest
// byte by byte. Output goes into one preallocated buffer, grown by doubling
// only if a test is mostly empty lines.
function core(buf) {
  const n = buf.length;
  let out = Buffer.allocUnsafe(n > 2048 ? n >> 1 : 1024);
  let o = 0, count = 0, val = 0;
  let cc0 = 88, cc1 = 88, v0 = 0, v1 = 0, cd0 = 0, cd1 = 0;
  for (let i = 0; i < n; i++) {
    const b = buf[i];
    if (b < 33) {
      if (b !== 10) continue;
      count += 200;
    } else {
      const d = b - 48;
      if ((d >>> 0) < 10) {
        if (count >= 4) {
          val = val * 10 + d;
          if (val > 20000000) val %= 97;
        } else if (count >= 2) {
          if (count === 2) cd0 = d; else cd1 = d;
        } else count = 300;
        count++;
      } else {
        const t = (b | 32) - 97;
        if ((t >>> 0) < 26) {
          if (count >= 4) {
            val = val * 100 + t + 10;
            if (val > 20000000) val %= 97;
          } else if (count < 2) {
            if (count === 0) { cc0 = t + 65; v0 = t + 10; }
            else { cc1 = t + 65; v1 = t + 10; }
          } else count = 110;
          count++;
        } else count = count < 2 ? 300 : 110;
      }
    }
    if (count > 34) {
      let valid = 0;
      if (count >= 215 && count <= 234) {
        val %= 97;
        val = ((val * 100 + v0) * 100 + v1) * 10 + cd0;
        val = val * 10 + cd1;
        if (val % 97 === 1) valid = 1;
      }
      if (o + 11 > out.length) { const g = Buffer.allocUnsafe(out.length * 2); out.copy(g, 0, 0, o); out = g; }
      out[o] = count > 234 || count === 200 || count === 201 ? 88 : cc0;
      out[o + 1] = count > 234 || count === 200 || count === 201 ? 88 : cc1;
      out[o + 2] = 32;
      if (valid) {
        out[o + 3] = 86; out[o + 4] = 65; out[o + 5] = 76;
        out[o + 6] = 73; out[o + 7] = 68; out[o + 8] = 10;
        o += 9;
      } else {
        out[o + 3] = 73; out[o + 4] = 78; out[o + 5] = 86; out[o + 6] = 65;
        out[o + 7] = 76; out[o + 8] = 73; out[o + 9] = 68; out[o + 10] = 10;
        o += 11;
      }
      if (count < 200 || count > 234) while (i < n && buf[i] !== 10) i++;
      count = 0; val = 0;
    }
  }
  return out.subarray(0, o);
}
const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir).find((f) => f.endsWith('.in'));
writeFileSync(outDir + '/' + name.slice(0, -3) + '.out', core(readFileSync(inDir + '/' + name)));
