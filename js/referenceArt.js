import * as THREE from "three";

const loader = new THREE.TextureLoader();
const textures = new Map();
const alphaMasks = new WeakMap();

/** Load artwork from the supplied reference assets in this static project. */
export function referenceTexture(name) {
  const assetPath = name.startsWith("ornate/") ? `../assets/${name}.png` : `../assets/reference/${name}.webp`;
  if (!textures.has(name)) {
    const url = new URL(assetPath, import.meta.url);
    const texture = loader.load(url.href);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    textures.set(name, texture);
  }
  return textures.get(name);
}

export function referenceSheet(name, width, height, { cutout = true, thickness = 0.018 } = {}) {
  const map = referenceTexture(name);
  const geometry = new THREE.PlaneGeometry(width, height);
  const face = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    map, side: THREE.DoubleSide, alphaTest: cutout ? 0.47 : 0, toneMapped: false,
  }));
  face.castShadow = cutout;
  if (cutout) {
    face.customDepthMaterial = new THREE.MeshDepthMaterial({
      map, alphaTest: 0.47, depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide,
    });
    // Ignore the blank pixels around a die-cut shape when picking it.
    face.raycast = function (raycaster, intersections) {
      const hits = [];
      THREE.Mesh.prototype.raycast.call(this, raycaster, hits);
      if (!hits.length || !map.image) return;
      if (!alphaMasks.has(map)) {
        const canvas = document.createElement("canvas");
        canvas.width = 160;
        canvas.height = 160;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(map.image, 0, 0, 160, 160);
        alphaMasks.set(map, ctx.getImageData(0, 0, 160, 160).data);
      }
      const alpha = alphaMasks.get(map);
      for (const h of hits) {
        const x = Math.min(159, Math.max(0, Math.floor(h.uv.x * 160)));
        const y = Math.min(159, Math.max(0, Math.floor((1 - h.uv.y) * 160)));
        if (alpha[(y * 160 + x) * 4 + 3] > 90) intersections.push(h);
      }
    };
  }
  const sheet = new THREE.Group();
  sheet.add(face);
  if (cutout && thickness) {
    const backing = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      map, color: "#E1BFA4", side: THREE.DoubleSide, alphaTest: 0.47, toneMapped: false,
    }));
    backing.position.z = -thickness;
    backing.raycast = () => {};
    sheet.add(backing);
  }
  return sheet;
}

export function markReference(sheet, data) {
  sheet.traverse((part) => {
    if (part.isMesh) part.userData = data;
  });
  return sheet;
}

export function placeReference(parent, name, width, height, x, y, z, options) {
  const sheet = referenceSheet(name, width, height, options);
  sheet.position.set(x, y, z);
  parent.add(sheet);
  return sheet;
}
