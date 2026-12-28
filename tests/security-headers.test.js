import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  BASE_SECURITY_HEADERS,
  PRODUCTION_CSP,
  PRODUCTION_SECURITY_HEADERS,
} from "@/js/config/security-headers.js";

const ROOT = resolve(import.meta.dirname, "..");

function collectJsFiles(dir) {
  const results = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      results.push(...collectJsFiles(full));
    } else if (full.endsWith(".js")) {
      results.push(full);
    }
  }
  return results;
}

describe("security-headers and static XSS hygiene", () => {
  test("enforces strict CSP without unsafe-inline or unsafe-eval", () => {
    expect(PRODUCTION_CSP).toContain("default-src 'self'");
    expect(PRODUCTION_CSP).toContain("script-src 'self'");
    expect(PRODUCTION_CSP).toContain("frame-ancestors 'none'");
    expect(PRODUCTION_CSP).not.toContain("unsafe-inline");
    expect(PRODUCTION_CSP).not.toContain("unsafe-eval");
  });

  test("includes clickjacking, MIME sniffing, and permissions headers", () => {
    expect(BASE_SECURITY_HEADERS["X-Frame-Options"]).toBe("DENY");
    expect(BASE_SECURITY_HEADERS["X-Content-Type-Options"]).toBe("nosniff");
    expect(BASE_SECURITY_HEADERS["Permissions-Policy"]).toContain("camera=()");
    expect(PRODUCTION_SECURITY_HEADERS["Content-Security-Policy"]).toBe(PRODUCTION_CSP);
  });

  test("keeps public/_headers synchronized with production CSP", () => {
    const headersFile = readFileSync(join(ROOT, "public/_headers"), "utf8");
    expect(headersFile).toContain(PRODUCTION_CSP);
    expect(headersFile).toContain("X-Frame-Options: DENY");
    expect(headersFile).toContain("X-Content-Type-Options: nosniff");
  });

  test("avoids inline scripts in index.html and unsafe DOM sinks in src/js", () => {
    const html = readFileSync(join(ROOT, "index.html"), "utf8");
    const scriptTags = html.match(/<script\b[^>]*>/gi) || [];
    for (const tag of scriptTags) {
      expect(tag).toMatch(/\bsrc=/i);
    }

    const jsFiles = collectJsFiles(join(ROOT, "src/js"));
    for (const file of jsFiles) {
      const content = readFileSync(file, "utf8");
      expect(content).not.toMatch(/\.(innerHTML|outerHTML)\s*=/);
      expect(content).not.toContain("insertAdjacentHTML");
      expect(content).not.toContain("document.write");
    }
  });
});
