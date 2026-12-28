import {
  BACKEND_KEYS,
  MOOD_PRESETS,
  MOOD_PRESET_KEYS,
  QUALITY_PRESETS,
} from "@/js/config/lagoon-config.js";
import { createRenderer } from "@/js/lagoon/create-renderer.js";
import { LagoonInteraction } from "@/js/lagoon/lagoon-interaction.js";
import { createUniformBufferData, packLagoonUniforms } from "@/js/lagoon/lagoon-uniforms.js";
import { clamp, lerp } from "@/js/utils/math.js";

function createInitialFrameState(mood) {
  return {
    width: 1,
    height: 1,
    time: 0,
    deltaTime: 0.016,
    pointerRawX: 0,
    pointerRawY: 0,
    pointerSmoothX: 0,
    pointerSmoothY: 0,
    rippleU: 0.5,
    rippleV: 0.5,
    rippleStrength: 0,
    isPointerDown: false,
    sunset: mood.sunset,
    night: mood.night,
    clarity: mood.clarity,
    rippleEnergy: mood.rippleEnergy,
    parallaxX: 0,
    parallaxY: 0,
    zoomOffset: 0,
    isPaused: false,
  };
}

export class LagoonScene {
  constructor(stageElement) {
    this.stageElement = stageElement;
    this.canvas = null;
    this.renderer = null;
    this.activeBackend = BACKEND_KEYS.WEBGPU;
    this.webgpuSupported = false;
    this.statusNotice = null;
    this.errorMessage = null;

    this.activeMood = MOOD_PRESETS.midday;
    this.activeQuality = QUALITY_PRESETS.balanced;
    this.targetClarity = this.activeMood.clarity;
    this.targetRippleEnergy = this.activeMood.rippleEnergy;

    this.uniformData = createUniformBufferData();
    this.frameState = createInitialFrameState(this.activeMood);
    this.interaction = new LagoonInteraction(this.stageElement);

    this.subscribers = new Set();
    this.rafId = null;
    this.lastTimestamp = 0;
    this.fpsAccum = 0;
    this.fpsFrames = 0;
    this.currentFps = 0;
    this.isSwitching = false;

    this.handleResize = this.handleResize.bind(this);
    this.tick = this.tick.bind(this);
  }

  getState() {
    return {
      backend: this.activeBackend,
      webgpuSupported: this.webgpuSupported,
      moodKey: this.activeMood.id,
      moodLabel: this.activeMood.label,
      qualityKey: this.activeQuality.id,
      clarity: this.targetClarity,
      rippleEnergy: this.targetRippleEnergy,
      paused: this.frameState.isPaused,
      fps: this.currentFps,
      statusNotice: this.statusNotice,
      errorMessage: this.errorMessage,
    };
  }

  subscribe(listener) {
    this.subscribers.add(listener);
    listener(this.getState());
    return () => {
      this.subscribers.delete(listener);
    };
  }

  emitState() {
    const snapshot = this.getState();
    for (const listener of this.subscribers) {
      listener(snapshot);
    }
  }

  async init() {
    window.addEventListener("resize", this.handleResize);
    try {
      await this.mountRenderer(BACKEND_KEYS.WEBGPU);
      this.lastTimestamp = performance.now();
      this.rafId = window.requestAnimationFrame(this.tick);
    } catch (error) {
      this.errorMessage =
        error instanceof Error
          ? `Graphics initialization failed: ${error.message}`
          : "WebGPU and WebGL2 are unavailable on this device.";
      this.emitState();
    }
  }

  createStageCanvas() {
    const canvas = document.createElement("canvas");
    canvas.id = "lagoon-canvas";
    canvas.className = "lagoon-canvas";
    canvas.setAttribute(
      "aria-label",
      "Interactive WebGPU and WebGL2 tropical cave lagoon with procedural waterfall, koi fish, and live water ripples"
    );
    this.stageElement.replaceChildren(canvas);
    this.canvas = canvas;
    this.syncCanvasDimensions();
    return canvas;
  }

  syncCanvasDimensions() {
    if (!this.canvas) {
      return;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, this.activeQuality.maxDpr);
    const width = Math.max(1, Math.floor(this.stageElement.clientWidth * dpr));
    const height = Math.max(1, Math.floor(this.stageElement.clientHeight * dpr));
    this.canvas.width = width;
    this.canvas.height = height;
    this.frameState.width = width;
    this.frameState.height = height;
  }

  async mountRenderer(preferredBackend) {
    if (this.renderer) {
      this.renderer.destroy();
      this.renderer = null;
    }

    const result = await createRenderer({
      createCanvas: () => this.createStageCanvas(),
      preferredBackend,
    });

    this.renderer = result.renderer;
    this.canvas = result.canvas;
    this.activeBackend = result.backend;
    this.webgpuSupported = result.webgpuSupported;
    this.statusNotice = result.fallbackReason;
    this.errorMessage = null;

    this.handleResize();
    this.emitState();
  }

  async switchBackend(targetBackend) {
    if (this.isSwitching || targetBackend === this.activeBackend) {
      return;
    }
    if (targetBackend === BACKEND_KEYS.WEBGPU && !this.webgpuSupported) {
      return;
    }

    this.isSwitching = true;
    try {
      await this.mountRenderer(targetBackend);
    } catch (error) {
      this.errorMessage =
        error instanceof Error ? error.message : "Failed to switch graphics backend.";
      this.emitState();
    } finally {
      this.isSwitching = false;
    }
  }

  toggleBackend() {
    if (!this.webgpuSupported) {
      return;
    }
    const next =
      this.activeBackend === BACKEND_KEYS.WEBGPU ? BACKEND_KEYS.WEBGL2 : BACKEND_KEYS.WEBGPU;
    this.switchBackend(next);
  }

  setMood(moodKey) {
    const preset = MOOD_PRESETS[moodKey];
    if (!preset) {
      return;
    }
    this.activeMood = preset;
    this.targetClarity = preset.clarity;
    this.targetRippleEnergy = preset.rippleEnergy;
    this.emitState();
  }

  cycleMood() {
    const index = MOOD_PRESET_KEYS.indexOf(this.activeMood.id);
    const nextKey = MOOD_PRESET_KEYS[(index + 1) % MOOD_PRESET_KEYS.length];
    this.setMood(nextKey);
  }

  updateWaterParam(key, value) {
    if (!Number.isFinite(value)) {
      return;
    }
    if (key === "clarity") {
      this.targetClarity = clamp(0.25, 1.0, value);
    } else if (key === "rippleEnergy") {
      this.targetRippleEnergy = clamp(0.25, 1.8, value);
    }
    this.emitState();
  }

  setQuality(qualityKey) {
    const preset = QUALITY_PRESETS[qualityKey];
    if (!preset) {
      return;
    }
    this.activeQuality = preset;
    this.handleResize();
    this.emitState();
  }

  togglePause() {
    this.frameState.isPaused = !this.frameState.isPaused;
    this.emitState();
  }

  resetView() {
    this.interaction.resetView();
  }

  captureSnapshot() {
    if (!this.canvas || !this.renderer) {
      return null;
    }
    packLagoonUniforms(this.uniformData, this.frameState);
    this.renderer.render(this.uniformData);
    return this.canvas.toDataURL("image/png");
  }

  handleResize() {
    this.syncCanvasDimensions();
    if (this.renderer) {
      this.renderer.resize(this.frameState.width, this.frameState.height);
    }
  }

  updateMoodTransition(dt) {
    const blend = 1 - Math.exp(-dt * 2.6);
    this.frameState.sunset = lerp(this.frameState.sunset, this.activeMood.sunset, blend);
    this.frameState.night = lerp(this.frameState.night, this.activeMood.night, blend);
    this.frameState.clarity = lerp(this.frameState.clarity, this.targetClarity, blend);
    this.frameState.rippleEnergy = lerp(this.frameState.rippleEnergy, this.targetRippleEnergy, blend);
  }

  updateFpsMeter(dt) {
    this.fpsAccum += dt;
    this.fpsFrames += 1;
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
      this.emitState();
    }
  }

  tick(timestamp) {
    const rawDt = Math.min((timestamp - this.lastTimestamp) / 1000, 0.05);
    this.lastTimestamp = timestamp;
    const dt = rawDt > 0 ? rawDt : 0.016;

    this.frameState.deltaTime = dt;
    if (!this.frameState.isPaused) {
      this.frameState.time += dt;
    }

    this.updateMoodTransition(dt);
    this.interaction.update(dt, this.frameState);

    if (this.renderer && !this.isSwitching) {
      packLagoonUniforms(this.uniformData, this.frameState);
      this.renderer.render(this.uniformData);
    }

    this.updateFpsMeter(dt);
    this.rafId = window.requestAnimationFrame(this.tick);
  }

  destroy() {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener("resize", this.handleResize);
    this.interaction.destroy();
    if (this.renderer) {
      this.renderer.destroy();
      this.renderer = null;
    }
    this.subscribers.clear();
  }
}
