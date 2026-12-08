// Windows-only shim for the dongbaek tests.
//
// Node's ESM loader rejects `import("C:\\...")` with ERR_UNSUPPORTED_ESM_URL_SCHEME.
// The tests load module files via `await import(path.join(__dirname, ...))`, which
// works on Linux CI but dies on Windows. This sync resolve hook rewrites a bare
// Windows absolute-path specifier to a file:// URL, so the test files run
// unmodified on Windows.
//
// Usage:
//   node --import ./scripts/esm-path-fix.mjs --test scripts/test/dongbaek-*.test.js
// For `node --test`, child processes inherit NODE_OPTIONS, so also export:
//   NODE_OPTIONS="--import <abs path to this file>"
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import { isAbsolute } from "node:path";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      typeof specifier === "string" &&
      !specifier.startsWith("file:") &&
      (/^[a-zA-Z]:[\\/]/.test(specifier) || isAbsolute(specifier))
    ) {
      return nextResolve(pathToFileURL(specifier).href, context);
    }
    return nextResolve(specifier, context);
  },
});
