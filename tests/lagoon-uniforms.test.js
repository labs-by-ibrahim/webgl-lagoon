import { describe, expect, test } from "bun:test";
import { MOOD_PRESETS, MOOD_PRESET_KEYS, QUALITY_PRESETS } from "@/js/config/lagoon-config.js";
import {
  UNIFORM_BYTE_LENGTH,
  UNIFORM_FLOAT_COUNT,
  createUniformBufferData,
  packLagoonUniforms,
} from "@/js/lagoon/lagoon-uniforms.js";

describe("lagoon-uniforms layout and packing", () => {
  test("maintains strict 16-byte WebGPU uniform buffer alignment", () => {
    expect(UNIFORM_FLOAT_COUNT % 4).toBe(0);
    expect(UNIFORM_BYTE_LENGTH).toBe(80);
    expect(UNIFORM_BYTE_LENGTH % 16).toBe(0);

    const data = createUniformBufferData();
    expect(data).toBeInstanceOf(Float32Array);
    expect(data.length).toBe(UNIFORM_FLOAT_COUNT);
  });

  test("packs and clamps uniform values safely", () => {
    const data = createUniformBufferData();
    packLagoonUniforms(data, {
      width: 0,
      height: -10,
      time: 12.5,
      deltaTime: 0.016,
      pointerRawX: 0.25,
      pointerRawY: -0.5,
      pointerSmoothX: 0.1,
      pointerSmoothY: -0.2,
      rippleU: 1.4,
      rippleV: -0.3,
      rippleStrength: -2.0,
      isPointerDown: true,
      sunset: 1.5,
      night: -0.2,
      clarity: 0.1,
      rippleEnergy: 4.0,
      parallaxX: 0.3,
      parallaxY: -0.1,
      zoomOffset: 0.2,
      isPaused: true,
    });

    expect(data[0]).toBe(1);
    expect(data[1]).toBe(1);
    expect(data[2]).toBe(12.5);
    expect(data[8]).toBe(1);
    expect(data[9]).toBe(0);
    expect(data[10]).toBe(0);
    expect(data[11]).toBe(1);
    expect(data[12]).toBe(1);
    expect(data[13]).toBe(0);
    expect(data[14]).toBeCloseTo(0.25, 5);
    expect(data[15]).toBeCloseTo(1.8, 5);
    expect(data[19]).toBe(1);
  });

  test("defines valid mood and quality presets", () => {
    for (const key of MOOD_PRESET_KEYS) {
      const preset = MOOD_PRESETS[key];
      expect(preset).toBeDefined();
      expect(preset.clarity).toBeGreaterThanOrEqual(0.25);
      expect(preset.clarity).toBeLessThanOrEqual(1.0);
    }
    expect(QUALITY_PRESETS.performance.maxDpr).toBeLessThan(QUALITY_PRESETS.balanced.maxDpr);
    expect(QUALITY_PRESETS.balanced.maxDpr).toBeLessThan(QUALITY_PRESETS.ultra.maxDpr);
  });
});
