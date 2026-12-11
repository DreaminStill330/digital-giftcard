import { installPerformanceDiagnostics, mobileRendering } from "./renderPerformance.js";
import { collectImageGroup, getTexturePerformance, imageReadiness, installTextureDiagnostics, reportImageError, retireUnusedImageTextures, setManagedImage } from "./imageResources.js";
import { createPhotoDiagnostics } from "./photoDiagnostics.js";
import * as THREE from "three";
import { CARD_CONFIG } from "../config.js";
import { createStudioScene } from "./sceneBuilder.js";
import { createCardCore } from "./cardCore.js";
import { createGiftBoxEasterEgg } from "./giftBox.js";
import { createLayer1Cake } from "./layer1Cake.js";
import { createLayer2Harbor } from "./layer2Harbor.js";
import { createLayer3Carousel } from "./layer3Carousel.js";
import { createVoucherPrinter } from "./voucherPrinter.js";
import { createBoatLetterController } from "./boatLetter.js";

function bootstrap() {
  const photoDebug = createPhotoDiagnostics(CARD_CONFIG);
  const stageEl = document.getElementById("canvas-stage");
  const { scene, camera, renderer, controls, updateAtmosphere, resolution, keyLight } =
    createStudioScene(stageEl);
  const textureDiagnostics = installTextureDiagnostics(renderer);
  const perf = installPerformanceDiagnostics(renderer, keyLight, getTexturePerformance);
  const coverImages = collectImageGroup(createCardCore);
  coverImages.prepare(10);
  const card = coverImages.value;
  scene.add(card.root);

  const cakeImages = collectImageGroup(createLayer1Cake);
  const harborImages = collectImageGroup(() => {
    for (const element of document.querySelectorAll("img[data-image-resource]")) {
      setManagedImage(element.dataset.imageResource, element);
    }
    return createLayer2Harbor();
  });
  const layer1 = cakeImages.value;
  const layer2 = harborImages.value;
  card.stageAnchor.add(layer1.root, layer2.root);

  let carouselImages;
  let layer3;
  function ensureCarousel() {
    if (carouselImages) return carouselImages;
    carouselImages = collectImageGroup(() => createLayer3Carousel(CARD_CONFIG, photoDebug));
    layer3 = carouselImages.value;
    layer3.root.visible = false;
    card.stageAnchor.add(layer3.root);
    photoPickMeshes.push(...collectPickMeshes(layer3.root));
    mainPickMeshes.push(...photoPickMeshes);
    return carouselImages;
  }

  const pageImages = [coverImages, cakeImages, harborImages, {
    prepare: (...args) => ensureCarousel().prepare(...args),
    downgrade: priority => carouselImages?.downgrade(priority),
  }];

  const giftImages = collectImageGroup(() => createGiftBoxEasterEgg(CARD_CONFIG, card));
  const giftBox = giftImages.value;
  scene.add(giftBox.root, giftBox.world);

  const boatLetter = createBoatLetterController(CARD_CONFIG, perf?.letterFrame);

  const whisperEl = document.getElementById("gesture-whisper");
  const homeBtn = document.getElementById("home-btn");
  const previousPage = document.getElementById("previous-page");
  const nextPage = document.getElementById("next-page");
  const carouselCtrl = document.getElementById("carousel-controls");

  const giftModal = document.getElementById("giftcard-modal");
  document.getElementById("gift-card-en").textContent = CARD_CONFIG.giftBox.en;
  document.getElementById("gift-card-zh").textContent = CARD_CONFIG.giftBox.zh;

  const voucherModal = document.getElementById("voucher-modal");
  const printerImages = collectImageGroup(() => createVoucherPrinter(scene, giftBox.root));
  const printer = printerImages.value;

  function showVoucher() {
    if (printer.state === "cardResting") voucherModal.classList.remove("hidden");
  }
  document.getElementById("close-voucher").addEventListener("click", () => voucherModal.classList.add("hidden"));

  const letterModal = document.getElementById("letter-modal");
  const photoModal = document.getElementById("photo-modal");
  const photoFramePreview = document.getElementById("photo-frame-preview");
  const photoModalCaption = document.getElementById("photo-modal-caption");

  let letterTimer;
  let cancelPhotoPreview;
  let photoMouse = null;
  let hoveredFacet = null;
  let hoverStarted = 0;
  let lastPhotoHoverCheck = -Infinity;
  let suppressPhotoHover = false;
  let photoClosePoint = null;
  let currentLayer = 0; // 0: 封面闭合, 1: 蛋糕层, 2: 港湾信笺层, 3: 旋转木马层
  let giftFocused = false;
  let isPanMode = false;

  let camAnim = null;
  function focusCamera(pos, target, fitCard = false) {
    const endTarget = new THREE.Vector3(...target);
    const endPos = new THREE.Vector3(...pos);
    if (camera.aspect < 0.85) {
      const fit = fitCard ? 0.85 / camera.aspect : Math.max(1, 0.68 / camera.aspect);
      endPos.sub(endTarget).multiplyScalar(fit).add(endTarget);
    }
    camAnim = {
      startPos: camera.position.clone(),
      startTarget: controls.target.clone(),
      endPos,
      endTarget,
      progress: 0,
    };
  }

  const cardScenes = ["cover", "cake", "harbor", "carousel"];
  const coverBase = "assets/reference/cover.webp";
  const coverTitle = "assets/reference/cover-lettering-base.webp";
  const wings = ["wing-left", "wing-right", "butterfly-body"].map(name => `assets/reference/${name}.webp`);
  const critical = [
    [coverBase, coverTitle],
    ["birthday-arch", "cake"].map(name => `assets/ornate/${name}.png`),
    ["harbor-frame-v2", "harbor-waves", "harbor-lighthouse", "letter-v2", "harbor-envelope", "sail-v2"]
      .map(name => `assets/ornate/${name}.png`),
    ["carousel-back", "carousel-facet", "carousel-frame", "horse"].map(name => `assets/ornate/${name}.png`),
  ];
  const isCritical = (index, path) => critical[index].includes(path.replace(/^\.\//, ""));
  const loading = document.querySelector("#paper-loading");
  const loadingText = loading.querySelector("[role=status]");
  const retry = loading.querySelector("button");
  const pageLabels = ["正在展开贺卡封面", "正在准备生日蛋糕", "正在准备海洋信件", "正在准备旋转木马"];
  let advancedFrom = -1;
  let pendingRibbon = false;
  let lastLoadingCheck = -Infinity;
  let keptTextures = critical[0];

  function preparePage(index) {
    pageImages[index].prepare(10, path => isCritical(index, path));
    pageImages[index].prepare(4, path => !isCritical(index, path));
  }

  function showLoading(label, failed = []) {
    loading.hidden = !label;
    const text = failed.length ? `图片未能就绪 · ${failed.join("、")}` : label;
    if (loadingText.textContent !== text) loadingText.textContent = text;
    retry.hidden = !failed.length;
  }

  function checkLoading(now) {
    if (now && now - lastLoadingCheck < 100) return;
    if (now) lastLoadingCheck = now;
    if (pendingRibbon) {
      const state = imageReadiness(wings, false);
      if (!state.ready) {
        showLoading("正在准备蝴蝶翅膀", state.failed);
        return;
      }
      pendingRibbon = false;
      runGiftAction("giftRibbon");
    }
    const coverStates = currentLayer === 0 ? [imageReadiness([coverBase]), imageReadiness([coverTitle])] : null;
    const primary = coverStates ? coverStates.some(state => state.ready) :
      imageReadiness(currentLayer === 1 ? critical[1] : [critical[currentLayer][0]]).ready;
    const artwork = coverStates ? null : imageReadiness(critical[currentLayer], false);
    const ready = primary && (artwork?.ready ?? true);
    const failures = giftFocused ? [] : (artwork?.failed ?? coverStates.flatMap(state => state.failed));
    showLoading((!ready && !giftFocused) || failures.length ? pageLabels[currentLayer] : "", failures);
    if (!primary || advancedFrom === currentLayer || giftFocused) return;
    advancedFrom = currentLayer;
    const next = currentLayer + 1;
    if (pageImages[next]) {
      pageImages[next].prepare(7, path => isCritical(next, path));
      if (next === 3) pageImages[next].prepare(1, path => /photos\//.test(path));
    }
    if (currentLayer === 0) giftBox.prepareButterfly(1);
  }

  retry.addEventListener("click", () => {
    if (pendingRibbon) giftBox.prepareButterfly(10);
    else preparePage(currentLayer);
    showLoading(pendingRibbon ? "正在准备蝴蝶翅膀" : pageLabels[currentLayer]);
  });

  function setLayer(layerIdx) {
    if (layerIdx !== 2) closeLetterView();
    const previous = currentLayer;
    currentLayer = Math.max(0, Math.min(3, layerIdx));
    pendingRibbon = false;
    if (previous !== currentLayer) advancedFrom = -1;
    keptTextures = critical.slice(Math.max(0, currentLayer - 1), currentLayer + 2).flat();
    pageImages.forEach((group, index) => {
      if (index !== currentLayer) group.downgrade(0);
    });
    perf?.sceneRequested(cardScenes[currentLayer]);
    preparePage(currentLayer);
    checkLoading(0);
    const isOpen = currentLayer > 0;
    previousPage.disabled = !isOpen;
    nextPage.disabled = currentLayer === 3;
    card.setOpen(isOpen);

    if (isOpen) {
      card.setLayerTheme(currentLayer);
      whisperEl.classList.add("is-faded");
    } else {
      whisperEl.classList.toggle("is-faded", giftFocused);
    }

    layer1.setActive(currentLayer === 1);
    layer2.setActive(currentLayer === 2);
    layer3?.setActive(currentLayer === 3);
    if (currentLayer !== 3) {
      closePhotoModal();
      suppressPhotoHover = false;
    }

    homeBtn.classList.toggle("hidden", currentLayer === 0 && !giftFocused);
    carouselCtrl.classList.toggle("hidden", currentLayer !== 3);

    if (currentLayer === 0) {
      focusCamera([0.0, 6.63, 11.45], [0, 0.25, 0], true);
    } else if (currentLayer === 1) {
      focusCamera([0.1, 4.55, 10.2], [0, 1.51, -0.25], true);
    } else if (currentLayer === 2) {
      focusCamera([0.1, 4.32, 10.1], [0, 1.47, -0.35], true);
    } else if (currentLayer === 3) {
      focusCamera([0.1, 4.35, 9.75], [0, 1.55, -0.15], true);
    }
  }

  function turnForward() {
    if (currentLayer < 3) {
      giftFocused = false;
      setLayer(currentLayer + 1);
    }
  }

  function turnBack() {
    if (currentLayer > 0) {
      giftFocused = false;
      setLayer(currentLayer - 1);
    }
  }

  previousPage.addEventListener("click", turnBack);
  nextPage.addEventListener("click", turnForward);

  function openLetterView() {
    if (currentLayer !== 2) setLayer(2);
    layer2.setLetterFlyOut(true);
    perf?.sceneRequested("letter");
    clearTimeout(letterTimer);
    letterTimer = setTimeout(() => {
      letterModal.classList.remove("hidden");
      boatLetter.open();
    }, 240);
  }

  function closeLetterView() {
    clearTimeout(letterTimer);
    letterModal.classList.add("hidden");
    boatLetter.close();
    layer2.setLetterFlyOut(false);
  }

  function openPhotoModal(facetIdx, photoClick) {
    const facet = CARD_CONFIG.layer3.facets[facetIdx];
    if (!facet) return;
    cancelPhotoPreview?.();
    cancelPhotoPreview = undefined;
    photoFramePreview.innerHTML = "";
    photoFramePreview.style.borderColor = facet.color;

    if (facet.photoUrl) {
      const img = document.createElement("img");
      if (photoClick) photoDebug.preview(photoClick, "img", img);
      img.alt = facet.caption || "";
      photoFramePreview.appendChild(img);
      cancelPhotoPreview = setManagedImage(facet.photoUrl, img, error => {
        reportImageError(facet.photoUrl, "preview", error);
        if (img.isConnected) img.dispatchEvent(new Event("error"));
      });
    } else {
      const slit = document.createElement("div");
      slit.className = "photo-empty-slit";
      if (photoClick) photoDebug.preview(photoClick, "photo-empty-slit");
      photoFramePreview.appendChild(slit);
    }

    if (facet.caption) {
      photoModalCaption.textContent = facet.caption;
      photoModalCaption.classList.remove("hidden");
    } else {
      photoModalCaption.classList.add("hidden");
    }
    photoModal.classList.remove("hidden");
    layer3?.setPreviewOpen(true);
    resetPhotoHover();
  }

  function resetPhotoHover() {
    hoveredFacet = null;
    lastPhotoHoverCheck = -Infinity;
    layer3?.setHoverPaused(false);
  }

  function closePhotoModal() {
    if (photoModal.classList.contains("hidden")) return;
    cancelPhotoPreview?.();
    cancelPhotoPreview = undefined;
    photoModal.classList.add("hidden");
    layer3?.setPreviewOpen(false);
    suppressPhotoHover = photoFacetAtPointer() !== null;
    photoClosePoint = photoMouse;
    resetPhotoHover();
  }

  document.getElementById("gift-view-btn").addEventListener("click", () => {
    perf?.sceneRequested("gift");
    giftImages.prepare(10);
    giftBox.prepareContents(1);
    giftFocused = true;
    whisperEl.classList.add("is-faded");
    homeBtn.classList.remove("hidden");
    focusCamera([4.87, 4.25, 6.7], [3.97, 0.44, 2.25]);
  });

  homeBtn.addEventListener("click", () => {
    giftFocused = false;
    setLayer(0);
  });

  document.getElementById("carousel-prev").addEventListener("click", () => {
    layer3?.stepFacet(-1);
  });
  document.getElementById("carousel-next").addEventListener("click", () => {
    layer3?.stepFacet(1);
  });

  const dragModeBtn = document.getElementById("toggle-drag-mode");
  const dragModeIcon = document.getElementById("drag-mode-icon");
  const dragModeText = document.getElementById("drag-mode-text");

  dragModeBtn.addEventListener("click", () => {
    isPanMode = !isPanMode;
    controls.mouseButtons.LEFT = isPanMode
      ? THREE.MOUSE.PAN
      : THREE.MOUSE.ROTATE;
    controls.touches.ONE = isPanMode ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
    controls.mouseButtons.RIGHT = isPanMode
      ? THREE.MOUSE.ROTATE
      : THREE.MOUSE.PAN;
    stageEl.classList.toggle("is-pan-mode", isPanMode);
    dragModeIcon.textContent = isPanMode ? "✥" : "↻";
    dragModeText.textContent = isPanMode ? "挪动" : "旋转";
  });

  document.getElementById("reset-view-btn").addEventListener("click", () => {
    printer.reset();
    voucherModal.classList.add("hidden");
    setLayer(currentLayer);
  });

  document
    .getElementById("close-giftcard-modal")
    .addEventListener("click", () => giftModal.classList.add("hidden"));
  giftModal.addEventListener("click", (e) => {
    if (e.target === giftModal) giftModal.classList.add("hidden");
  });

  document
    .getElementById("close-letter-modal")
    .addEventListener("click", closeLetterView);
  letterModal.addEventListener("click", (e) => {
    if (e.target === letterModal) closeLetterView();
  });

  document
    .getElementById("close-photo-modal")
    .addEventListener("click", closePhotoModal);
  photoModal.addEventListener("click", (e) => {
    if (e.target === photoModal) closePhotoModal();
  });

  // 键盘上下方向键快捷翻页
  window.addEventListener("keydown", (e) => {
    if (document.querySelector(".modal-overlay:not(.hidden)")) return;
    if (e.key === "ArrowUp") turnForward();
    if (e.key === "ArrowDown") turnBack();
  });

  // ---------- 3D 点击 + 向上滑动翻页手势引擎 ----------
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const pickCandidates = [];
  const pickHits = [];

  function collectPickMeshes(root) {
    const meshes = [];
    root.traverse(object => {
      if (object.isMesh && object.userData.action) meshes.push(object);
    });
    return meshes;
  }
  const mainPickMeshes = collectPickMeshes(scene);
  const photoPickMeshes = [];
  const butterflyPickMeshes = collectPickMeshes(giftBox.butterfly);
  let pointerState = null;

  function isVisible(object) {
    for (let node = object; node; node = node.parent) {
      if (!node.visible) return false;
    }
    return true;
  }

  function getHit(clientX, clientY, targets = mainPickMeshes) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(pointerNdc, camera);
    pickCandidates.length = 0;
    pickHits.length = 0;
    for (const object of targets) {
      if (object.userData.action && isVisible(object)) pickCandidates.push(object);
    }
    raycaster.intersectObjects(pickCandidates, false, pickHits);
    return pickHits[0] ?? null;
  }

  const canvas = renderer.domElement;
  window.addEventListener("pointermove", (event) => {
    photoMouse = event.pointerType === "mouse" ? [event.clientX, event.clientY] : null;
  });
  document.documentElement.addEventListener("pointerleave", () => { photoMouse = null; });
  document.addEventListener("visibilitychange", () => {
    photoMouse = null;
    resetPhotoHover();
  });

  function photoFacetAtPointer() {
    const hit = photoMouse && !pointerState && document.elementFromPoint(...photoMouse) === canvas
      ? getHit(...photoMouse, photoPickMeshes) : null;
    return hit?.object.userData.action === "selectFacet" ? hit.object.userData.facetIndex : null;
  }

  function updatePhotoHover(now) {
    if (currentLayer !== 3 || !photoModal.classList.contains("hidden") || document.hidden) return;
    if (now - lastPhotoHoverCheck < 40) return;
    lastPhotoHoverCheck = now;
    const facet = photoFacetAtPointer();
    if (facet === null && !pointerState && photoMouse !== photoClosePoint) {
      suppressPhotoHover = false;
    }
    if (facet !== hoveredFacet) {
      hoveredFacet = facet;
      hoverStarted = now;
    }
    layer3?.setHoverPaused(!suppressPhotoHover && facet !== null && now - hoverStarted >= 800);
  }
  function pageDirection(hit) {
    if (!hit) return 0;
    const surface = hit.object;
    const { action, upperEdge } = surface.userData;
    if (action === "turnBack") return -1;
    if (action === "turnForward") return 1;
    if (action !== "swipeSurface" || isPanMode) return 0;
    if (upperEdge !== undefined && currentLayer > 0 &&
      surface.worldToLocal(hit.point.clone()).z >= upperEdge) return -1;
    const edge = card.root.worldToLocal(hit.point.clone());
    if (currentLayer === 0) return 1;
    if (edge.x < -1.85) return -1;
    if (edge.x > 1.85 || edge.z > 1.2) return 1;
    return 0;
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    camAnim = null;
    const hit = getHit(e.clientX, e.clientY);
    const direction = pageDirection(hit);
    const canSwipePage = direction !== 0;
    pointerState = { x: e.clientX, y: e.clientY, hit, direction, canSwipePage, id: e.pointerId };
    if (canSwipePage) {
      controls.enabled = false;
      canvas.setPointerCapture(e.pointerId);
    }
  }, true);

  function clearPointer() {
    card.setPagePull(0);
    controls.enabled = true;
    pointerState = null;
  }
  canvas.addEventListener("pointercancel", clearPointer);
  canvas.addEventListener("lostpointercapture", clearPointer);

  canvas.addEventListener("pointerup", (e) => {
    if (pointerState?.id !== e.pointerId) return;
    controls.enabled = true;
    const dx = e.clientX - pointerState.x;
    const dy = e.clientY - pointerState.y;
    if (pointerState.canSwipePage && Math.abs(dy) > 24 && Math.abs(dy) > Math.abs(dx) * 1.25) {
      if (dy < 0) turnForward();
      else turnBack();
      clearPointer();
      return;
    }
    const dist = Math.hypot(dx, dy);

    if (dist < 7 && pointerState.hit) {
      const data = pointerState.hit.object.userData;
      if (data.action === "turnForward") {
        turnForward();
      } else if (data.action === "turnBack") {
        turnBack();
      } else if (data.action === "swipeSurface") {
        if (currentLayer === 0) {
          setLayer(1);
        } else if (pointerState.direction < 0) {
          turnBack();
        } else if (pointerState.direction > 0) {
          turnForward();
        }
      } else if (data.action === "giftHeart") {
        printerImages.prepare(10);
        if (printer.start(pointerState.hit.point, camera)) {
          focusCamera([4.28, 3.92, 6.85], [3.88, .20, 2.96]);
        }
      } else if (data.action === "openPrintedVoucher") {
        showVoucher();
      } else if (["giftRibbon", "giftLid", "giftWall", "chaseButterfly"].includes(data.action)) {
        const action = data.action;
        if (action === "giftRibbon" && !imageReadiness(wings, false).ready) {
          pendingRibbon = true;
          giftBox.prepareButterfly(10);
          checkLoading(0);
        } else runGiftAction(action);
      } else if (data.action === "openGiftNote") {
        giftModal.classList.remove("hidden");
      } else if (data.action === "openLetter") {
        openLetterView();
      } else if (data.action === "selectFacet") {
        const photoClick = photoDebug?.click(pointerState.hit.object);
        openPhotoModal(data.facetIndex, photoClick);
      }
    }
    clearPointer();
  });

  let butterflyHovered = false;
  let hoverPoint = null;
  let lastHoverCheck = 0;
  let checkPageHover = false;
  canvas.addEventListener("pointermove", (event) => {
    const gesture = pointerState;
    if (gesture?.canSwipePage && currentLayer > 0) {
      const dx = event.clientX - gesture.x;
      const dy = event.clientY - gesture.y;
      if (Math.abs(dy) > Math.abs(dx)) {
        card.setPagePull(THREE.MathUtils.clamp(dy / 360, -.13, .24));
      }
    }
    checkPageHover = true;
    hoverPoint = [event.clientX, event.clientY];
  });
  canvas.addEventListener("pointerleave", () => {
    stageEl.classList.remove("page-edge");
    hoverPoint = null;
    butterflyHovered = false;
    canvas.classList.remove("butterfly-hover");
  });

  function runGiftAction(action) {
    // The original flight checks the entire card bounds, including folded pages.
    if (action === "giftRibbon") ensureCarousel();
    giftImages.prepare(10);
    if (action === "giftWall") printerImages.prepare(1);
    const view = giftBox.interact(action, clock.elapsedTime);
    if (view) {
      giftFocused = true;
      whisperEl.classList.add("is-faded");
      homeBtn.classList.remove("hidden");
      if (view === "focus") focusCamera([4.97, 3.45, 5.78], [4.02, 0.65, 2.25]);
      if (view === "overhead") focusCamera([4.47, 6.0, 3.35], [4.02, 0.45, 2.25]);
      if (view === "unfold") focusCamera([4.87, 4.25, 6.7], [3.97, 0.28, 2.25]);
    }
  }

  setLayer(0);
  giftImages.prepare(2);

  const clock = new THREE.Clock();
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    const elapsed = clock.elapsedTime;
    clock.getDelta();
    clock.elapsedTime = elapsed;
    resolution.reset();
  });

  function animate() {
    requestAnimationFrame(animate);
    if (document.hidden || textureDiagnostics.lost) return;
    const frameStart = mobileRendering || perf ? performance.now() : 0;
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;

    resolution.frame(frameStart);
    if (perf) {
      const stage = !letterModal.classList.contains("hidden") ? "letter" :
        giftBox.butterfly.visible ? "butterfly" :
        giftFocused ? "gift" : cardScenes[currentLayer];
      perf.begin(stage, frameStart);
    }

    if (camAnim) {
      camAnim.progress = Math.min(1, camAnim.progress + dt * 2.4);
      const ease = 1 - Math.pow(1 - camAnim.progress, 3);
      camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, ease);
      controls.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, ease);
      if (camAnim.progress >= 1) camAnim = null;
    }

    controls.update();
    updateAtmosphere(elapsed);
    card.update(dt);
    layer1.update(dt, elapsed);
    layer2.update(dt, elapsed);
    updatePhotoHover(performance.now());
    layer3?.update(dt, elapsed);
    if (hoverPoint && giftBox.butterfly.visible && elapsed - lastHoverCheck > .06) {
      lastHoverCheck = elapsed;
      butterflyHovered = Boolean(getHit(...hoverPoint, butterflyPickMeshes));
      canvas.classList.toggle("butterfly-hover", butterflyHovered);
    }
    giftBox.update(dt, elapsed, butterflyHovered);

    if (checkPageHover && hoverPoint && !pointerState) {
      stageEl.classList.toggle("page-edge", pageDirection(getHit(...hoverPoint)) !== 0);
      checkPageHover = false;
    }

    printer.update(dt);
    retireUnusedImageTextures(scene, frameStart, keptTextures);
    const beforeRender = perf ? performance.now() : 0;
    renderer.render(scene, camera);
    perf?.end(beforeRender);
    checkLoading(performance.now());
    textureDiagnostics.afterRender();
  }

  animate();
}

bootstrap();
