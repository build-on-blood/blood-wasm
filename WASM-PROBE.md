# Wasm probe: Blood 0.0.22

Evidence class: **MEASURED**. Receipt: [results/wasm-probe-20261225.json](results/wasm-probe-20261225.json). Reproduction: `python3 scripts/probe_wasm.py`.

## Toolchain

| Item | Value |
| --- | --- |
| `blood --version` | `blood 0.0.22 (#22a8a91f, store vintage #97d9c993)` |
| SHA256 of the `blood` compiler binary | `00ef5d447d5caaf6ee633e00cf645aeb4904c7fd9f0e381145721d99067bfc88` |
| `wasm-ld --version` | `Debian LLD 19.1.7` |
| Runtime used to execute modules | Node.js v24.24.0 (built-in `node:wasi`, preview1) |
| Host | Linux 6.12.115+ x86_64 |

## Finding

Blood 0.0.22 **does emit WebAssembly**. Wasm is selected with `--target`, not with `--emit`.

- `blood --help` describes build as "compile binary, shared lib, wasm, or IR".
- `blood build --help` lists `--emit exe|dylib|cdylib|staticlib|ir` and `--target TRIPLE`. `--emit` has no `wasm` value.
- `blood build --emit wasm` exits 2 with: `build wants exe, dylib, cdylib, staticlib or ir, not 'wasm'`.
- `blood build --target wasm64-unknown-unknown` exits 1 with: `error: unrecognized target 'wasm64-unknown-unknown'` and lists supported targets including `wasm32-unknown` and `wasm32-wasi`.

## Exact help output

`blood --help` (exit 0):

```text
usage: blood [options] <verb> [args]
  new        create a package, library, or workspace (--lib, --workspace)
  check      typecheck & ownership
  test       run tests (-k, --list, --release, --guard, --asan/--tsan/--ubsan, --seed, --fuzz, --replay)
  build      compile binary, shared lib, wasm, or IR (-o, --dev, --opt, --lto, --pgo, --asan/--tsan/--ubsan)
  run        build and run an entry or .blood script (--release, -- ARGS...)
  lint       soundness, style & dead-code lints (--fix)
  map        workspace tree, module deps & outline (many PATH|GLOB)
  show       inspect symbols in one call: source, --sig, --callers
  profile    1-screen runtime + compiler performance diagnosis
  bench      statistical benchmark harness & regression gate
  pkg        manage dependencies (add, remove, update, lock, fetch, why, info)
  toolchain  manage compiler versions (install, list, default, use)

flags: --db DIR · --store-branch NAME · --json · --color WHEN · --no-color · --frozen · --self-profile · -V
more:  blood <verb> -h · blood --help-all (load cache update daemon lsp guide)
New to Blood? Run `blood guide` (language/CLI), `blood guide std` (stdlib cheat sheet), or `blood guide list` (all topics).
```

`blood build --help` (exit 0):

```text
usage: blood build [ENTRY] [-o OUT] [--dev | --release] [--emit exe|dylib|cdylib|staticlib|ir] [--opt 0|1|2|3|s|z] [--lto off|thin|full] [--pgo off|generate[=DIR]|use=PATH] [--asan | --tsan | --ubsan] [--symbols] [--emit-header PATH] [--rt-prefix NAME] [--state-type TYPE] [--target TRIPLE]
flags: --dev --release --emit=VAL --opt=VAL --lto=VAL --pgo=VAL --asan --tsan --ubsan --symbols --emit-header=VAL --rt-prefix=VAL --state-type=VAL -o=VAL --target=VAL
global: --db DIR, --store-branch NAME, --json, --color WHEN, --no-color, --format=tty|compact|json, --frozen, --self-profile, --self-profile-json, --self-profile-trace FILE, --all-errors
```

## Measured builds

Each build ran twice with separate `--db` stores.

| Template | Command | Output | Size (bytes) | SHA256 | Dual build byte-identical |
| --- | --- | --- | --- | --- | --- |
| hello-wasi | `blood build --target wasm32-wasip1 --release --opt 2` | `ok: built hello_wasi.main -> <tmp>/hello-wasi-a/hello-wasi.wasm`, exit 0 | 4660 | `6680e9c2458e9b754a26a07babeef5d08e6e905a5f854764a3ce8fe3e7cc2fdc` | yes |
| hello-wasi | `blood build --target wasm32-unknown-unknown --release --opt 2` | `ok: built hello_wasi.main -> <tmp>/hello-freestanding-a/hello-freestanding.wasm`, exit 0 | 3670 | `541ae0725914e95e9bda1bfe338e9de650c8e7dfdd0c85c7dc490e715cef57e5` | yes |
| pure-export | `blood build pure_export --target wasm32-unknown-unknown --release --opt 2 --emit cdylib` | `ok: built pure_export -> <tmp>/pure-export-a/pure-export.wasm`, exit 0 | 2799 | `39e87b884c88ef633747506ac14bdb17cc029b5b3654ca1865fe325a0146c82b` | yes |

All three outputs are WebAssembly binary modules (MVP, version 0x1).

`blood test`: hello-wasi `ok listed=0 picked=1 executed=1 passed=1 failed=0 skipped=0 refused=0`; pure-export `ok listed=0 picked=2 executed=2 passed=2 failed=0 skipped=0 refused=0`.

## Measured runtime

hello-wasi `wasm32-wasip1`, run with `node --no-warnings scripts/run_wasi.mjs <module>`, exit 0:

```text
hello from blood wasm
```

pure-export `wasm32-unknown-unknown` cdylib, loaded by Node.js with no imports, run with `node scripts/call_pure_export.mjs <module>`, exit 0:

```text
imports=0 exports=__blood_last_trap_ptr,__wasm_call_ctors,blood_alloc,blood_free,bob_add,bob_fnv1a64,memory
ok bob_add(2, 3): got 5 want 5
ok bob_add saturates: got 18446744073709551615 want 18446744073709551615
ok bob_fnv1a64(foobar): got 9625390261332436968 want 9625390261332436968
ok bob_fnv1a64 reference vector: got 9625390261332436968 want 9625390261332436968
```

## Notes

- A library package without an `entry:` field must name its entry on the command line (`blood build pure_export ...`).
- `u64` values cross the Node.js boundary as `BigInt`; negative `BigInt` results are normalized with `BigInt.asUintN(64, value)`.
- `blood_alloc` takes `(size, align)` and `blood_free` takes `(ptr, size, align)`.
- These results cover one toolchain build on one Linux x86_64 host. Browser hosts, other WASI runtimes, and Wasm module size comparisons were not measured.
