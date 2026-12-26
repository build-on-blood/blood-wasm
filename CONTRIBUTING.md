# Contributing to Blood Wasm

Thank you for helping build a clean, neutral, open-source ecosystem for Blood.

The organization-wide rules for branches, repository names, topics, labels, releases, licensing, security hygiene, and benchmark evidence are in [ORG-RULES.md](https://github.com/build-on-blood/.github/blob/main/ORG-RULES.md). The organization-wide contributor path is in the [.github CONTRIBUTING](https://github.com/build-on-blood/.github/blob/main/CONTRIBUTING.md). If this file and those ever disagree, `ORG-RULES.md` wins.

## Before you start

1. Read the [Code of Conduct](https://github.com/build-on-blood/.github/blob/main/CODE_OF_CONDUCT.md).
2. For anything larger than a small fix, open an issue or Discussion first so maintainers can confirm the approach.
3. Look for issues labeled `good first issue` or `help wanted`.

## Local setup

Requires Blood `0.0.22`, `wasm-ld`, and Node.js 22+ for the runtime checks (the version this repository's measured evidence is recorded against; see [WASM-PROBE.md](WASM-PROBE.md)).

Re-run the full probe from the repository root:

```sh
python3 scripts/probe_wasm.py
```

Build and run a template by hand:

```sh
cd templates/hello-wasi
blood build --target wasm32-wasip1 --release --opt 2 -o hello_wasi.wasm
node --no-warnings ../../scripts/run_wasi.mjs hello_wasi.wasm

cd ../pure-export
blood build pure_export --target wasm32-unknown-unknown --release --opt 2 --emit cdylib -o pure_export.wasm
node ../../scripts/call_pure_export.mjs pure_export.wasm
```

`--emit wasm` is not a valid emit kind (exit 2). Use `--target wasm32-wasip1` or `--target wasm32-unknown-unknown`.

## Evidence rules

- This is an R&D lane. Measured status in the README records the toolchain, linker, runtime, host, module sizes, and SHA256 digests, and whether the dual build was byte-identical.
- A template is only "working" when its runtime check actually ran. If a module was built but not executed, say so, the way the README does for the freestanding `hello-wasi` build.
- Do not edit measured numbers, digests, or version pins without a fresh measured run to cite.

## Workflow

1. Fork the repository and create a branch from `main`:
   ```sh
   git switch -c feat/short-description
   ```
2. Make your change. Keep it focused on one thing.
3. Run `python3 scripts/probe_wasm.py` (and the playground check `node playground/verify_playground.mjs` if you touched the playground) and paste the output into the pull request.
4. Open a pull request against `main`. Say what changed, how you verified it, and which Blood version you used.

— BoB Maintainers
