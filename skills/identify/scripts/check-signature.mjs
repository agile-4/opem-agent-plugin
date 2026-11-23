#!/usr/bin/env node
// Recomputes Opem's identity signature so a server's output can be compared line by line, and
// checks the known-answer vectors in ../references/identity-vectors.json.
//
//   node check-signature.mjs --vectors
//   OPEM_VERIFICATION_SECRET=vs_… node check-signature.mjs <id> [email] [roles, comma-separated] [signedAt]
//   OPEM_VERIFICATION_SECRET=vs_… node check-signature.mjs <id> [email] [roles] [signedAt] --expect <hex>
//
// --vectors proves this script against the vectors, not the developer's code. The developer's own
// helper is proven by calling it with the vectors' secret (`secret` in identity-vectors.json,
// vs_test_secret) and each vector's id, email, roles and signedAt, and comparing what it returns
// with the vector's signature.
//
// --expect takes the signature the developer's server produced for the same inputs. It prints
// "match" and exits 0 when the two are equal; otherwise it recomputes the signature under each
// usual mistake (the email not lower-cased, the roles not sorted, roles without the signedAt line,
// signedAt in milliseconds, a trailing newline, no newline after the id, the id alone, base64 or
// upper-case hex), names the one that matches, and exits 1. A signature is not a secret, so it may
// go on the command line; the secret still comes only from the environment.
//
// The secret comes from the environment, never from the command line, so it stays out of shell
// history and agent transcripts.
//
// The string signed is the id, a newline and the lower-cased email (nothing after the newline
// without an email); with roles, a newline, the roles sorted and comma-joined, a newline and
// signedAt. HMAC-SHA256 with the verification secret, as lowercase hex.
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export function canonical({ id, email, roles, signedAt }) {
  let text = `${id}\n${(email ?? "").toLowerCase()}`;
  const sorted = [...(roles ?? [])].sort();
  if (sorted.length > 0) {
    if (signedAt === undefined || signedAt === null)
      throw new Error("signedAt is needed with roles");
    text += `\n${sorted.join(",")}\n${signedAt}`;
  }
  return text;
}

const hmac = (text, secret) => createHmac("sha256", secret).update(text, "utf8").digest();

export function sign(identity, secret) {
  return hmac(canonical(identity), secret).toString("hex");
}

/**
 * The strings a server signs by mistake instead of the canonical one, each with what went wrong;
 * only those that differ from the canonical string for these inputs.
 */
export function mistakes({ id, email, roles, signedAt }) {
  const typed = email ?? "";
  const lower = typed.toLowerCase();
  const given = roles ?? [];
  const sorted = [...given].sort();
  const right = canonical({ id, email, roles, signedAt });
  const candidates = [
    [
      "the email was signed as typed, not lower-cased",
      canonical({ id, email: null, roles, signedAt }).replace(/\n/, () => `\n${typed}`),
    ],
  ];
  if (given.length > 0) {
    candidates.push(
      [
        "the roles were signed in the order given, not sorted",
        `${id}\n${lower}\n${given.join(",")}\n${signedAt}`,
      ],
      ["the roles were signed without the signedAt line", `${id}\n${lower}\n${sorted.join(",")}`],
      ["the roles and signedAt were left out of the signed string", `${id}\n${lower}`],
      [
        "signedAt was signed in milliseconds, not unix seconds",
        `${id}\n${lower}\n${sorted.join(",")}\n${Number(signedAt) * 1000}`,
      ],
    );
  }
  candidates.push(["the signed string ends with a newline", `${right}\n`]);
  if (typed === "") {
    candidates.push([
      "there is no newline after the id; it is needed even without an email",
      given.length > 0 ? `${id}\n${sorted.join(",")}\n${signedAt}` : id,
    ]);
  }
  candidates.push(["only the id was signed", id]);
  const seen = new Set([right]);
  return candidates.filter(([, text]) => {
    if (seen.has(text)) return false;
    seen.add(text);
    return true;
  });
}

const ENCODINGS = [
  ["hex", (digest) => digest.toString("hex"), ""],
  [
    "HEX",
    (digest) => digest.toString("hex").toUpperCase(),
    "the signature is upper-case hex, not lower-case",
  ],
  ["base64", (digest) => digest.toString("base64"), "the signature is base64, not hex"],
  ["base64url", (digest) => digest.toString("base64url"), "the signature is base64url, not hex"],
];

/** What the expected signature matches: null for the right one, else the mistake that explains it. */
export function diagnose(identity, secret, expected) {
  const wanted = expected.trim();
  const strings = [["", canonical(identity)], ...mistakes(identity)];
  for (const [mistake, text] of strings) {
    const digest = hmac(text, secret);
    for (const [, encode, encoding] of ENCODINGS) {
      if (encode(digest) !== wanted) continue;
      if (!mistake && !encoding) return { match: true };
      return {
        match: false,
        mistake: [mistake, encoding].filter(Boolean).join(", and "),
        text,
      };
    }
  }
  return { match: false, mistake: null };
}

const NO_KNOWN_MISTAKE =
  "no known mistake matches: the secret differs (rotated, or another project's or environment's), the id or email differ from what the page sends, or more than one of the usual mistakes was made";

const args = process.argv.slice(2);
if (args[0] === "--vectors") {
  const path = join(dirname(fileURLToPath(import.meta.url)), "../references/identity-vectors.json");
  const { secret, vectors } = JSON.parse(readFileSync(path, "utf8"));
  let failed = 0;
  for (const vector of vectors) {
    const actual = sign(vector, secret);
    const ok = actual === vector.signature;
    if (!ok) failed += 1;
    console.log(`${ok ? "ok  " : "FAIL"} ${JSON.stringify(canonical(vector))} -> ${actual}`);
  }
  console.log(failed === 0 ? `${vectors.length} vectors pass` : `${failed} vector(s) fail`);
  process.exit(failed === 0 ? 0 : 1);
}

const USAGE =
  "usage: check-signature.mjs --vectors | <id> [email] [roles,comma] [signedAt] [--expect <signature>]";
const at = args.indexOf("--expect");
let expected;
if (at !== -1) {
  expected = args[at + 1];
  if (!expected || expected === "--vectors" || expected === "--expect") {
    console.error(USAGE);
    process.exit(2);
  }
  args.splice(at, 2);
}
const [id, email, roles, signedAt] = args;
const secret = process.env.OPEM_VERIFICATION_SECRET;
if (!id) {
  console.error(USAGE);
  process.exit(2);
}
if (!secret) {
  console.error(
    "Set OPEM_VERIFICATION_SECRET in the environment; the secret is never passed on the command line.",
  );
  process.exit(2);
}
const identity = {
  id,
  email: email && email !== "-" ? email : null,
  roles: roles && roles !== "-" ? roles.split(",").filter(Boolean) : [],
  signedAt: signedAt ? Number(signedAt) : undefined,
};
if (identity.roles.length > 0 && identity.signedAt === undefined) {
  console.error("signedAt is needed with roles: pass it after the roles, in unix seconds.");
  process.exit(2);
}
console.log(`string:    ${JSON.stringify(canonical(identity))}`);
console.log(`signature: ${sign(identity, secret)}`);
if (expected !== undefined) {
  console.log(`expected:  ${expected}`);
  const found = diagnose(identity, secret, expected);
  if (found.match) {
    console.log("match");
    process.exit(0);
  }
  console.log(
    found.mistake
      ? `no match: ${found.mistake} (the server signed ${JSON.stringify(found.text)})`
      : `no match: ${NO_KNOWN_MISTAKE}.`,
  );
  process.exit(1);
}
