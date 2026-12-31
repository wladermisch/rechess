// Loads the extension's browser scripts into a plain Node context (they attach to `window`).
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import vm from "node:vm";

export function load(...files) {
  const window = {};
  const ctx = vm.createContext({
    window, console, setTimeout, clearTimeout, URL, AbortController, TextEncoder, TextDecoder, crypto: webcrypto,
    Blob, Response, CompressionStream, DecompressionStream, btoa, atob, fetch: (...a) => window.fetch(...a),
  });
  for (const f of files) vm.runInContext(readFileSync(new URL("../extension/" + f, import.meta.url), "utf8"), ctx, { filename: f });
  return window;
}
// objects from the other context have other prototypes; compare them as plain data
export const plain = (v) => JSON.parse(JSON.stringify(v));
