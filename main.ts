// Fastest Bulk IBAN Checksum Validator in Node.
//
// Reads one candidate IBAN per line from the single case
// file in /input and writes "<CC> VALID" or "<CC> INVALID"
// (or "XX INVALID" when fewer than two leading ASCII
// letters survive cleaning) per line to the matching file
// in /output.  Run by hand with no /input case it reads
// stdin and writes stdout, so the public sample works as
// `node main.ts < sample.txt`.
//
// Rules (ISO 13616): strip spaces, uppercase; valid iff the
// length is 15..34, the shape is two letters, two digits,
// then alphanumerics, and the rearranged number (first four
// characters moved to the end, A-Z as 10-35) is 1 mod 97.
//
// Speed: one read, one split, then a single character pass
// per line that cleans, shape-checks and stores char codes;
// the mod-97 fold runs over the stored codes with no regex,
// no BigInt and no per-line allocation beyond the cleaned
// code array, which is reused across lines.

import {
  chmodSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";

// Reused scratch for one cleaned line's char codes (an IBAN
// is at most 34 long, but invalid lines may be longer; the
// array simply grows to the longest line seen).
const codes = [];

function judge(line) {
  // Clean: drop spaces, fold a-z to A-Z, keep everything
  // else as-is so the shape check below can reject it.
  let len = 0;
  for (let i = 0; i < line.length; i++) {
    let c = line.charCodeAt(i);
    if (c === 32) continue; // space
    if (c >= 97 && c <= 122) c -= 32; // a-z -> A-Z
    codes[len++] = c;
  }

  // Country code: the first two cleaned characters when both
  // are ASCII letters, else the XX placeholder.
  const isLetter = (c) => c >= 65 && c <= 90; // A-Z only
  const cc =
    len >= 2 && isLetter(codes[0]) && isLetter(codes[1])
      ? String.fromCharCode(codes[0], codes[1])
      : "XX";

  // Shape: 15..34 chars, [A-Z]{2} then [0-9]{2} then
  // [A-Z0-9]+.  Anything else is invalid without mod work.
  if (len < 15 || len > 34) return cc + " INVALID";
  if (!isLetter(codes[0]) || !isLetter(codes[1])) {
    return cc + " INVALID";
  }
  const isDigit = (c) => c >= 48 && c <= 57;
  if (!isDigit(codes[2]) || !isDigit(codes[3])) {
    return cc + " INVALID";
  }
  for (let i = 4; i < len; i++) {
    const c = codes[i];
    if (!isDigit(c) && !isLetter(c)) return cc + " INVALID";
  }

  // Mod-97 over the rearrangement: positions 4..len-1, then
  // 0..3.  Digits fold one decimal place, letters two
  // (A=10 .. Z=35), keeping the remainder tiny throughout.
  let rem = 0;
  for (let k = 0; k < len; k++) {
    const c = codes[k < len - 4 ? k + 4 : k - (len - 4)];
    if (c <= 57) {
      rem = (rem * 10 + (c - 48)) % 97;
    } else {
      rem = (rem * 100 + (c - 55)) % 97; // A(65) -> 10
    }
  }
  return cc + (rem === 1 ? " VALID" : " INVALID");
}

function solve(text) {
  if (text === "") return "";
  const lines = text.split("\n");
  // A final newline terminates the last line; it does not
  // start an extra empty candidate.
  if (lines[lines.length - 1] === "") lines.pop();
  const out = new Array(lines.length);
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    if (line.endsWith("\r")) line = line.slice(0, -1);
    out[i] = judge(line);
  }
  return out.join("\n") + "\n";
}

function main() {
  const argv = process.argv;
  if (argv.length > 3) {
    writeFileSync(argv[3], solve(readFileSync(argv[2], "utf8")), {
      mode: 0o644,
    });
    chmodSync(argv[3], 0o644);
    return;
  }
  let names = [];
  try {
    names = readdirSync("/input")
      .filter((f) => f.endsWith(".in"))
      .sort();
  } catch {
    names = [];
  }
  if (names.length) {
    const text = readFileSync("/input/" + names[0], "utf8");
    const outPath = "/output/" + names[0].slice(0, -3) + ".out";
    writeFileSync(outPath, solve(text), { mode: 0o644 });
    chmodSync(outPath, 0o644);
  } else {
    process.stdout.write(solve(readFileSync(0, "utf8")));
  }
}

main();
