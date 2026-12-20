import { createPublicKey } from "node:crypto";
import { pairedReceipt } from "memora-core";
import { verifyReceipt } from "memora-core/receipt";
import paired from "memora-contract/schemas/paired-receipt.schema.json" with { type: "json" };
import legacy from "memora-contract/schemas/receipt-v2.schema.json" with { type: "json" };
import signed from "memora-contract/schemas/receipt-v3.schema.json" with { type: "json" };
import pkg from "../package.json" with { type: "json" };

const obj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const shape = (properties, required = Object.keys(properties)) => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});
const id = { type: ["string", "integer", "null"] };
const run = {
  type: "array",
  minItems: 1,
  items: shape({
    question: { type: "string" },
    expected: id,
    actual: id,
  }),
};
const receiptTypes = [paired, legacy, signed].map(
  (s) => s.properties.schema.const,
);
const tools = [
  {
    name: "memora_compare",
    description:
      "Compare ordered retrieval runs. Returns an unsigned paired receipt. Critical indices start at zero.",
    inputSchema: shape(
      {
        baseline: run,
        candidate: run,
        minAccuracy: { type: "integer", minimum: 0, maximum: 100, default: 0 },
        maxRegressions: { type: "integer", minimum: 0, default: 0 },
        critical: {
          type: "array",
          uniqueItems: true,
          items: { type: "integer", minimum: 0 },
        },
      },
      ["baseline", "candidate"],
    ),
  },
  {
    name: "memora_validate_receipt",
    description:
      "Validate a receipt with Core. Signed v3 requires an independently trusted Ed25519 public PEM. Unsigned receipts do not prove origin.",
    inputSchema: shape(
      {
        receipt: {
          type: "object",
          required: ["schema"],
          properties: { schema: { enum: receiptTypes } },
        },
        publicKeyPem: {
          type: "string",
          description: "Trusted Ed25519 SPKI public key only.",
        },
      },
      ["receipt"],
    ),
  },
];
function requireValid(ok) {
  if (!ok) throw new Error("Invalid input");
}
function execute(tool, args) {
  const schema = tool.inputSchema;
  requireValid(
    obj(args) &&
      schema.required.every((k) => Object.hasOwn(args, k)) &&
      Object.keys(args).every((k) => Object.hasOwn(schema.properties, k)),
  );
  if (tool === tools[0]) {
    const { baseline, candidate, ...policy } = args;
    for (const rows of [baseline, candidate]) {
      requireValid(
        Array.isArray(rows) &&
          rows.every(
            (row) =>
              obj(row) &&
              Object.keys(row).length === 3 &&
              run.items.required.every((k) => Object.hasOwn(row, k)),
          ),
      );
    }
    return pairedReceipt(baseline, candidate, policy);
  }
  const { receipt, publicKeyPem } = args;
  requireValid(receiptTypes.includes(receipt?.schema));
  let key;
  if (receipt.schema === signed.properties.schema.const) {
    requireValid(
      typeof publicKeyPem === "string" &&
        /^-----BEGIN PUBLIC KEY-----\r?\n[A-Za-z0-9+/=\r\n]+-----END PUBLIC KEY-----\s*$/.test(
          publicKeyPem,
        ),
    );
    key = createPublicKey(publicKeyPem);
  } else requireValid(publicKeyPem === undefined);
  const { signatureStatus, payload } = verifyReceipt(receipt, key);
  return { valid: true, signatureStatus, status: payload.status };
}

const versions = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
let mcpStructured = false;
export function dispatch(write, m) {
  const validId = typeof m?.id === "string" || Number.isSafeInteger(m?.id);
  const reply = (body) =>
    write({ jsonrpc: "2.0", id: validId ? m.id : null, ...body });
  const fail = (code, message) => reply({ error: { code, message } });
  if (
    !obj(m) ||
    m.jsonrpc !== "2.0" ||
    typeof m.method !== "string" ||
    ("id" in m && !validId)
  )
    return fail(-32600, "Invalid request");
  if (!validId) return;
  const ok = (result) => reply({ result });
  const p = m.params;
  switch (m.method) {
    case "initialize":
      if (typeof p?.protocolVersion !== "string")
        return fail(-32602, "Missing protocol version");
      mcpStructured = !versions.slice(2).includes(p.protocolVersion);
      return ok({
        protocolVersion: versions.includes(p.protocolVersion)
          ? p.protocolVersion
          : versions[0],
        capabilities: { tools: {} },
        serverInfo: { name: pkg.name, version: pkg.version },
      });
    case "ping":
      return ok({});
    case "tools/list":
      return ok({ tools });
    case "tools/call": {
      const tool = tools.find((t) => t.name === p?.name);
      if (!tool) return fail(-32602, "Unknown tool");
      try {
        const result = execute(tool, p.arguments);
        return ok({
          content: [{ type: "text", text: JSON.stringify(result) }],
          ...(mcpStructured ? { structuredContent: result } : {}),
        });
      } catch {
        return ok({
          isError: true,
          content: [
            {
              type: "text",
              text: "Invalid input or receipt verification failed. Stop and review.",
            },
          ],
        });
      }
    }
    default:
      return fail(-32601, "Unknown method");
  }
}
