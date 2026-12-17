# ONE SWEEP: 95,189 IBANs, 0 BigInts, ~48 ms net vs ~72 ms reference-style — sentinel-count mod-97 in a single byte pass

[![make.fun](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9.svg)](https://make.fun/c/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![rank](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/Kikuk00/makefun-u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/rank.svg)](https://make.fun/c/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![reward](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/Kikuk00/makefun-u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/reward.svg)](https://make.fun/c/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)

Validates bulk IBANs (one per line, spaces anywhere, any case) and writes
`CC VALID` / `CC INVALID` / `XX INVALID` per line.

How it is fast:

- One sweep over the input bytes in one small hot function. Scored CPU
  includes the JIT compiler threads, so the loop is kept compact with a
  single emit site and a single skip site; an earlier phased state machine
  with duplicated emit blocks cost ~77 ms of TurboFan compile per run and
  lost to the reference despite a faster core.
- Spaces are skipped and a-z is upper-cased inline: `(b | 32) - 97` lands in
  0..25 exactly for A-Z and a-z, and an unsigned compare rejects every other
  byte (punctuation, non-ASCII) in one test. No regex, no split, no string
  per line.
- The mod-97 order is chars[4..] then chars[0..3], so the body accumulates
  as it is scanned and the first four characters are appended at line end.
  The running value is reduced only once it passes 2e7, keeping every append
  inside int32; chunking to 8e13 with doubles was ~20% slower.
- `count` doubles as the line state: 0..34 is the compact length, 35 is too
  long, 110/111 is CC-known-but-invalid, 200..234 is LF at length count-200,
  300/301 is fewer than two leading letters. Invalid lines skip straight to
  the LF instead of scanning the rest byte by byte.
- Output goes into one preallocated buffer (grown by doubling only for
  mostly-empty inputs) and is written with a single `writeFileSync`.

Measured locally (Node 24, whole-process wall, median of 13 interleaved
runs, startup included): on the 95,189-line practice test this entry took
~180 ms vs ~204 ms for a reference-style byte loop (reduce past 1e7, string
output) and ~446 ms for a naive regex + BigInt version, with a do-nothing
entry at ~132 ms — about 34% faster than reference-style net of null. On a
generated 100,000-line mixed test: ~186 ms vs ~212 ms reference-style and
~513 ms naive (null ~127 ms), about 30% faster net.
