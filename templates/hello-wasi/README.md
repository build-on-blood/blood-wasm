# hello-wasi

A minimal Blood program that writes one line to standard output. It declares `caps: [.Stdio]`.

```sh
blood test
blood build --target wasm32-wasip1 --release --opt 2 -o dist/hello_wasi.wasm
node --no-warnings ../../scripts/run_wasi.mjs dist/hello_wasi.wasm
```

Measured with Blood 0.0.22: `dist/hello_wasi.wasm` is 4660 bytes, SHA256 `6680e9c2458e9b754a26a07babeef5d08e6e905a5f854764a3ce8fe3e7cc2fdc`, and Node.js WASI printed `hello from blood wasm`. Building the same source with `--target wasm32-unknown-unknown` produced a 3670 byte freestanding module. See [WASM-PROBE.md](../../WASM-PROBE.md).
