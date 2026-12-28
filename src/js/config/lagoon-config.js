export const WAVE_GRID_SIZE = 256;

export const BACKEND_KEYS = Object.freeze({
  WEBGPU: "webgpu",
  WEBGL2: "webgl2",
});

export const MOOD_PRESET_KEYS = Object.freeze(["midday", "golden", "moonlit"]);

export const MOOD_PRESETS = Object.freeze({
  midday: Object.freeze({
    id: "midday",
    label: "Midday Sun",
    sunset: 0.0,
    night: 0.0,
    clarity: 0.85,
    rippleEnergy: 1.0,
  }),
  golden: Object.freeze({
    id: "golden",
    label: "Golden Hour",
    sunset: 1.0,
    night: 0.0,
    clarity: 0.78,
    rippleEnergy: 0.9,
  }),
  moonlit: Object.freeze({
    id: "moonlit",
    label: "Moonlit Cove",
    sunset: 0.0,
    night: 1.0,
    clarity: 0.72,
    rippleEnergy: 0.75,
  }),
});

export const QUALITY_PRESETS = Object.freeze({
  performance: Object.freeze({
    id: "performance",
    label: "1.0x",
    maxDpr: 1.0,
  }),
  balanced: Object.freeze({
    id: "balanced",
    label: "1.5x",
    maxDpr: 1.5,
  }),
  ultra: Object.freeze({
    id: "ultra",
    label: "2.0x",
    maxDpr: 2.0,
  }),
});

export const WATER_BOUNDS = Object.freeze({
  minX: -6.0,
  spanX: 12.5,
  minZ: 1.4,
  spanZ: 14.1,
  minT: 1.2,
  maxT: 18.0,
});

export const CAMERA_DEFAULTS = Object.freeze({
  baseY: 1.42,
  baseZ: -1.35,
  targetX: 0.18,
  targetY: 1.24,
  targetZ: 10.0,
  focalLength: 1.48,
  minZoom: -0.35,
  maxZoom: 0.55,
});
