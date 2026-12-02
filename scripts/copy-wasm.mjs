#!/usr/bin/env node
/**
 * Copy the formatter wasm binaries into `public/wasm`.
 *
 * They are loaded from an explicit URL at runtime rather than imported, because
 * how a bundler treats a `.wasm` import differs between dev and build and
 * between webpack and Turbopack. A plain file served from `public` behaves the
 * same everywhere, and keeps each formatter out of the JavaScript graph until
 * somebody actually formats that language.
 */
import { copyFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const FILES = [
  ["@wasm-fmt/ruff_fmt/ruff_fmt_bg.wasm", "ruff_fmt.wasm"],
  ["@wasm-fmt/gofmt/gofmt.wasm", "gofmt.wasm"],
  ["@wasm-fmt/clang-format/clang-format.wasm", "clang-format.wasm"],
  ["@wasm-fmt/lua_fmt/lua_fmt_bg.wasm", "lua_fmt.wasm"],
  ["@wasm-fmt/zig_fmt/zig_fmt.wasm", "zig_fmt.wasm"],
  ["@wasm-fmt/taplo_fmt/taplo_fmt_bg.wasm", "taplo_fmt.wasm"],
  ["@wasm-fmt/dart_fmt/dart_fmt.wasm", "dart_fmt.wasm"],
  // Brotli-compressed, and stays that way: the package decompresses it in the
  // browser, and six megabytes of wasm is not something to send uncompressed.
  ["@scalar/rust-fmt/rust_fmt.wasm.br", "rust_fmt.wasm.br"],
];

const out = resolve(root, "public/wasm");
await mkdir(out, { recursive: true });

let copied = 0;
for (const [from, to] of FILES) {
  try {
    await copyFile(resolve(root, "node_modules", from), resolve(out, to));
    copied += 1;
  } catch (err) {
    console.warn(`copy-wasm: skipped ${to} (${err.code ?? err.message})`);
  }
}

console.log(`copy-wasm: ${copied}/${FILES.length} binaries in public/wasm`);
