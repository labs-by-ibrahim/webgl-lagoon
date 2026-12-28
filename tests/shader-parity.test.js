import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");

const WGSL_FILES = [
  "src/js/shaders/wgsl/fullscreen.wgsl",
  "src/js/shaders/wgsl/wave.wgsl",
  "src/js/shaders/wgsl/lagoon.wgsl",
  "src/js/shaders/wgsl/post.wgsl",
];

const GLSL_FILES = [
  "src/js/shaders/glsl/fullscreen.vert",
  "src/js/shaders/glsl/wave.frag",
  "src/js/shaders/glsl/lagoon.frag",
  "src/js/shaders/glsl/post.frag",
];

const SHARED_UNIFORMS = ["u_time_res", "u_pointer", "u_ripple", "u_mood", "u_camera"];

describe("WGSL and GLSL shader parity and strict compliance", () => {
  test("validates WGSL uniformity safety, smoothstep bounds, and dynamic arrays", () => {
    for (const relPath of WGSL_FILES) {
      const src = readFileSync(join(ROOT, relPath), "utf8");
      expect(src).not.toMatch(/textureSample\s*\(/);
      expect(src).not.toMatch(/\blet\s+\w+\s*=\s*array</);
      expect(src).not.toMatch(/\bvec[234]\(/);

      for (const match of src.matchAll(/smoothstep\(\s*(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)\s*,/g)) {
        const low = Number(match[1]);
        const high = Number(match[2]);
        expect(low).toBeLessThan(high);
      }
    }
  });

  test("validates GLSL ES 3.00 headers and absence of WGSL tokens", () => {
    for (const relPath of GLSL_FILES) {
      const src = readFileSync(join(ROOT, relPath), "utf8");
      expect(src.startsWith("#version 300 es")).toBe(true);
      expect(src).not.toMatch(/\bvec[234]f\b/);
      expect(src).not.toMatch(/\batan2\(/);
    }
  });

  test("shares identical uniform names across fragment passes in both backends", () => {
    const fragmentShaders = [...WGSL_FILES.slice(1), ...GLSL_FILES.slice(1)];
    for (const relPath of fragmentShaders) {
      const src = readFileSync(join(ROOT, relPath), "utf8");
      for (const uniformName of SHARED_UNIFORMS) {
        expect(src).toContain(uniformName);
      }
    }
  });
});
