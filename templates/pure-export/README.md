# pure-export

A `caps: []` Blood library with two C ABI exports, `bob_add` (saturating `u64` addition) and `bob_fnv1a64` (FNV-1a 64 over a byte slice), built as a freestanding WebAssembly module.

```sh
blood test
blood build pure_export --target wasm32-unknown-unknown --release --opt 2 --emit cdylib -o dist/pure_export.wasm
node ../../scripts/call_pure_export.mjs dist/pure_export.wasm
```

The package has no `entry:` field, so the entry `pure_export` is named on the command line.

Measured with Blood 0.0.22: `dist/pure_export.wasm` is 2799 bytes, SHA256 `39e87b884c88ef633747506ac14bdb17cc029b5b3654ca1865fe325a0146c82b`, with 0 imports. Node.js checks passed 4/4. See [WASM-PROBE.md](../../WASM-PROBE.md).
