import imagesLoaded from "imagesloaded";
import { LagoonScene } from "@/js/lagoon/lagoon-scene.js";
import { createLagoonControls } from "@/js/ui/lagoon-controls.js";

document.documentElement.classList.add("js");

async function init() {
  const stage = document.getElementById("lagoon-stage");
  if (!stage) {
    return;
  }

  const lagoonScene = new LagoonScene(stage);
  const lagoonControls = createLagoonControls(lagoonScene);
  await lagoonScene.init();

  window.addEventListener("beforeunload", () => {
    lagoonControls.destroy();
    lagoonScene.destroy();
  });
}

imagesLoaded(document.body, () => {
  document.body.classList.remove("loading");
  init();
});
