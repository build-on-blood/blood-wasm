# Blood Wasm

> WebAssembly builds for the [Blood programming language](https://github.com/anomalyco/blood): target probes, starter templates, and runtime checks.

Maintained by [Build on Blood (BoB)](https://github.com/build-on-blood). **Blood in, Blood out.**

This is an R&D lane. Blood 0.0.22 emits WebAssembly today when a Wasm target is selected with `--target`. The measured evidence is in [WASM-PROBE.md](WASM-PROBE.md).

## Measured status

Evidence class: **MEASURED**. Toolchain: `blood 0.0.22 (#22a8a91f, store vintage #97d9c993)`, compiler SHA256 `00ef5d447d5caaf6ee633e00cf645aeb4904c7fd9f0e381145721d99067bfc88`, linker `Debian LLD 19.1.7`. Runtime: Node.js v24.24.0. Host: Linux 6.12.115+ x86_64.

| Template | Target | Result | Size (bytes) | SHA256 | Dual build byte-identical | Runtime check |
| --- | --- | --- | --- | --- | --- | --- |
| [hello-wasi](templates/hello-wasi/) | `wasm32-wasip1` | wasm module, exit 0 | 4660 | `6680e9c2458e9b754a26a07babeef5d08e6e905a5f854764a3ce8fe3e7cc2fdc` | yes | Node.js WASI printed `hello from blood wasm`, exit 0 |
| [hello-wasi](templates/hello-wasi/) | `wasm32-unknown-unknown` | wasm module, exit 0 | 3670 | `541ae0725914e95e9bda1bfe338e9de650c8e7dfdd0c85c7dc490e715cef57e5` | yes | not executed (freestanding, exports `main`) |
| [pure-export](templates/pure-export/) | `wasm32-unknown-unknown`, `--emit cdylib` | wasm module, exit 0, 0 imports | 2799 | `39e87b884c88ef633747506ac14bdb17cc029b5b3654ca1865fe325a0146c82b` | yes | Node.js called `bob_add` and `bob_fnv1a64`, 4/4 checks passed |

`--emit wasm` is not a valid emit kind (exit 2). Use `--target wasm32-wasip1` or `--target wasm32-unknown-unknown`.

## Quick start

Requires Blood 0.0.22, `wasm-ld`, and Node.js 22+ for the runtime checks.

```sh
cd templates/hello-wasi
blood build --target wasm32-wasip1 --release --opt 2 -o hello_wasi.wasm
node --no-warnings ../../scripts/run_wasi.mjs hello_wasi.wasm

cd ../pure-export
blood build pure_export --target wasm32-unknown-unknown --release --opt 2 --emit cdylib -o pure_export.wasm
node ../../scripts/call_pure_export.mjs pure_export.wasm
```

Re-run the full probe: `python3 scripts/probe_wasm.py`.

## Roadmap

1. Run the templates in a browser host and in a second WASI runtime, and record receipts.
2. Measure module sizes against native builds and record them with the evidence rules in ORG-RULES.md.
3. Build a `caps: []` cage from blood-cages for `wasm32-unknown-unknown` and compare its results with the native `cdylib`.
4. Add a reproducible-build check across two machines.

## License

[MIT](LICENSE)

## Zero-server Wasm policy playground

[`playground/`](playground/) embeds all 6 pure `caps: []` Blood security cages (36,721 B total Wasm, **0 imports** each, zero external CDNs) with an interactive dark/red BoB UI.

```sh
node playground/verify_playground.mjs
```
