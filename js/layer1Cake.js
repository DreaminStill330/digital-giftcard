import * as THREE from "three";
import { CARD_CONFIG } from "../config.js";
import { createPaperLift } from "./paperLift.js";
import { plaque } from "./cardOrnaments.js";
import { placeReference } from "./referenceArt.js";

export function createLayer1Cake() {
  const root = new THREE.Group();
  placeReference(root, "ornate/birthday-arch", 4.80, 4.16, 0, 2.10, -1.71, { cutout: false });

  const lift = createPaperLift(root, {
    width: 3.12, depth: 1.03, centerZ: -.05, rise: .36, color: "#F3D1D8",
  });
  const cake = placeReference(lift.platform, "ornate/cake", 3.16, 3.34, 0, 1.60, .27, { thickness: .045 });
  const flameTime = { value: 0 };
  cake.children[0].material.onBeforeCompile = shader => {
    shader.uniforms.flameTime = flameTime;
    shader.fragmentShader = "uniform float flameTime;\n" + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `
      vec2 flameUV = vMapUv;
      float intensity = 0.0;
      for (int candle = 0; candle < 5; candle++) {
        float index = float(candle);
        float center = .371 + .0665 * index;
        float foot = .877 + .019 * (1.0 - abs(index - 2.0) * .5);
        float upward = smoothstep(foot, foot + .063, vMapUv.y);
        float influence = upward * (1.0 - smoothstep(.019, .032, abs(vMapUv.x - center)));
        float flicker = sin(flameTime * (2.6 + index * .34) + index * 1.81);
        flameUV.x -= influence * (.0049 * flicker + .0028 * sin(flameTime * 4.7 + index));
        flameUV.y -= influence * .0038 * flicker;
        intensity += influence * (.035 + .055 * flicker);
      }
      vec4 sampledDiffuseColor = texture2D(map, flameUV);
      diffuseColor *= sampledDiffuseColor;
      diffuseColor.rgb *= 1.0 + intensity;
    `);
  };
  plaque(root, CARD_CONFIG.layer1.en, CARD_CONFIG.layer1.zh, 4.14);

  let active = false;
  let progress = 0;
  return {
    root,
    setActive(next) { active = next; },
    update(dt, elapsed) {
      flameTime.value = elapsed;
      progress += ((active ? 1 : 0) - progress) * Math.min(1, dt * 6.5);
      root.visible = progress > (active ? .015 : .12);
      lift.update(progress);
      root.scale.y = Math.max(.001, progress);
    },
  };
}
