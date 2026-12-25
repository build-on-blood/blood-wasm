import {
  json_depth_guard_b64,
  prompt_guard_b64,
  rate_window_guard_b64,
  secret_token_scanner_b64,
  spend_cap_guard_b64,
  tool_call_guard_b64,
  WASM_META,
} from "./wasm_bytes.mjs";

const SOURCES = {
  json_depth_guard: json_depth_guard_b64,
  prompt_guard: prompt_guard_b64,
  rate_window_guard: rate_window_guard_b64,
  secret_token_scanner: secret_token_scanner_b64,
  spend_cap_guard: spend_cap_guard_b64,
  tool_call_guard: tool_call_guard_b64,
};

function decodeBase64(b64) {
  if (typeof Buffer !== "undefined") {
    return Uint8Array.from(Buffer.from(b64, "base64"));
  }
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function loadZeroImport(name, b64) {
  const bytes = decodeBase64(b64);
  const mod = await WebAssembly.compile(bytes);
  const imports = WebAssembly.Module.imports(mod);
  if (imports.length !== 0) {
    throw new Error(name + " declares " + imports.length + " imports (expected 0)");
  }
  const instance = await WebAssembly.instantiate(mod, {});
  const ex = instance.exports;
  if (typeof ex.__wasm_call_ctors === "function") ex.__wasm_call_ctors();
  return { name, ex, imports: imports.length, bytes: bytes.length, sha256: WASM_META[name].sha256 };
}

function withBytes(ex, data, fn) {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  const len = bytes.length;
  const size = len === 0 ? 1 : len;
  const ptr = ex.blood_alloc(size, 1);
  try {
    if (len > 0) new Uint8Array(ex.memory.buffer, ptr, len).set(bytes);
    return fn(ptr, len);
  } finally {
    ex.blood_free(ptr, size, 1);
  }
}

export const URL_CODES = Object.freeze({
  0: "ALLOW",
  1: "DENY_EMPTY",
  2: "DENY_TOO_LONG",
  3: "DENY_BAD_BYTE",
  4: "DENY_SCHEME",
  5: "DENY_USERINFO",
  6: "DENY_BAD_AUTHORITY",
  7: "DENY_IP_LITERAL",
  8: "DENY_LOCAL_HOST",
  9: "DENY_NOT_ALLOWLISTED",
  10: "DENY_HOST_CHARS",
});

export const PATH_CODES = Object.freeze({
  0: "ALLOW",
  1: "DENY_EMPTY",
  2: "DENY_TOO_LONG",
  3: "DENY_NUL",
  4: "DENY_CONTROL",
  5: "DENY_BACKSLASH",
  6: "DENY_NOT_ABSOLUTE",
  7: "DENY_DOTDOT",
  8: "DENY_ENCODED",
  9: "DENY_OUTSIDE_ROOT",
});

export const ARGS_CODES = Object.freeze({
  0: "ALLOW",
  1: "DENY_TOO_LARGE",
  2: "DENY_BAD_LIMIT",
  3: "DENY_CONTROL",
  4: "DENY_SECRET",
});

export const SPEND_CODES = Object.freeze({
  0: "ALLOW",
  1: "DENY_ZERO_AMOUNT",
  2: "DENY_OVER_CAP",
  3: "DENY_OVERFLOW",
  4: "DENY_ZERO_CAP",
});

export const DEPTH_CODES = Object.freeze({
  0: "ALLOW",
  1: "DENY_TOO_DEEP",
  2: "DENY_MALFORMED",
  3: "DENY_TOO_LARGE",
  4: "DENY_BAD_LIMIT",
});

export const RATE_CODES = Object.freeze({
  0: "ALLOW",
  1: "DENY_LIMIT",
  2: "DENY_BAD_CONFIG",
  4: "DENY_CLOCK_REWIND",
});

export const PROMPT_FLAGS = Object.freeze([
  [1, "INVISIBLE_OR_BIDI"],
  [2, "TAG_SPOOF"],
  [4, "FENCE_BREAKOUT"],
  [8, "ROLE_OVERRIDE"],
  [16, "HIDDEN_DIRECTIVE"],
  [32, "ENCODED_SMUGGLE"],
  [64, "TOO_LARGE"],
]);

export const PROMPT_STATUS = Object.freeze({
  0: "ALLOW",
  1: "FLAG",
  2: "BLOCK",
});

export function decodePromptFlags(mask) {
  return PROMPT_FLAGS.filter(([bit]) => (mask & bit) !== 0).map(([, name]) => name);
}

export async function loadPlayground() {
  const loaded = {};
  const badges = {};
  for (const [name, b64] of Object.entries(SOURCES)) {
    const mod = await loadZeroImport(name, b64);
    loaded[name] = mod;
    badges[name] = { imports: mod.imports, bytes: mod.bytes, sha256: mod.sha256 };
  }

  return {
    badges,
    urlCheck(url) {
      const t0 = performance.now();
      const code = withBytes(loaded.tool_call_guard.ex, url, (ptr, len) =>
        loaded.tool_call_guard.ex.bob_tool_url_check(ptr, len)
      );
      return { code, label: URL_CODES[code] || "UNKNOWN", ms: performance.now() - t0 };
    },
    pathCheck(p) {
      const t0 = performance.now();
      const code = withBytes(loaded.tool_call_guard.ex, p, (ptr, len) =>
        loaded.tool_call_guard.ex.bob_tool_path_check(ptr, len)
      );
      return { code, label: PATH_CODES[code] || "UNKNOWN", ms: performance.now() - t0 };
    },
    argsCheck(args, maxBytes = 4096) {
      const t0 = performance.now();
      const code = withBytes(loaded.tool_call_guard.ex, args, (ptr, len) =>
        loaded.tool_call_guard.ex.bob_tool_args_check(ptr, len, BigInt(maxBytes))
      );
      return { code, label: ARGS_CODES[code] || "UNKNOWN", ms: performance.now() - t0 };
    },
    promptCheck(text) {
      const t0 = performance.now();
      const packed = withBytes(loaded.prompt_guard.ex, text, (ptr, len) =>
        loaded.prompt_guard.ex.bob_prompt_scan(ptr, len)
      );
      const mask = Number(packed & 0xffffffffn);
      const score = Number((packed >> 32n) & 0xffffn);
      const status = Number((packed >> 48n) & 0xffn);
      return {
        mask,
        flags: decodePromptFlags(mask),
        score,
        status,
        label: PROMPT_STATUS[status] || "UNKNOWN",
        ms: performance.now() - t0,
      };
    },
    secretHits(data) {
      const t0 = performance.now();
      const hits = withBytes(loaded.secret_token_scanner.ex, data, (ptr, len) =>
        loaded.secret_token_scanner.ex.bob_secret_hit_count(ptr, len)
      );
      const firstClass = withBytes(loaded.secret_token_scanner.ex, data, (ptr, len) =>
        loaded.secret_token_scanner.ex.bob_secret_first_class(ptr, len)
      );
      return { hits: Number(hits), firstClass, label: hits === 0n ? "CLEAN" : "SECRET_DETECTED", ms: performance.now() - t0 };
    },
    spendCheck(amount, alreadySpent, cap) {
      const t0 = performance.now();
      const code = loaded.spend_cap_guard.ex.bob_spend_check(BigInt(amount), BigInt(alreadySpent), BigInt(cap));
      const remaining = loaded.spend_cap_guard.ex.bob_spend_remaining(BigInt(alreadySpent), BigInt(cap));
      return { code, label: SPEND_CODES[code] || "UNKNOWN", remaining: remaining.toString(), ms: performance.now() - t0 };
    },
    jsonDepthCheck(jsonText, maxDepth = 8) {
      const t0 = performance.now();
      const depth = withBytes(loaded.json_depth_guard.ex, jsonText, (ptr, len) =>
        loaded.json_depth_guard.ex.bob_json_max_depth(ptr, len)
      );
      const code = withBytes(loaded.json_depth_guard.ex, jsonText, (ptr, len) =>
        loaded.json_depth_guard.ex.bob_json_depth_check(ptr, len, BigInt(maxDepth))
      );
      return { depth: Number(depth), code, label: DEPTH_CODES[code] || "UNKNOWN", ms: performance.now() - t0 };
    },
    rateFixedWindow(nowMs, windowStartMs, windowMs, used, limit, cost = 1) {
      const t0 = performance.now();
      const args = [BigInt(nowMs), BigInt(windowStartMs), BigInt(windowMs), BigInt(used), BigInt(limit), BigInt(cost)];
      const code = loaded.rate_window_guard.ex.bob_fw_check(...args);
      const remaining = loaded.rate_window_guard.ex.bob_fw_remaining(...args);
      return { code, label: RATE_CODES[code] || "UNKNOWN", remaining: remaining.toString(), ms: performance.now() - t0 };
    },
  };
}
