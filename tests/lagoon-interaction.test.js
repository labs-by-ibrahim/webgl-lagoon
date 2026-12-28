import { describe, expect, test } from "bun:test";
import { projectScreenToWaterUv } from "@/js/lagoon/lagoon-interaction.js";

const BASE_STATE = {
  width: 1920,
  height: 1080,
  time: 0,
  parallaxX: 0,
  parallaxY: 0,
  zoomOffset: 0,
};

describe("lagoon-interaction water plane ray projection", () => {
  test("returns null for rays aimed at or above the sky horizon", () => {
    expect(projectScreenToWaterUv(0.5, 0.8, BASE_STATE)).toBeNull();
    expect(projectScreenToWaterUv(0.5, 0.95, BASE_STATE)).toBeNull();
  });

  test("maps lower-center lagoon clicks into normalized water simulation UVs", () => {
    const hit = projectScreenToWaterUv(0.5, 0.25, BASE_STATE);
    expect(hit).not.toBeNull();
    expect(hit.u).toBeGreaterThan(0);
    expect(hit.u).toBeLessThan(1);
    expect(hit.v).toBeGreaterThan(0);
    expect(hit.v).toBeLessThan(1);
  });

  test("maps left and right clicks monotonically across water U", () => {
    const leftHit = projectScreenToWaterUv(0.35, 0.25, BASE_STATE);
    const rightHit = projectScreenToWaterUv(0.65, 0.25, BASE_STATE);
    expect(leftHit).not.toBeNull();
    expect(rightHit).not.toBeNull();
    expect(leftHit.u).toBeLessThan(rightHit.u);
  });

  test("maps lower clicks closer to foreground shore than higher lagoon clicks", () => {
    const nearHit = projectScreenToWaterUv(0.5, 0.16, BASE_STATE);
    const farHit = projectScreenToWaterUv(0.5, 0.34, BASE_STATE);
    expect(nearHit).not.toBeNull();
    expect(farHit).not.toBeNull();
    expect(nearHit.v).toBeLessThan(farHit.v);
  });
});
