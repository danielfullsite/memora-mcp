import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { signReceipt } from "memora-core/receipt";
import { dispatch } from "../src/protocol.js";

const init = {
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: "2025-11-25",
    capabilities: {},
    clientInfo: { name: "test", version: "1" },
  },
};
const base = [
  { question: "alpha", expected: "a", actual: "a" },
  { question: "beta", expected: null, actual: "x" },
];
const changed = [
  { ...base[0], actual: "x" },
  { ...base[1], actual: null },
];
const call = (name, args) => ({
  jsonrpc: "2.0",
  id: 3,
  method: "tools/call",
  params: { name, arguments: args },
});
function run(message) {
  let reply;
  dispatch((m) => {
    reply = m;
  }, message);
  return reply;
}
const compare = (candidate, opts = {}) =>
  run(call("memora_compare", { baseline: base, candidate, ...opts })).result;
const validate = (receipt, opts = {}) =>
  run(call("memora_validate_receipt", { receipt, ...opts })).result;
const read = (r) => JSON.parse(r.content[0].text);
function pipe(lines) {
  const p = spawnSync(process.execPath, ["bin/memora-mcp.mjs"], {
    input:
      lines
        .map((x) => (typeof x === "string" ? x : JSON.stringify(x)))
        .join("\n") + "\n",
    encoding: "utf8",
    timeout: 5000,
  });
  assert.equal(p.status, 0, p.stderr);
  assert.equal(p.stderr, "");
  return p.stdout
    .trim()
    .split("\n")
    .map((x) => JSON.parse(x));
}
test("stdio handshake, notification, discovery and call", () => {
  const replies = pipe([
    init,
    { jsonrpc: "2.0", method: "notifications/initialized" },
    { jsonrpc: "2.0", id: 2, method: "tools/list" },
    call("memora_compare", { baseline: base, candidate: changed }),
  ]);
  assert.equal(replies.length, 3);
  assert.equal(replies[0].result.serverInfo.version, "0.2.0-rc.1");
  assert.deepEqual(
    replies[1].result.tools.map((t) => t.name),
    ["memora_compare", "memora_validate_receipt"],
  );
  assert.equal(replies[2].result.structuredContent.regressions, 1);
});
test("equal accuracy can still fail", () => {
  const r = read(compare(changed));
  assert.equal(r.status, "FAIL");
  assert.equal(r.regressions, 1);
  assert.equal(r.fixes, 1);
  assert.equal(r.correct, r.baselineCorrect);
  assert.ok(!JSON.stringify(r).includes("alpha"));
});
test("policy and zero-based critical indices", () => {
  assert.equal(read(compare(base)).status, "PASS");
  assert.equal(read(compare(changed, { maxRegressions: 1 })).status, "PASS");
  assert.equal(
    read(compare(changed, { maxRegressions: 1, critical: [0] })).status,
    "FAIL",
  );
  assert.equal(read(compare(base, { minAccuracy: 90 })).status, "FAIL");
});
test("reject malformed or mismatched cases", () => {
  for (const r of [
    compare([]),
    compare([...base].reverse()),
    compare(base, { other: 1 }),
    compare(base, { minAccuracy: 101 }),
  ])
    assert.equal(r.isError, true);
});
test("unsigned is distinct from verified", () => {
  const receipt = read(compare(base));
  assert.equal(read(validate(receipt)).signatureStatus, "unsigned");
  assert.equal(validate({ ...receipt, correct: 99 }).isError, true);
});
test("signed failure stays a failure, tampering and missing key stop verification", () => {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const opts = {
    publicKeyPem: publicKey.export({ format: "pem", type: "spki" }),
  };
  const signed = signReceipt(read(compare(changed)), privateKey);
  assert.deepEqual(read(validate(signed, opts)), {
    valid: true,
    signatureStatus: "verified",
    status: "FAIL",
  });
  assert.equal(validate(signed).isError, true);
  signed.payload = read(compare(base));
  assert.equal(validate(signed, opts).isError, true);
});
test("malformed frames recover, unknown tool rejected", () => {
  const r = pipe([
    "{",
    "x".repeat(65537),
    call("unknown", {}),
    { jsonrpc: "2.0", id: 4, method: "ping" },
  ]);
  assert.deepEqual(
    r.slice(0, 3).map((x) => x.error.code),
    [-32700, -32600, -32602],
  );
  assert.deepEqual(r[3].result, {});
});
