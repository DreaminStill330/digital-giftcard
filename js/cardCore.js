import * as THREE from "three";
import { artworkSize, applyImageTexture, reportImageError, subscribeMaterialImage, trackImageTexture } from "./imageResources.js";
import { referenceMaterial } from "./referenceArt.js";
import {
  createCutPaperMesh,
  createMattePaperMaterial,
  createPaperTexture,
} from "./textures.js";


function coverTypography(material) {
  const path = "assets/reference/cover-lettering-base.webp";
  subscribeMaterialImage(path, material, async (art, alive) => {
    const canvas = document.createElement("canvas");
    const [width, height] = artworkSize(path, art.naturalWidth, art.naturalHeight);
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.scale(width / art.naturalWidth, height / art.naturalHeight);
    const redraw = () => {
      const family=getComputedStyle(document.documentElement).getPropertyValue("--font-card").trim();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(art,0,0);
      ctx.textAlign="center";ctx.textBaseline="middle";
      ctx.font=`600 106px ${family || 'Georgia, serif'}`;
      ctx.shadowColor="#90572642";ctx.shadowOffsetY=3;ctx.shadowBlur=3;
      const gold=ctx.createLinearGradient(0,309,0,519);
      gold.addColorStop(0,"#925E2D");gold.addColorStop(.47,"#B68648");gold.addColorStop(1,"#825326");
      ctx.fillStyle=gold;
      ctx.fillText("Happy",768,361,380);
      ctx.fillText("Birthday",768,478,410);
      for (const [x,y,r] of [[572,381,17],[962,403,15],[902,317,10],[619,531,9]]) {
        ctx.beginPath();
        ctx.moveTo(x,y-r);
        ctx.quadraticCurveTo(x+2,y-2,x+r*.60,y);
        ctx.quadraticCurveTo(x+2,y+2,x,y+r);
        ctx.quadraticCurveTo(x-2,y+2,x-r*.60,y);
        ctx.quadraticCurveTo(x-2,y-2,x,y-r);
        ctx.fill();
      }
    };
    redraw();
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    applyImageTexture(material, trackImageTexture(path, map, "cover lettering", { owned: true }));
    try {
      await document.fonts?.load('600 106px "Cormorant Garamond"', "Happy Birthday");
      if (alive() && material.map === map) {
        redraw();
        map.needsUpdate = true;
      }
    } catch (error) {
      reportImageError(path, "cover typography", error);
    }
  }, error => reportImageError(path, "canvas texture", error));
}

/**
 * 上翻式手工立体纸艺贺卡外壳（开口朝下，整体向上翻开）：
 * - 闭合封面以粉色纸纹、叠纸花和烫金饰边呈现纸张质感；
 * - 向上翻开后形成真实的 L 型立体书舞台（水平底页 + 直立背页 + 折痕中缝）。
 */
export function createCardCore() {
  const root = new THREE.Group();
  root.position.set(0, 0.03, 0);

  const CARD_W = 5.4;
  const CARD_D = 4.45;
  const THICK = 0.044;

  const layerColors = {
    1: { base: "#F8CFDB", back: "#FCE4EB" }, // 草莓奶昔粉
    2: { base: "#CEE0E7", back: "#D8E7EF" }, // 鼠尾草薄荷绿
    3: { base: "#B99BDE", back: "#BBA3DF" }, // 迷雾薰衣草紫
  };

  const baseInnerMat = createMattePaperMaterial(layerColors[1].base);
  const backInnerMat = createMattePaperMaterial(layerColors[1].back);
  const edgeMat = createMattePaperMaterial("#FAF4EC");

  // 1) 水平底层卡纸页（开口朝向 +Z 观众方向，折痕在 -Z）
  const basePage = new THREE.Mesh(
    new THREE.BoxGeometry(CARD_W, THICK, CARD_D),
    [edgeMat, edgeMat, baseInnerMat, edgeMat, edgeMat, edgeMat]
  );
  basePage.castShadow = true;
  basePage.receiveShadow = true;
  basePage.userData = { action: "swipeSurface" };
  root.add(basePage);

  // 底部错落微显的三层彩色纸页厚度（一眼看出多层次手工贺卡叠层）
  const stackOffsets = [
    { color: "#DFF2EA", dy: -0.022, inset: 0.025 },
    { color: "#DCCAF2", dy: -0.044, inset: 0.05 },
  ];
  for (const st of stackOffsets) {
    const sheet = new THREE.Mesh(
      new THREE.BoxGeometry(CARD_W - st.inset, 0.018, CARD_D - st.inset),
      createMattePaperMaterial(st.color)
    );
    sheet.position.y = st.dy;
    sheet.receiveShadow = true;
    root.add(sheet);
  }

  // 底页内框烫金极细压线
  const baseBorder = createGoldBorder(CARD_W - 0.36, CARD_D - 0.36);
  baseBorder.position.y = THICK / 2 + 0.003;
  root.add(baseBorder);

  // 2) 顶部铰链枢轴（位于 z = -CARD_D / 2，向上翻开！）
  const topHinge = new THREE.Group();
  topHinge.position.set(0, THICK / 2 + 0.012, -CARD_D / 2);
  root.add(topHinge);

  const coverOuterMat = referenceMaterial("cover", new THREE.MeshBasicMaterial({ toneMapped: false }));

  coverTypography(coverOuterMat);

  // 盖板：从铰链 z=0 向前延伸至 z=+CARD_D（闭合时覆盖底页）
  const coverSlab = new THREE.Mesh(
    new THREE.BoxGeometry(CARD_W, THICK, CARD_D),
    [edgeMat, edgeMat, coverOuterMat, backInnerMat, edgeMat, edgeMat]
  );
  coverSlab.position.set(0, THICK / 2, CARD_D / 2);
  coverSlab.castShadow = true;
  coverSlab.receiveShadow = true;
  coverSlab.userData = { action: "swipeSurface", upperEdge: CARD_D / 2 - .65 };
  topHinge.add(coverSlab);

  // 翻开后的内侧背板极细金线边框
  const backBorder = createGoldBorder(CARD_W - 0.42, CARD_D - 0.42);
  backBorder.rotation.x = Math.PI;
  backBorder.position.set(0, -0.004, CARD_D / 2);
  topHinge.add(backBorder);

  // 书脊顶折痕柔影
  const foldShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(CARD_W - 0.16, 0.2),
    new THREE.MeshBasicMaterial({
      color: 0x7b636d,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    })
  );
  foldShadow.rotation.x = -Math.PI / 2;
  foldShadow.position.set(0, THICK / 2 + 0.004, -CARD_D / 2 + 0.12);
  root.add(foldShadow);

  // 4) 前沿可点击翻页小纸角（开口朝下方的右下角与左下角）
  const nextCurl = createPageCornerTab("#F9D8DF", 1);
  nextCurl.position.set(CARD_W / 2 - 0.36, THICK / 2 + 0.018, CARD_D / 2 - 0.34);
  nextCurl.traverse((c) => {
    c.userData = { action: "turnForward" };
  });
  root.add(nextCurl);

  const prevCurl = createPageCornerTab("#E4D8F2", -1);
  prevCurl.position.set(-CARD_W / 2 + 0.36, THICK / 2 + 0.018, CARD_D / 2 - 0.34);
  prevCurl.traverse((c) => {
    c.userData = { action: "turnBack" };
  });
  root.add(prevCurl);

  // 5) 立体机关挂载锚点（baseAnchor 位于水平底页中心；backAnchor 挂在立起背页上）
  const stageAnchor = new THREE.Group();
  stageAnchor.position.set(0, THICK / 2 + 0.004, 0.12);
  root.add(stageAnchor);

  const backAnchor = new THREE.Group();
  backAnchor.position.set(0, -0.008, CARD_D * 0.46);
  backAnchor.rotation.x = Math.PI / 2;
  topHinge.add(backAnchor);

  let openProgress = 0;
  let targetOpen = 0;
  let pagePull = 0;
  let targetPull = 0;
  let currentTheme = 1;

  const setOpen = (isOpen) => {
    targetOpen = isOpen ? 1 : 0;
  };

  const setLayerTheme = (idx) => {
    if (currentTheme === idx) return;
    currentTheme = idx;
    const t = layerColors[idx] || layerColors[1];
    baseInnerMat.map = createPaperTexture(t.base, 10);
    baseInnerMat.needsUpdate = true;
    backInnerMat.map = createPaperTexture(t.back, 10);
    backInnerMat.needsUpdate = true;
  };

  const update = (dt) => {
    openProgress += (targetOpen - openProgress) * Math.min(1, dt * 6.2);
    // 绕顶部折痕向上翻开约 108 度，形成立体贺卡 L 型小剧场
    pagePull += (targetPull - pagePull) * Math.min(1, dt * 17);
    topHinge.rotation.x = -openProgress * (Math.PI * 0.6) + pagePull;
    coverSlab.castShadow = openProgress < .35;

    // 闭合时隐藏“上一页”角标，打开后显示前后翻页角标
    prevCurl.visible = openProgress > 0.35;
    nextCurl.visible = true;

    return openProgress;
  };

  return {
    root,
    stageAnchor,
    backAnchor,
    setOpen,
    setPagePull(pull) { targetPull = pull; },
    setLayerTheme,
    update,
    getOpenProgress: () => openProgress,
    isOpening: () => targetOpen > 0,
    CARD_W,
    CARD_D,
  };
}

function createPageCornerTab(colorHex, dir) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(dir * 0.32, 0);
  s.lineTo(0, 0.32);
  s.closePath();
  const tab = createCutPaperMesh(s, 0.016, createMattePaperMaterial(colorHex));
  tab.rotation.x = -Math.PI / 2;
  tab.rotation.z = dir > 0 ? 0 : Math.PI / 2;
  // 微翘角提示可点击/向上翻页
  tab.rotation.y = dir * -0.14;
  return tab;
}

function createGoldBorder(w, d) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, -d / 2);
  shape.lineTo(w / 2, -d / 2);
  shape.lineTo(w / 2, d / 2);
  shape.lineTo(-w / 2, d / 2);
  shape.closePath();

  const hole = new THREE.Path();
  const t = 0.026;
  hole.moveTo(-w / 2 + t, -d / 2 + t);
  hole.lineTo(-w / 2 + t, d / 2 - t);
  hole.lineTo(w / 2 - t, d / 2 - t);
  hole.lineTo(w / 2 - t, -d / 2 + t);
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  return new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      color: 0xd9b48a,
      roughness: 0.55,
      metalness: 0.18,
      side: THREE.DoubleSide,
    })
  );
}
