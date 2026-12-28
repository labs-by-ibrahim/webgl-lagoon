import { clamp } from "@/js/utils/math.js";

export const UNIFORM_FLOAT_COUNT = 20;
export const UNIFORM_BYTE_LENGTH = UNIFORM_FLOAT_COUNT * Float32Array.BYTES_PER_ELEMENT;

export function createUniformBufferData() {
  return new Float32Array(UNIFORM_FLOAT_COUNT);
}

export function packLagoonUniforms(buffer, state) {
  buffer[0] = Math.max(1, state.width);
  buffer[1] = Math.max(1, state.height);
  buffer[2] = state.time;
  buffer[3] = state.deltaTime;

  buffer[4] = state.pointerRawX;
  buffer[5] = state.pointerRawY;
  buffer[6] = state.pointerSmoothX;
  buffer[7] = state.pointerSmoothY;

  buffer[8] = clamp(0, 1, state.rippleU);
  buffer[9] = clamp(0, 1, state.rippleV);
  buffer[10] = Math.max(0, state.rippleStrength);
  buffer[11] = state.isPointerDown ? 1.0 : 0.0;

  buffer[12] = clamp(0, 1, state.sunset);
  buffer[13] = clamp(0, 1, state.night);
  buffer[14] = clamp(0.25, 1, state.clarity);
  buffer[15] = clamp(0.25, 1.8, state.rippleEnergy);

  buffer[16] = state.parallaxX;
  buffer[17] = state.parallaxY;
  buffer[18] = state.zoomOffset;
  buffer[19] = state.isPaused ? 1.0 : 0.0;

  return buffer;
}
