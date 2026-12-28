import { BACKEND_KEYS } from "@/js/config/lagoon-config.js";
import { WebGPURenderer } from "@/js/lagoon/webgpu-renderer.js";
import { WebGLRenderer } from "@/js/lagoon/webgl-renderer.js";

export async function isWebGPUAvailable() {
  if (typeof navigator === "undefined" || !navigator.gpu) {
    return false;
  }
  try {
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
    return Boolean(adapter);
  } catch {
    return false;
  }
}

export async function createRenderer({ createCanvas, preferredBackend = BACKEND_KEYS.WEBGPU }) {
  const webgpuSupported = await isWebGPUAvailable();
  const shouldTryWebGPU = preferredBackend === BACKEND_KEYS.WEBGPU && webgpuSupported;

  if (shouldTryWebGPU) {
    const webgpuCanvas = createCanvas();
    try {
      const renderer = await WebGPURenderer.create(webgpuCanvas);
      return {
        renderer,
        canvas: webgpuCanvas,
        backend: BACKEND_KEYS.WEBGPU,
        webgpuSupported,
        fallbackReason: null,
      };
    } catch (error) {
      // A canvas bound to WebGPU cannot be reused for WebGL2, so mount a fresh canvas.
      const fallbackCanvas = createCanvas();
      const fallbackRenderer = WebGLRenderer.create(fallbackCanvas);
      return {
        renderer: fallbackRenderer,
        canvas: fallbackCanvas,
        backend: BACKEND_KEYS.WEBGL2,
        webgpuSupported: false,
        fallbackReason: error instanceof Error ? error.message : "WebGPU initialization failed.",
      };
    }
  }

  const webglCanvas = createCanvas();
  const renderer = WebGLRenderer.create(webglCanvas);
  return {
    renderer,
    canvas: webglCanvas,
    backend: BACKEND_KEYS.WEBGL2,
    webgpuSupported,
    fallbackReason:
      preferredBackend === BACKEND_KEYS.WEBGPU && !webgpuSupported
        ? "WebGPU unavailable — running pure WebGL2 (GLSL)."
        : null,
  };
}
