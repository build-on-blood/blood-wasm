#!/usr/bin/env node
// Loads a freestanding wasm32 cdylib built from templates/pure-export and calls its exports.
// u64 values cross the boundary as BigInt and are normalized with BigInt.asUintN(64).
// blood_alloc(size, align) and blood_free(ptr, size, align) manage slice memory.
// Usage: node scripts/call_pure_export.mjs <module.wasm>
import fs from "node:fs";

const file = process.argv[2];
if (!file) {
  console.error("usage: node scripts/call_pure_export.mjs <module.wasm>");
  process.exit(2);
}
const module = await WebAssembly.compile(fs.readFileSync(file));
const imports = WebAssembly.Module.imports(module);
const instance = await WebAssembly.instantiate(module, {});
const ex = instance.exports;
if (ex.__wasm_call_ctors) ex.__wasm_call_ctors();
const names = WebAssembly.Module.exports(module).map((e) => e.name).sort();
console.log(`imports=${imports.length} exports=${names.join(",")}`);

let failures = 0;
function check(label, got, want) {
  const ok = got === want;
  if (!ok) failures++;
  console.log(`${ok ? "ok" : "FAIL"} ${label}: got ${got} want ${want}`);
}
const u64 = (v) => BigInt.asUintN(64, v);

check("bob_add(2, 3)", u64(ex.bob_add(2n, 3n)), 5n);
check("bob_add saturates", u64(ex.bob_add(18446744073709551615n, 1n)), 18446744073709551615n);

function fnv1a(bytes) {
  let h = 14695981039346656037n;
  for (const b of bytes) h = ((h ^ BigInt(b)) * 1099511628211n) & ((1n << 64n) - 1n);
  return h;
}
const data = new TextEncoder().encode("foobar");
const ptr = ex.blood_alloc(data.length, 1);
new Uint8Array(ex.memory.buffer, ptr, data.length).set(data);
const got = u64(ex.bob_fnv1a64(ptr, data.length));
ex.blood_free(ptr, data.length, 1);
check("bob_fnv1a64(foobar)", got, fnv1a(data));
check("bob_fnv1a64 reference vector", got, 0x85944171f73967e8n);
process.exit(failures === 0 ? 0 : 1);
