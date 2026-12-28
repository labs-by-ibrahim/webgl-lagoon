import { CAMERA_DEFAULTS, WATER_BOUNDS } from "@/js/config/lagoon-config.js";
import { clamp, lerp } from "@/js/utils/math.js";

const PARALLAX_X_SCALE = 0.52;
const PARALLAX_Y_SCALE = 0.24;
const TARGET_PARALLAX_X = 0.2;
const TARGET_PARALLAX_Y = 0.14;
const ZOOM_Z_SCALE = 0.35;
const BREATHE_SPEED = 0.55;
const BREATHE_AMP = 0.025;
const HORIZON_EPSILON = -0.004;

function normalize3(x, y, z) {
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

function cross3(ax, ay, az, bx, by, bz) {
  return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
}

export function projectScreenToWaterUv(uvX, uvY, state) {
  const aspect = state.width / Math.max(state.height, 1);
  const ndcX = (uvX * 2 - 1) * aspect;
  const ndcY = uvY * 2 - 1;

  const breathe = Math.sin(state.time * BREATHE_SPEED) * BREATHE_AMP;
  const roX = state.parallaxX * PARALLAX_X_SCALE;
  const roY = CAMERA_DEFAULTS.baseY + state.parallaxY * PARALLAX_Y_SCALE + breathe;
  const roZ = CAMERA_DEFAULTS.baseZ + state.zoomOffset * ZOOM_Z_SCALE;

  const taX = CAMERA_DEFAULTS.targetX + state.parallaxX * TARGET_PARALLAX_X;
  const taY = CAMERA_DEFAULTS.targetY + state.parallaxY * TARGET_PARALLAX_Y;
  const taZ = CAMERA_DEFAULTS.targetZ;

  const [fx, fy, fz] = normalize3(taX - roX, taY - roY, taZ - roZ);
  const [rx, ry, rz] = normalize3(...cross3(0, 1, 0, fx, fy, fz));
  const [ux, uy, uz] = cross3(fx, fy, fz, rx, ry, rz);

  const f = CAMERA_DEFAULTS.focalLength;
  const [rdX, rdY, rdZ] = normalize3(
    fx * f + rx * ndcX + ux * ndcY,
    fy * f + ry * ndcX + uy * ndcY,
    fz * f + rz * ndcX + uz * ndcY
  );

  if (rdY >= HORIZON_EPSILON) {
    return null;
  }

  const tWater = -roY / rdY;
  if (tWater < WATER_BOUNDS.minT || tWater > WATER_BOUNDS.maxT) {
    return null;
  }

  const hitX = roX + rdX * tWater;
  const hitZ = roZ + rdZ * tWater;
  const waterU = (hitX - WATER_BOUNDS.minX) / WATER_BOUNDS.spanX;
  const waterV = (hitZ - WATER_BOUNDS.minZ) / WATER_BOUNDS.spanZ;

  if (waterU < 0 || waterU > 1 || waterV < 0 || waterV > 1) {
    return null;
  }
  return { u: waterU, v: waterV };
}

export class LagoonInteraction {
  constructor(stageElement) {
    this.stageElement = stageElement;
    this.rawX = 0;
    this.rawY = 0;
    this.smoothX = 0;
    this.smoothY = 0;
    this.zoomTarget = 0;
    this.zoomOffset = 0;

    this.isPointerDown = false;
    this.pendingRipple = null;
    this.rippleU = 0.5;
    this.rippleV = 0.5;
    this.rippleStrength = 0;

    this.handlePointerMove = this.handlePointerMove.bind(this);
    this.handlePointerDown = this.handlePointerDown.bind(this);
    this.handlePointerUp = this.handlePointerUp.bind(this);
    this.handlePointerLeave = this.handlePointerLeave.bind(this);
    this.handleWheel = this.handleWheel.bind(this);

    this.bindEvents();
  }

  bindEvents() {
    this.stageElement.addEventListener("pointermove", this.handlePointerMove, { passive: true });
    this.stageElement.addEventListener("pointerdown", this.handlePointerDown);
    window.addEventListener("pointerup", this.handlePointerUp);
    this.stageElement.addEventListener("pointerleave", this.handlePointerLeave);
    this.stageElement.addEventListener("wheel", this.handleWheel, { passive: true });
  }

  extractScreenUv(event) {
    const rect = this.stageElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return { u: 0.5, v: 0.5 };
    }
    const u = clamp(0, 1, (event.clientX - rect.left) / rect.width);
    const v = clamp(0, 1, 1 - (event.clientY - rect.top) / rect.height);
    return { u, v };
  }

  handlePointerMove(event) {
    const { u, v } = this.extractScreenUv(event);
    this.rawX = u * 2 - 1;
    this.rawY = v * 2 - 1;
    this.pendingRipple = { u, v, strength: this.isPointerDown ? 0.95 : 0.38 };
  }

  handlePointerDown(event) {
    if (event.button !== 0) {
      return;
    }
    this.isPointerDown = true;
    const { u, v } = this.extractScreenUv(event);
    this.rawX = u * 2 - 1;
    this.rawY = v * 2 - 1;
    this.pendingRipple = { u, v, strength: 1.35 };
  }

  handlePointerUp() {
    this.isPointerDown = false;
  }

  handlePointerLeave() {
    this.isPointerDown = false;
    this.rawX = 0;
    this.rawY = 0;
  }

  handleWheel(event) {
    const nextZoom = this.zoomTarget - event.deltaY * 0.0005;
    this.zoomTarget = clamp(CAMERA_DEFAULTS.minZoom, CAMERA_DEFAULTS.maxZoom, nextZoom);
  }

  resetView() {
    this.rawX = 0;
    this.rawY = 0;
    this.zoomTarget = 0;
  }

  update(dt, frameState) {
    const pointerBlend = 1 - Math.exp(-dt * 4.2);
    this.smoothX = lerp(this.smoothX, this.rawX, pointerBlend);
    this.smoothY = lerp(this.smoothY, this.rawY, pointerBlend);
    this.zoomOffset = lerp(this.zoomOffset, this.zoomTarget, 1 - Math.exp(-dt * 5.0));

    frameState.pointerRawX = this.rawX;
    frameState.pointerRawY = this.rawY;
    frameState.pointerSmoothX = this.smoothX;
    frameState.pointerSmoothY = this.smoothY;
    frameState.parallaxX = this.smoothX;
    frameState.parallaxY = this.smoothY;
    frameState.zoomOffset = this.zoomOffset;
    frameState.isPointerDown = this.isPointerDown;

    if (this.pendingRipple) {
      const hit = projectScreenToWaterUv(this.pendingRipple.u, this.pendingRipple.v, frameState);
      if (hit) {
        this.rippleU = hit.u;
        this.rippleV = hit.v;
        this.rippleStrength = Math.max(this.rippleStrength, this.pendingRipple.strength);
      }
      this.pendingRipple = null;
    }

    frameState.rippleU = this.rippleU;
    frameState.rippleV = this.rippleV;
    frameState.rippleStrength = this.rippleStrength;
    this.rippleStrength *= Math.exp(-dt * 14.0);
    if (this.rippleStrength < 0.005) {
      this.rippleStrength = 0;
    }
  }

  destroy() {
    this.stageElement.removeEventListener("pointermove", this.handlePointerMove);
    this.stageElement.removeEventListener("pointerdown", this.handlePointerDown);
    window.removeEventListener("pointerup", this.handlePointerUp);
    this.stageElement.removeEventListener("pointerleave", this.handlePointerLeave);
    this.stageElement.removeEventListener("wheel", this.handleWheel);
  }
}
