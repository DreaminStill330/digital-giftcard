import * as THREE from "three";
import { markReference, placeReference, referenceMaterial } from "./referenceArt.js";
import {
  createCutPaperMesh,
  createMattePaperMaterial,
  createPhotoSlotMaterial,
} from "./textures.js";
import { createPaperLift } from "./paperLift.js";
import { plaque } from "./cardOrnaments.js";
import { carouselHorse } from "./carouselHorse.js";

/**
 * 第三层：纯纸艺立体旋转木马照片墙（迷雾薰衣草紫主色）
 * 严格遵循纸艺原则：
 * - 六角折叠卡纸底座 + 六片独立马卡龙色折叠纸顶篷 + 扁平纸杆支撑
 * - 每一面为刀模裁切的多层剪纸风 Q 版卡通小马（浅浮雕叠纸轮廓，绝非塑料球柱拼凑）
 * - 每一面托起一个大尺寸竖版 4:3（3:4）层叠纸艺相框，保留干净空位
 */
export function createLayer3Carousel(config, photoDebug) {
  const root = new THREE.Group();
  const facets = config.layer3.facets;
  const COUNT = facets.length; // 6 面
  const stepAngle = (Math.PI * 2) / COUNT;
  // Negative Y rotation is clockwise from the raised default camera.
  const autoSpinRadiansPerSecond = -0.2;

  const creamMat = createMattePaperMaterial("#FFFBF4");
  const lavenderMat = createMattePaperMaterial("#A77CCF");
  const goldPaperMat = createMattePaperMaterial("#E4C38A");

  const lift = createPaperLift(root, {
    width: 2.84, depth: 1.68, centerZ: -.18, rise: .30, color: "#C9B1E5", deck: false,
  });
  const platform = lift.platform;

  // 1) 六角叠纸舞台底座（可真实在贺卡层内折叠支撑的六边形台面）
  const basePlate = new THREE.Mesh(
    new THREE.CylinderGeometry(1.92, 1.98, 0.13, 60),
    lavenderMat
  );
  basePlate.position.y = 0.07;
  basePlate.receiveShadow = true;
  basePlate.castShadow = true;
  platform.add(basePlate);

  for (const y of [.025, .135]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.927, .019, 7, 60), goldPaperMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = y;
    platform.add(ring);
  }
  const pearlGeometry = new THREE.SphereGeometry(.027, 6, 5);
  const pearls = new THREE.InstancedMesh(pearlGeometry, creamMat, 96);
  const pearlMatrix = new THREE.Matrix4();
  for (let i = 0; i < 96; i++) {
    const a = i / 96 * Math.PI * 2;
    pearls.setMatrixAt(i, pearlMatrix.makeTranslation(Math.sin(a) * 1.931, .115, Math.cos(a) * 1.931));
  }
  platform.add(pearls);

  placeReference(root, "ornate/carousel-back", 4.80, 4.16, 0, 2.10, -1.78, { cutout: false });

  // 可旋转六面纸艺旋转木马转盘
  const spinner = new THREE.Group();
  spinner.position.y = 0.08;
  platform.add(spinner);

  // 中心六棱折纸立柱（2.85 高，承托大尺寸竖版 4:3 相框与伞篷）
  const centerColumn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.28, 2.82, 6),
    creamMat
  );
  centerColumn.position.y = 1.41;
  centerColumn.castShadow = true;
  spinner.add(centerColumn);

  // 顶篷下沿六角卡纸环盘
  const canopyDisk = new THREE.Mesh(
    new THREE.CylinderGeometry(1.78, 1.78, 0.04, 6),
    creamMat
  );
  canopyDisk.position.y = 2.82;
  canopyDisk.castShadow = true;
  spinner.add(canopyDisk);

  const horses = [];
  const R_FACET = 1.48;

  facets.forEach((facet, idx) => {
    const angle = idx * stepAngle;
    const facetMat = createMattePaperMaterial(facet.color);
    const accentMat = createMattePaperMaterial(facet.accent);

    const facetGroup = new THREE.Group();
    facetGroup.rotation.y = angle;
    spinner.add(facetGroup);

    const roofRise = .76;
    const roofRun = 1.59;
    const roofPanel = placeReference(facetGroup, "ornate/carousel-facet",
      1.92, Math.hypot(roofRise, roofRun), 0, 2.79 + roofRise / 2, roofRun / 2);
    roofPanel.rotation.x = -Math.atan2(roofRun, roofRise);
    tintLavenderPaper(roofPanel.children[0].material, facet.accent);

    const valance = placeReference(facetGroup, "ornate/carousel-valance",
      1.93, .45, 0, 2.69, 1.65, { thickness: .024 });
    tintLavenderPaper(valance.children[0].material, facet.color);

    // 底座这一面的独立彩色六分楔形卡纸垫
    const baseSlice = createCutPaperMesh(
      makeTrapezoidShape(0.10, 1.63, 1.45),
      0.024,
      facetMat
    );
    baseSlice.rotation.x = -Math.PI / 2;
    baseSlice.position.set(0, .136, .81);
    facetGroup.add(baseSlice);
    const skirtGeometry = new THREE.CylinderGeometry(1.945, 1.987, .143, 18, 1, true,
      -stepAngle / 2, stepAngle);
    const skirtMat = referenceMaterial("ornate/carousel-base", new THREE.MeshBasicMaterial({ toneMapped: false }));
    tintLavenderPaper(skirtMat, facet.color);
    const skirt = new THREE.Mesh(skirtGeometry, skirtMat);
    skirt.position.y = -.007;
    facetGroup.add(skirt);

    // 扁平压线感香槟金卡纸立柱
    const poleS = makeRectShape(0.055, 2.8);
    const pole = createCutPaperMesh(poleS, 0.024, goldPaperMat);
    pole.position.set(0, 1.41, R_FACET - 0.12);
    facetGroup.add(pole);

    // 升降动态组：Q 版剪纸小马 + 托起的大尺寸竖版 4:3 相框
    const horseRig = new THREE.Group();
    horseRig.position.set(0, 0.22, R_FACET);
    facetGroup.add(horseRig);

    carouselHorse(horseRig,idx);

    // B) 小马托起的大尺寸竖版 4:3（3:4）层叠纸艺相框（1.16 宽 × 1.54 高）
    const frameGroup = new THREE.Group();
    frameGroup.position.set(0, 1.58, -0.02);

    const FRAME_W = 1.16;
    const FRAME_H = 1.54; // 竖版 4:3 (3:4)

    const frame = placeReference(frameGroup, "ornate/carousel-frame",
      FRAME_W + .14, FRAME_H + .14, 0, 0, .036, { thickness: .035 });
    tintLavenderPaper(frame.children[0].material, facet.accent);
    markReference(frame, { action: "selectFacet", facetIndex: idx });
    if (facet.photoUrl) {
      const photoWidth = FRAME_W * .82;
      const photoPlane = new THREE.Mesh(new THREE.PlaneGeometry(photoWidth, photoWidth * 4 / 3),
        createPhotoSlotMaterial(idx, facet, photoDebug));
      photoPlane.position.z = .058;
      photoPlane.userData = { action: "selectFacet", facetIndex: idx };
      frameGroup.add(photoPlane);
      photoDebug?.texture(idx, { planeAttached: true });
    }

    // 相框背面也覆上本面彩色卡纸（360° 背面亦保持干净精致）
    const backFace = new THREE.Mesh(
      new THREE.PlaneGeometry(FRAME_W, FRAME_H),
      accentMat
    );
    backFace.rotation.y = Math.PI;
    backFace.position.z = -0.017;
    frameGroup.add(backFace);

    horseRig.add(frameGroup);
    horses.push({ horseRig, phase: idx * stepAngle });
  });

  // 顶部镂空纸艺星冠
  const starS = makeFourPointStar(0.24);
  const finial = createCutPaperMesh(starS, 0.028, goldPaperMat);
  finial.position.y = 3.68;
  spinner.add(finial);

  const banner=plaque(root,config.layer3.titleEn,config.layer3.titleZh,3.75);
  banner.position.z = 2.06;

  let active = false;
  let popScale = 0.001;
  let targetAngle = 0;
  let currentAngle = 0;
  let stepping = false;
  let hoverPaused = false;
  let previewOpen = false;
  let currentIndex = 0;

  const setActive = (next) => {
    active = next;
    if (!active) {
      stepping = false;
      hoverPaused = false;
      targetAngle = currentAngle;
    }
  };

  const focusFacet = (idx) => {
    stepping = true;
    currentIndex = ((idx % COUNT) + COUNT) % COUNT;
    const desired = -currentIndex * stepAngle;
    const diff = Math.atan2(
      Math.sin(desired - currentAngle),
      Math.cos(desired - currentAngle)
    );
    targetAngle = currentAngle + diff;
  };

  const stepFacet = (delta) => {
    focusFacet(currentIndex + delta);
  };

  const update = (dt, elapsed) => {
    const target = active ? 1 : 0;
    popScale += (target - popScale) * Math.min(1, dt * 6.5);
    root.visible = popScale > (active ? .02 : .12);
    root.scale.set(1, Math.max(0.001, popScale), 1);
    lift.update(popScale);
    platform.position.z -= .18;
    if (!root.visible && !active) return;

    if (active && !previewOpen) {
      if (!stepping && !hoverPaused) {
        targetAngle += dt * autoSpinRadiansPerSecond;
        const norm = ((-targetAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        currentIndex = Math.round(norm / stepAngle) % COUNT;
      }
      currentAngle += (targetAngle - currentAngle) * Math.min(1, dt * 6);
      if (Math.abs(targetAngle - currentAngle) < 0.001 && (stepping || hoverPaused)) {
        currentAngle = targetAngle;
        stepping = false;
      }
      spinner.rotation.y = currentAngle;
    }

    horses.forEach(({ horseRig, phase }) => {
      horseRig.position.y = 0.22 + Math.sin(elapsed * 2.1 + phase) * 0.055;
    });
    finial.rotation.y = elapsed * 0.7;
  };

  return {
    root,
    setActive,
    stepFacet,
    getCurrentFacetIndex: () => currentIndex,
    setHoverPaused: (paused) => { hoverPaused = paused; },
    setPreviewOpen: (open) => {
      previewOpen = open;
      if (open) {
        stepping = false;
        targetAngle = currentAngle;
      }
    },
    update,
  };
}

function makeRectShape(w, h) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, -h / 2);
  s.lineTo(w / 2, -h / 2);
  s.lineTo(w / 2, h / 2);
  s.lineTo(-w / 2, h / 2);
  s.closePath();
  return s;
}

function makeTrapezoidShape(topW, botW, h) {
  const s = new THREE.Shape();
  s.moveTo(-botW / 2, -h / 2);
  s.lineTo(botW / 2, -h / 2);
  s.lineTo(topW / 2, h / 2);
  s.lineTo(-topW / 2, h / 2);
  s.closePath();
  return s;
}

function makeFourPointStar(r) {
  const s = new THREE.Shape();
  const ir = r * 0.34;
  s.moveTo(0, r);
  s.lineTo(ir, ir);
  s.lineTo(r, 0);
  s.lineTo(ir, -ir);
  s.lineTo(0, -r);
  s.lineTo(-ir, -ir);
  s.lineTo(-r, 0);
  s.lineTo(-ir, ir);
  s.closePath();
  return s;
}

function tintLavenderPaper(material, hex) {
  const paperColor = new THREE.Color(hex);
  material.onBeforeCompile = shader => {
    shader.uniforms.paperColor = { value: paperColor };
    shader.fragmentShader = "uniform vec3 paperColor;\n" + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `
      #include <map_fragment>
      float lavender = smoothstep(0.01, 0.15, diffuseColor.b - diffuseColor.g)
        * smoothstep(-0.12, 0.0, diffuseColor.r - diffuseColor.g);
      float brightness = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
      vec3 coloredPaper = paperColor * (0.43 + brightness * 1.12);
      diffuseColor.rgb = mix(diffuseColor.rgb, coloredPaper, lavender * 0.92);
    `);
  };
}
