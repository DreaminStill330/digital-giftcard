import * as THREE from "three";
import { mobileRendering } from "./renderPerformance.js";
import { applyImageTexture, reportImageError, subscribeMaterialImage, trackImageTexture } from "./imageResources.js";

const paperCache = new Map();
const bumpCache = new Map();
const plushCache = new Map();

/**
 * 细腻哑光染色卡纸 / 棉纸程序化纹理（带柔和纤维与微粒）
 */
export function createPaperTexture(hexColor = "#FFFBF4", grain = 10) {
  const key = `${hexColor}_${grain}`;
  if (paperCache.has(key)) return paperCache.get(key);

  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = hexColor;
  ctx.fillRect(0, 0, size, size);

  const img = ctx.getImageData(0, 0, size, size);
  const data = img.data;
  for (let i = 0; i < data.length; i += 4) {
    const delta = (Math.random() - 0.5) * grain;
    data[i] = Math.min(255, Math.max(0, data[i] + delta));
    data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + delta));
    data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + delta));
  }
  ctx.putImageData(img, 0, 0);

  // 柔和棉纸纤维丝
  for (let i = 0; i < 190; i++) {
    ctx.strokeStyle =
      i % 2 === 0 ? "rgba(255,255,255,0.22)" : "rgba(155,135,125,0.06)";
    ctx.lineWidth = 0.65;
    const x = Math.random() * size;
    const y = Math.random() * size;
    const a = Math.random() * Math.PI * 2;
    const len = 3 + Math.random() * 9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  paperCache.set(key, tex);
  return tex;
}

/**
 * 纸面凹凸法线/Bump贴图（呈现厚艺术纸细腻肌理）
 */
export function createPaperBumpTexture(strength = 18) {
  if (bumpCache.has(strength)) return bumpCache.get(strength);
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, size, size);
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = 128 + (Math.random() - 0.5) * strength;
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  bumpCache.set(strength, tex);
  return tex;
}

/**
 * 创建标准哑光卡纸材质（避免塑料反光，统一柔和纸感）
 */
export function createMattePaperMaterial(hexColor, extra = {}) {
  return new THREE.MeshStandardMaterial({
    map: createPaperTexture(hexColor, 10),
    bumpMap: createPaperBumpTexture(16),
    bumpScale: 0.008,
    roughness: 0.94,
    metalness: 0.0,
    ...extra,
  });
}

/**
 * 礼盒内 Q 版毛绒玩偶专属短绒毛织物纹理（毛茸茸柔软质感）
 */
export function createPlushTexture(hexColor = "#FFF2F4") {
  if (plushCache.has(hexColor)) return plushCache.get(hexColor);

  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = hexColor;
  ctx.fillRect(0, 0, size, size);

  // 高密度毛绒簇笔触
  for (let i = 0; i < 3600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 2 + Math.random() * 4.5;
    const ang = Math.random() * Math.PI * 2;
    ctx.strokeStyle =
      i % 2 === 0 ? "rgba(255,255,255,0.28)" : "rgba(130,96,102,0.08)";
    ctx.lineWidth = 1.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  plushCache.set(hexColor, tex);
  return tex;
}

/**
 * 无字封面的棉纸纹理和双层细金线框
 */
export function createBlankArtCoverTexture() {
  const w = 1024;
  const h = 1280;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "#FFF0F5");
  bg.addColorStop(0.48, "#F8C6D9");
  bg.addColorStop(1, "#EFA4C4");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 细腻特种棉纸纤维
  for (let i = 0; i < 6500; i++) {
    ctx.fillStyle =
      i % 2 === 0 ? "rgba(255,255,255,0.24)" : "rgba(155,130,118,0.045)";
    ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }

  // 外圈双层烫香槟金压凹细框
  ctx.strokeStyle = "rgba(208, 174, 134, 0.72)";
  ctx.lineWidth = 3;
  ctx.strokeRect(72, 72, w - 144, h - 144);

  ctx.strokeStyle = "rgba(208, 174, 134, 0.38)";
  ctx.lineWidth = 1.8;
  ctx.strokeRect(94, 94, w - 188, h - 188);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * 简洁双语铭牌贴图（只承载用户指定文案，无任何多余装饰提示语）
 */
export function createCardTextTexture({
  bgHex = "#FFFDF9",
  borderHex = "#E4C1B6",
  textOnly = false,
  en = "",
  zh = "",
  width = 768,
  height = 384,
  enSize = 36,
  zhSize = 32,
  enColor = "#544149",
  zhColor = "#715860",
}) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  const family = getComputedStyle(document.documentElement).getPropertyValue("--font-card").trim()
    || '"Cormorant Garamond", "Noto Serif SC", serif';
  const paint = () => {
    ctx.clearRect(0, 0, width, height);
    if (!textOnly) {
      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, width, height);

      for (let i = 0; i < 2000; i++) {
        ctx.fillStyle =
          i % 2 === 0 ? "rgba(255,255,255,0.22)" : "rgba(150,125,115,0.04)";
        ctx.fillRect(Math.random() * width, Math.random() * height, 2, 2);
      }

      ctx.strokeStyle = borderHex;
      ctx.lineWidth = 6;
      ctx.strokeRect(18, 18, width - 36, height - 36);

      ctx.strokeStyle = "rgba(255,255,255,0.75)";
      ctx.lineWidth = 2;
      ctx.strokeRect(28, 28, width - 56, height - 56);
    }

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const drawWrapped = (text, font, color, startY, lineH, maxW) => {
      ctx.font = font;
      ctx.fillStyle = color;
      const tokens = text.includes(" ") ? text.split(" ") : text.split("");
      const sep = text.includes(" ") ? " " : "";
      const lines = [];
      let current = "";
      for (const tk of tokens) {
        const test = current ? current + sep + tk : tk;
        if (ctx.measureText(test).width > maxW && current) {
          lines.push(current);
          current = tk;
        } else {
          current = test;
        }
      }
      if (current) lines.push(current);
      const totalH = lines.length * lineH;
      let y = startY - totalH / 2 + lineH / 2;
      for (const line of lines) {
        ctx.fillText(line, width / 2, y);
        y += lineH;
      }
    };

    if (en && zh) {
      drawWrapped(
        en,
        `600 ${enSize}px ${family}`,
        enColor,
        height * 0.36,
        enSize * 1.24,
        width - 88
      );
      drawWrapped(
        zh,
        `600 ${zhSize}px ${family}`,
        zhColor,
        height * 0.69,
        zhSize * 1.35,
        width - 88
      );
    } else {
      drawWrapped(
        en || zh,
        `600 ${enSize}px ${family}`,
        enColor,
        height * 0.5,
        enSize * 1.3,
        width - 88
      );
    }

  };
  paint();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (document.fonts) {
    Promise.allSettled([
      document.fonts.load('600 32px "Cormorant Garamond"',en||"Gift"),
      document.fonts.load('600 32px "Noto Serif SC"',zh||"礼品"),
    ]).then(() => {paint();tex.needsUpdate=true;});
  }
  return tex;
}

/**
 * 竖版 4:3 (3:4) 纸艺相框贴图：空置时保留纯净纸艺相框角缝，不显示任何多余说明文字
 */
export function createPhotoSlotMaterial(index, facetCfg, photoDebug) {
  const w = 480;
  const h = 640; // 竖版 4:3
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  const paintCleanMat = () => {
    ctx.fillStyle = "#FFFDFB";
    ctx.fillRect(0, 0, w, h);

    // 淡马卡龙内衬底纸
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "#FFFFFF");
    grad.addColorStop(1, facetCfg.color);
    ctx.fillStyle = grad;
    ctx.fillRect(26, 26, w - 52, h - 52);

    // 纯白相片卡纸开窗内垫
    ctx.fillStyle = "#FCF9FD";
    ctx.fillRect(42, 42, w - 84, h - 84);

    // 优雅虚线框 + 四角卡纸斜插角（无多余提示文字）
    ctx.save();
    ctx.setLineDash([7, 7]);
    ctx.strokeStyle = facetCfg.accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(58, 58, w - 116, h - 116);
    ctx.restore();

    ctx.fillStyle = facetCfg.color;
    const s = 34;
    const corners = [
      [42, 42, 1, 1],
      [w - 42, 42, -1, 1],
      [42, h - 42, 1, -1],
      [w - 42, h - 42, -1, -1],
    ];
    for (const [cx, cy, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + dx * s, cy);
      ctx.lineTo(cx, cy + dy * s);
      ctx.closePath();
      ctx.fill();
    }
  };

  paintCleanMat();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  if (photoDebug) {
    photoDebug.texture(index, { created: true, version: tex.version });
    tex.onUpdate = () => photoDebug.texture(index, { uploadedVersion: tex.version });
  }
  const material = new THREE.MeshStandardMaterial({ map: tex, roughness: .9 });
  const disposePlaceholder = () => {
    material.removeEventListener("dispose", disposePlaceholder);
    tex.dispose();
  };
  material.addEventListener("dispose", disposePlaceholder);
  const path = facetCfg.photoUrl;
  if (path) {
    photoDebug?.texture(index, { request: "等待" });
    subscribeMaterialImage(path, material, img => {
      photoDebug?.texture(index, { request: "load", loadError: null, naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight });
      const photoCanvas = document.createElement("canvas");
      photoCanvas.width = w;
      photoCanvas.height = h;
      const photoContext = photoCanvas.getContext("2d");
      photoContext.fillStyle = "#FFFDFB";
      photoContext.fillRect(0, 0, w, h);
      const scale = Math.min((w * .90) / img.naturalWidth, (h * .90) / img.naturalHeight);
      const width = img.naturalWidth * scale;
      const height = img.naturalHeight * scale;
      photoContext.drawImage(img, (w - width) / 2, (h - height) / 2, width, height);
      const photo = new THREE.CanvasTexture(photoCanvas);
      photo.colorSpace = tex.colorSpace;
      photo.anisotropy = tex.anisotropy;
      photo.onUpdate = tex.onUpdate && (() => photoDebug.texture(index, { uploadedVersion: photo.version }));
      applyImageTexture(material, trackImageTexture(path, photo, `photo ${index + 1}`, { owned: true }));
      disposePlaceholder();
      photoDebug?.texture(index, { drawn: true, updated: true, version: photo.version });
    }, error => {
      photoDebug?.texture(index, { request: "error", loadError: error.message });
      reportImageError(path, "canvas texture", error);
    });
  }

  return material;
}

/**
 * 柔光光斑贴图（用于礼盒灯串微光）
 */
export function createBokehTexture() {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    2,
    size / 2,
    size / 2,
    size / 2
  );
  grad.addColorStop(0, "rgba(255, 250, 232, 1)");
  grad.addColorStop(0.35, "rgba(255, 236, 198, 0.55)");
  grad.addColorStop(1, "rgba(255, 236, 198, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 工具函数：将 2D Shape 挤出为薄而干净的刀模裁切纸片（带干净卡纸边）
 */
export function createCutPaperMesh(shape, thickness = 0.032, faceMat, edgeMat = null) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 24,
  });
  // 让挤出中心对齐在 z = 0，便于层叠对齐
  geo.translate(0, 0, -thickness / 2);
  const sideMat = edgeMat || createMattePaperMaterial("#FCF8F2");
  const mesh = new THREE.Mesh(geo, [faceMat, sideMat]);
  mesh.castShadow = true;
  if (mobileRendering) {
    geo.computeBoundingBox();
    const bounds = geo.boundingBox;
    mesh.castShadow = Math.max(bounds.max.x - bounds.min.x, bounds.max.y - bounds.min.y) >= .24;
  }
  mesh.receiveShadow = true;
  return mesh;
}
