import * as THREE from "three";
import { createMattePaperMaterial } from "./textures.js";

// Two parallel folded cardstock walls carry the payload from the bottom page.
export function createPaperLift(parent, { width, depth, centerZ, rise, color, deck = true }) {
  const platform = new THREE.Group();
  const stock = createMattePaperMaterial(color);
  const edge = createMattePaperMaterial("#F5E3CF");
  const folds = [centerZ - depth / 2, centerZ + depth / 2].map(z => {
    const hinge = new THREE.Group();
    hinge.position.set(0, .013, z);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(width, rise, .018), stock);
    wall.position.y = rise / 2;
    wall.castShadow = true;
    wall.receiveShadow = true;
    hinge.add(wall);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(width, .014, .10), edge);
    foot.position.set(0, .004, z);
    parent.add(foot, hinge);
    return hinge;
  });
  if (deck) {
    const top = new THREE.Mesh(new THREE.BoxGeometry(width + .13, .036, depth + .12), stock);
    const lamination = new THREE.Mesh(new THREE.BoxGeometry(width + .15, .011, depth + .14), edge);
    top.position.set(0, -.018, centerZ);
    lamination.position.set(0, -.039, centerZ);
    top.castShadow = true;
    top.receiveShadow = true;
    platform.add(top, lamination);
  }
  parent.add(platform);

  return {
    platform,
    update(progress) {
      const angle = (1 - progress) * Math.PI / 2;
      for (const hinge of folds) hinge.rotation.x = -angle;
      platform.position.y = .013 + rise * Math.cos(angle);
      platform.position.z = -rise * Math.sin(angle);
    },
  };
}
