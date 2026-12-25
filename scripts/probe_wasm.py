#!/usr/bin/env python3
"""Probe WebAssembly support in the installed Blood toolchain and verify the blood-wasm templates.

Steps:
  1. Record `blood --version`, the SHA256 of the compiler binary, and `wasm-ld --version`.
  2. Record the exact output of `blood --help` and `blood build --help`, and whether `--emit` lists wasm.
  3. Record the supported-target list printed for an unknown target.
  4. Build templates/hello-wasi for wasm32-wasip1 twice with separate --db stores, compare SHA256,
     and run it with Node.js built-in WASI (scripts/run_wasi.mjs).
  5. Build templates/hello-wasi for wasm32-unknown-unknown twice and compare SHA256.
  6. Build templates/pure-export as a wasm32 cdylib twice, compare SHA256, and call its exports
     from Node.js (scripts/call_pure_export.mjs).
  7. Try `blood build --emit wasm`, which is expected to be rejected because Wasm is selected
     with --target, not --emit.

Writes results/wasm-probe-<YYYYMMDD>.json. Output is sanitized: absolute host paths and the
temporary directory are replaced with placeholders.

Toolchain resolution: BLOOD_BIN, then `blood` on PATH, then ~/.blood/toolchains/v0.0.22/blood.
"""
from __future__ import annotations

from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import platform
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parent.parent


def resolve_blood() -> str:
    env = os.environ.get("BLOOD_BIN")
    if env and Path(env).is_file():
        return env
    found = shutil.which("blood")
    if found:
        return found
    home = Path.home() / ".blood" / "toolchains" / "v0.0.22" / "blood"
    if home.is_file():
        return str(home)
    raise SystemExit("blood compiler not found (set BLOOD_BIN)")


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


TMP = ""


def clean(text: str) -> str:
    text = text.replace(str(Path.home()), "~")
    if TMP:
        text = text.replace(TMP, "<tmp>")
    return text.replace(str(ROOT), "<repo>")


def run(cmd: list[str], cwd: Path | None = None) -> dict:
    p = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, check=False)
    return {"exit_code": p.returncode, "stdout": clean(p.stdout.strip()), "stderr": clean(p.stderr.strip())}


def file_kind(path: Path) -> str:
    if not path.is_file():
        return "missing"
    magic = path.read_bytes()[:8]
    if magic[:4] == b"\x00asm":
        return f"WebAssembly (wasm) binary module version 0x{int.from_bytes(magic[4:], 'little'):x}"
    return "not wasm: " + magic.hex()


def dual_build(blood: str, cwd: Path, args: list[str], name: str, tmp: Path) -> dict:
    outs = []
    logs = []
    for tag in ("a", "b"):
        d = tmp / f"{name}-{tag}"
        d.mkdir()
        out = d / f"{name}.wasm"
        r = run([blood, "build", *args, "--db", str(d / "db"), "-o", str(out)], cwd)
        logs.append(r)
        outs.append(out)
    shas = [sha256(o) if o.is_file() else None for o in outs]
    return {
        "command": "blood build " + " ".join(args) + " --db <fresh-temp-db> -o <tmp>/" + name + ".wasm",
        "build_1": logs[0],
        "build_2_exit_code": logs[1]["exit_code"],
        "artifact": outs[0],
        "file_kind": file_kind(outs[0]),
        "size_bytes": outs[0].stat().st_size if outs[0].is_file() else None,
        "build_1_sha256": shas[0],
        "build_2_sha256": shas[1],
        "byte_identical": shas[0] is not None and shas[0] == shas[1],
    }


def main() -> int:
    global TMP
    blood = resolve_blood()
    node = shutil.which("node")
    wasm_ld = shutil.which("wasm-ld")
    tmp = Path(tempfile.mkdtemp(prefix="blood-wasm-probe-"))
    TMP = str(tmp)
    failures: list[str] = []
    try:
        version = run([blood, "--version"])["stdout"]
        top_help = run([blood, "--help"])
        build_help = run([blood, "build", "--help"])
        unknown = None
        hello = ROOT / "templates" / "hello-wasi"
        # Use a scratch copy so probe builds never write into the template directory.
        scratch_hello = tmp / "hello-wasi"
        shutil.copytree(hello, scratch_hello, ignore=shutil.ignore_patterns(".blood"))
        scratch_pure = tmp / "pure-export"
        shutil.copytree(ROOT / "templates" / "pure-export", scratch_pure, ignore=shutil.ignore_patterns(".blood"))
        unknown = run([blood, "build", "--target", "wasm64-unknown-unknown", "-o", str(tmp / "unknown.wasm")], scratch_hello)

        wasi = dual_build(blood, scratch_hello, ["--target", "wasm32-wasip1", "--release", "--opt", "2"], "hello-wasi", tmp)
        unknown_target = dual_build(blood, scratch_hello, ["--target", "wasm32-unknown-unknown", "--release", "--opt", "2"], "hello-freestanding", tmp)
        pure = dual_build(blood, scratch_pure, ["pure_export", "--target", "wasm32-unknown-unknown", "--release", "--opt", "2", "--emit", "cdylib"], "pure-export", tmp)
        emit_wasm = run([blood, "build", "--emit", "wasm"], scratch_hello)

        runs = {}
        if node and wasi["artifact"].is_file():
            runs["hello_wasi_node_wasi"] = run([node, "--no-warnings", str(ROOT / "scripts" / "run_wasi.mjs"), str(wasi["artifact"])])
        if node and pure["artifact"].is_file():
            runs["pure_export_node"] = run([node, str(ROOT / "scripts" / "call_pure_export.mjs"), str(pure["artifact"])])
        tests = {
            "hello-wasi": run([blood, "test"], scratch_hello),
            "pure-export": run([blood, "test"], scratch_pure),
        }

        for label, b in (("hello-wasi wasm32-wasip1", wasi), ("hello-wasi wasm32-unknown-unknown", unknown_target), ("pure-export wasm32 cdylib", pure)):
            if b["build_1"]["exit_code"] != 0 or not b["file_kind"].startswith("WebAssembly"):
                failures.append(f"{label}: build did not produce a wasm module")
            if not b["byte_identical"]:
                failures.append(f"{label}: dual build not byte-identical")
        for label, r in runs.items():
            if r["exit_code"] != 0:
                failures.append(f"{label}: exit {r['exit_code']}")
        for label, r in tests.items():
            if r["exit_code"] != 0:
                failures.append(f"{label}: blood test failed")

        def strip(b: dict) -> dict:
            return {k: v for k, v in b.items() if k != "artifact"}

        receipt = {
            "schema_version": 1,
            "evidence": "MEASURED",
            "blood_version": version,
            "blood_binary_sha256": sha256(Path(blood)),
            "wasm_ld": run([wasm_ld, "--version"])["stdout"].splitlines()[0] if wasm_ld else None,
            "node": ("Node.js " + run([node, "--version"])["stdout"]) if node else None,
            "host": {"os": f"{platform.system()} {platform.release()}", "arch": platform.machine()},
            "blood_help": top_help,
            "blood_build_help": build_help,
            "emit_lists_wasm": "wasm" in build_help["stdout"].split("--emit", 1)[-1].split("]", 1)[0],
            "unknown_target_probe": unknown,
            "builds": {
                "hello-wasi wasm32-wasip1": strip(wasi),
                "hello-wasi wasm32-unknown-unknown": strip(unknown_target),
                "pure-export wasm32-unknown-unknown cdylib": strip(pure),
            },
            "emit_wasm_probe": emit_wasm,
            "blood_test": {k: {"exit_code": v["exit_code"], "summary": ([ln for ln in (v["stdout"] + v["stderr"]).splitlines() if "passed=" in ln] or [""])[-1].strip()} for k, v in tests.items()},
            "runtime": runs,
            "failures": failures,
            "verdict": "PASS" if not failures else "FAIL",
            "measured_at_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "repro_command": "python3 scripts/probe_wasm.py",
        }
        res = ROOT / "results"
        res.mkdir(exist_ok=True)
        path = res / f"wasm-probe-{datetime.now(timezone.utc).strftime('%Y%m%d')}.json"
        path.write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8")
        print(json.dumps(receipt, indent=2))
        print(f"receipt: results/{path.name}")
        return 0 if not failures else 1
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
