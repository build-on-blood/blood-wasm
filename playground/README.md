# Zero-Server Wasm Policy Playground

Interactive, single-directory browser playground for six pure `caps: []` Blood 0.0.22 security cages compiled to `wasm32-unknown-unknown`.

- **Zero server required** (works offline from static files; modules embedded in `wasm_bytes.mjs`).
- **Zero Wasm imports** (`WebAssembly.Module.imports(mod).length === 0` verified for all 6 modules).
- **Zero external CDN dependencies** (pure HTML/CSS/JS).

## Run verification

```sh
node playground/verify_playground.mjs
```

## Included cages

- `tool-call-guard` (8,949 B): URL SSRF allowlist, lexical path guard, argument/secret-egress guard
- `prompt-guard` (7,633 B): prompt-injection, fence-breakout, invisible/bidi, and role-override scanner
- `secret-token-scanner` (4,460 B): credential prefix scanner
- `spend-cap-guard` (3,251 B): overflow-safe spend cap evaluator
- `json-depth-guard` (7,314 B): JSON nesting-depth / malformed bomb guard
- `rate-window-guard` (5,114 B): fixed-window and token-bucket rate budget evaluator
