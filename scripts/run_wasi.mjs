#!/usr/bin/env node
// Runs a wasm32-wasip1 module with Node.js built-in WASI (preview1) and relays its stdout and exit code.
// Usage: node --no-warnings scripts/run_wasi.mjs <module.wasm> [args...]
import fs from "node:fs";
import { WASI } from "node:wasi";

const [file, ...args] = process.argv.slice(2);
if (!file) {
  console.error("usage: node scripts/run_wasi.mjs <module.wasm> [args...]");
  process.exit(2);
}
const wasi = new WASI({ version: "preview1", args: [file, ...args], env: {} });
const module = await WebAssembly.compile(fs.readFileSync(file));
const instance = await WebAssembly.instantiate(module, wasi.getImportObject());
const code = wasi.start(instance);
process.exit(typeof code === "number" ? code : 0);
