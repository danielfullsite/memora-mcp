#!/usr/bin/env node
import { once } from "node:events";
import { dispatch } from "../src/protocol.js";

const limit = 64 * 1024;
const decoder = new TextDecoder("utf-8", { fatal: true });
const current = Buffer.alloc(limit);
let length = 0;
let overflow = false;

function fault(code, message) {
  return { jsonrpc: "2.0", id: null, error: { code, message } };
}
function respond() {
  if (overflow) return fault(-32600, "Message exceeds 64 KiB.");
  let message;
  try {
    message = JSON.parse(decoder.decode(current.subarray(0, length)));
  } catch {
    return fault(-32700, "Parse error.");
  }
  let output;
  try {
    dispatch((value) => {
      output = value;
    }, message);
    return output;
  } catch {
    return fault(-32603, "Internal error.");
  }
}

for await (const data of process.stdin) {
  for (const byte of data) {
    if (byte !== 10) {
      if (length < limit) current[length++] = byte;
      else overflow = true;
      continue;
    }
    const output = respond();
    current.fill(0, 0, length);
    length = 0;
    overflow = false;
    if (output && !process.stdout.write(JSON.stringify(output) + "\n")) {
      await once(process.stdout, "drain");
    }
  }
}
