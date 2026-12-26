# Memora MCP

> **Part of [Memora Checks](https://github.com/danielfullsite/memora-checks)**, the canonical repository: README, examples, benchmark replay, issues and discussions live there. This repository holds the stdio MCP server built on the same checks. Star and file issues on memora-checks so everything stays in one place.

Two local tools over stdio. Node.js 22.13+ and npm are required. No account or credentials. The first install downloads the package and its two pinned dependencies. The server makes no network requests. Your client may send tool arguments and results to a model, so use opaque IDs and keep sensitive inputs out of prompts.

## Glama listing

[![Memora MCP server on Glama](https://glama.ai/mcp/servers/danielfullsite/memora-mcp/badges/score.svg)](https://glama.ai/mcp/servers/danielfullsite/memora-mcp)

Before installing, you can [browse the server's tools and quality score on Glama](https://glama.ai/mcp/servers/danielfullsite/memora-mcp) and try it online with the [MCP Inspector](https://glama.ai/mcp/inspector).

## Which check should I run?

If your client shows `memora_compare`, follow [Install and connect](#install-and-connect) below for this local server.

If you already use [Memora in Claude](https://claude.ai/directory/memora) or [Memora Checks in Dify](https://marketplace.dify.ai/plugin/danielfullsite/memora_checks), [download First Check](https://github.com/danielfullsite/memora-checks/raw/refs/heads/main/docs/first-check.html) and open the HTML file locally. The worksheet formats inputs for those two integrations. Their schemas differ from this server's.

| Tool | Copy from the worksheet | Sample → corrected |
| --- | --- | --- |
| Claude · `memora_check` | Claude request | HOLD → PASS |
| Dify · Compare Retrieval Revisions | Baseline JSON and Candidate JSON, Top K = 1 | BLOCK → PASS |

For your own run, pick one question with a reviewed source. Assign anonymous IDs to each revision offline. Enter the approved ID and the first result from each run. Keep customer text and credentials out of the worksheet and chat. Only paste authorized IDs into the service you choose. The result covers the first retrieved source for one question.

[Share an optional outcome or ask for help](https://github.com/danielfullsite/memora-checks/issues/4#issuecomment-8100473987) with just the tool, sample or own case, and outcome. Omit IDs and raw outputs.

## Install and connect

After publication, use `npx --yes memora-eval-mcp@0.2.0-rc.2`. The process waits silently for newline-delimited JSON-RPC. The executable installed by this package is `memora-mcp`. Always specify the package name shown here when using npx.

For Claude Code (project .mcp.json) or Cursor (.cursor/mcp.json), merge this entry into your configuration.

```json
{"mcpServers":{"memora":{"command":"npx","args":["--yes","memora-eval-mcp@0.2.0-rc.2"]}}}
```

For Codex CLI use the command below.

```sh
codex mcp add memora -- npx --yes memora-eval-mcp@0.2.0-rc.2
```

Alternatively use the native ~/.codex/config.toml format.

```toml
[mcp_servers.memora]
command = "npx"
args = ["--yes", "memora-eval-mcp@0.2.0-rc.2"]
```

## Reproduce before publication

In a clean checkout, run `npm ci --ignore-scripts`, then `node --test`. To use this checkout in any client set command to `node` and args to an array containing the absolute path to bin/memora-mcp.mjs.

```sh
node bin/memora-mcp.mjs <<'JSON'
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","clientInfo":{"name":"local","version":"1"},"capabilities":{}}}
{"jsonrpc":"2.0","method":"notifications/initialized"}
{"jsonrpc":"2.0","id":2,"method":"tools/list"}
{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"memora_compare","arguments":{"baseline":[{"question":"q","expected":"a","actual":"a"}],"candidate":[{"question":"q","expected":"a","actual":"b"}]}}}
JSON
```

Expect two tools. The last reply contains an unsigned memora.paired.v1 receipt with status FAIL, total 1, regressions 1 and fixes 0. Pass that receipt object as the receipt argument to memora_validate_receipt. Expect valid true, signatureStatus unsigned and status FAIL.

## Tools

- **memora_compare** requires baseline and candidate arrays with identical questions, ordering and expected IDs. Each row has question (string), expected and actual (document ID or null for abstention). Optional minAccuracy is an integer percent from 0 to 100, maxRegressions a nonnegative integer (both default 0), and critical an array of unique zero-based row indices (default empty). A critical miss always fails. Receipt indices start at 1.
- **memora_validate_receipt** takes receipt (paired v1, legacy v2 or signed v3). Supply publicKeyPem only for v3, using an independently trusted Ed25519 SPKI public key. Never paste private keys. A verified signature authenticates the normalized payload against that key. Check status, origin, scope and freshness separately. Treat tool errors as a stop. Limit each request to 64 KiB.

## Español

Usa Node.js 22.13 o posterior y npm. Para probar antes de publicar, ejecuta los pasos de instalación local y el bloque JSON anterior. Al cambiar la respuesta correcta por otra, memora_compare devuelve FAIL con una regresión. Pasa el recibo completo a memora_validate_receipt. Un recibo válido puede documentar un fallo. Para v3 aporta la clave pública de confianza obtenida por otra vía. El servidor sólo usa stdio. El cliente puede compartir los argumentos con su modelo.

## Publishing / Publicación

For memora-eval-mcp, use the npm GitHub Actions trusted publisher with owner danielfullsite, repository memora-mcp, workflow release.yml and environment npm. Protect the environment for reviewed version tags only. Starting with RC2, a matching version tag on main triggers publication via OIDC with provenance. Prereleases use the next channel. Manual workflow runs only build.

Desde RC2, el tag de versión correspondiente en main activa la publicación de memora-eval-mcp mediante OIDC con procedencia verificable. Las versiones candidatas usan el canal next. La ejecución manual sólo compila.

Copyright 2026 Daniel Ramonfaur · [Apache License 2.0](LICENSE)
