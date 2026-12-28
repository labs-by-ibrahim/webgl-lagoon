import { BACKEND_KEYS, MOOD_PRESET_KEYS } from "@/js/config/lagoon-config.js";

function downloadSnapshot(dataUrl, moodKey) {
  if (!dataUrl) {
    return;
  }
  const link = document.createElement("a");
  link.download = `webgl-lagoon-${moodKey}.png`;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function syncButtonGroup(buttons, activeKey, attr) {
  for (const btn of buttons) {
    const isMatch = btn.dataset[attr] === activeKey;
    btn.classList.toggle("is-active", isMatch);
    btn.setAttribute("aria-pressed", String(isMatch));
  }
}

export function createLagoonControls(lagoonScene) {
  const infoBtn = document.getElementById("btn-info");
  const infoPanel = document.getElementById("info-panel");
  const infoBackend = document.getElementById("info-backend");
  const infoFps = document.getElementById("info-fps");
  const infoNotice = document.getElementById("info-notice");
  const errorBanner = document.getElementById("lagoon-error");

  const backendButtons = Array.from(document.querySelectorAll("[data-backend]"));
  const moodButtons = Array.from(document.querySelectorAll("[data-mood]"));
  const qualityButtons = Array.from(document.querySelectorAll("[data-quality]"));

  const claritySlider = document.getElementById("slider-clarity");
  const clarityVal = document.getElementById("val-clarity");
  const rippleSlider = document.getElementById("slider-ripple-energy");
  const rippleVal = document.getElementById("val-ripple-energy");

  const pauseBtn = document.getElementById("btn-pause");
  const resetViewBtn = document.getElementById("btn-reset-view");
  const snapshotBtn = document.getElementById("btn-snapshot");

  let isInfoOpen = false;

  function syncInfoPanelState() {
    if (infoPanel) {
      infoPanel.hidden = !isInfoOpen;
    }
    if (infoBtn) {
      infoBtn.classList.toggle("is-active", isInfoOpen);
      infoBtn.setAttribute("aria-expanded", String(isInfoOpen));
    }
  }

  function closeInfoPanel() {
    if (!isInfoOpen) {
      return;
    }
    isInfoOpen = false;
    syncInfoPanelState();
  }

  function handleInfoToggle() {
    isInfoOpen = !isInfoOpen;
    syncInfoPanelState();
  }

  function handleClarityInput() {
    lagoonScene.updateWaterParam("clarity", Number(claritySlider.value));
  }

  function handleRippleInput() {
    lagoonScene.updateWaterParam("rippleEnergy", Number(rippleSlider.value));
  }

  function handlePauseToggle() {
    lagoonScene.togglePause();
  }

  function handleResetView() {
    lagoonScene.resetView();
  }

  function handleSnapshot() {
    const state = lagoonScene.getState();
    const dataUrl = lagoonScene.captureSnapshot();
    downloadSnapshot(dataUrl, state.moodKey);
  }

  function handleSceneState(state) {
    syncButtonGroup(backendButtons, state.backend, "backend");
    for (const btn of backendButtons) {
      if (btn.dataset.backend === BACKEND_KEYS.WEBGPU) {
        btn.disabled = !state.webgpuSupported;
        btn.title = state.webgpuSupported
          ? "Pure WebGPU (WGSL)"
          : "WebGPU is unavailable in this browser";
      }
    }

    syncButtonGroup(moodButtons, state.moodKey, "mood");
    syncButtonGroup(qualityButtons, state.qualityKey, "quality");

    if (infoBackend) {
      infoBackend.textContent = state.backend === BACKEND_KEYS.WEBGPU ? "WebGPU · WGSL" : "WebGL2 · GLSL";
    }
    if (infoFps) {
      infoFps.textContent = state.fps > 0 ? `${state.fps} FPS` : "-- FPS";
    }
    if (infoNotice) {
      infoNotice.textContent = state.statusNotice || "";
      infoNotice.hidden = !state.statusNotice;
    }
    if (errorBanner) {
      errorBanner.textContent = state.errorMessage || "";
      errorBanner.hidden = !state.errorMessage;
    }

    if (claritySlider) claritySlider.value = String(state.clarity);
    if (clarityVal) clarityVal.textContent = state.clarity.toFixed(2);
    if (rippleSlider) rippleSlider.value = String(state.rippleEnergy);
    if (rippleVal) rippleVal.textContent = state.rippleEnergy.toFixed(2);

    if (pauseBtn) {
      pauseBtn.classList.toggle("is-active", state.paused);
      pauseBtn.setAttribute("aria-pressed", String(state.paused));
      pauseBtn.textContent = state.paused ? "Resume" : "Pause";
    }
  }

  function handleKeyDown(event) {
    if (event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    const tag = event.target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") {
      return;
    }
    if (event.key === "Escape") {
      closeInfoPanel();
      return;
    }
    if (event.code === "Space") {
      event.preventDefault();
      lagoonScene.cycleMood();
      return;
    }
    if (event.code === "KeyP") {
      lagoonScene.togglePause();
      return;
    }
    if (event.code === "KeyR") {
      lagoonScene.toggleBackend();
      return;
    }

    const presetIndex = Number(event.key) - 1;
    if (presetIndex >= 0 && presetIndex < MOOD_PRESET_KEYS.length) {
      lagoonScene.setMood(MOOD_PRESET_KEYS[presetIndex]);
    }
  }

  function handleOutsidePointerDown(event) {
    if (!isInfoOpen || !infoPanel || !infoBtn) {
      return;
    }
    if (!infoPanel.contains(event.target) && !infoBtn.contains(event.target)) {
      closeInfoPanel();
    }
  }

  const backendHandlers = backendButtons.map((btn) => {
    const handler = () => {
      if (!btn.disabled) {
        lagoonScene.switchBackend(btn.dataset.backend);
      }
    };
    btn.addEventListener("click", handler);
    return { btn, handler };
  });

  const moodHandlers = moodButtons.map((btn) => {
    const handler = () => lagoonScene.setMood(btn.dataset.mood);
    btn.addEventListener("click", handler);
    return { btn, handler };
  });

  const qualityHandlers = qualityButtons.map((btn) => {
    const handler = () => lagoonScene.setQuality(btn.dataset.quality);
    btn.addEventListener("click", handler);
    return { btn, handler };
  });

  if (infoBtn) infoBtn.addEventListener("click", handleInfoToggle);
  if (claritySlider) claritySlider.addEventListener("input", handleClarityInput);
  if (rippleSlider) rippleSlider.addEventListener("input", handleRippleInput);
  if (pauseBtn) pauseBtn.addEventListener("click", handlePauseToggle);
  if (resetViewBtn) resetViewBtn.addEventListener("click", handleResetView);
  if (snapshotBtn) snapshotBtn.addEventListener("click", handleSnapshot);

  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("pointerdown", handleOutsidePointerDown);

  const unsubscribeScene = lagoonScene.subscribe(handleSceneState);

  function destroy() {
    unsubscribeScene();
    for (const { btn, handler } of backendHandlers) {
      btn.removeEventListener("click", handler);
    }
    for (const { btn, handler } of moodHandlers) {
      btn.removeEventListener("click", handler);
    }
    for (const { btn, handler } of qualityHandlers) {
      btn.removeEventListener("click", handler);
    }
    if (infoBtn) infoBtn.removeEventListener("click", handleInfoToggle);
    if (claritySlider) claritySlider.removeEventListener("input", handleClarityInput);
    if (rippleSlider) rippleSlider.removeEventListener("input", handleRippleInput);
    if (pauseBtn) pauseBtn.removeEventListener("click", handlePauseToggle);
    if (resetViewBtn) resetViewBtn.removeEventListener("click", handleResetView);
    if (snapshotBtn) snapshotBtn.removeEventListener("click", handleSnapshot);
    window.removeEventListener("keydown", handleKeyDown);
    window.removeEventListener("pointerdown", handleOutsidePointerDown);
  }

  return { destroy };
}
