import { collectImageGroup } from "./imageResources.js";
import { wingPaper } from "./giftPalette.js";
import { createGiftStory } from "./giftStory.js";
import * as THREE from "three";
import { paperOval, paperPiece } from "./paperBotanicals.js";
import { placeReference, referenceMaterial } from "./referenceArt.js";
import {
  createBokehTexture,
  createCardTextTexture,
  createCutPaperMesh,
  createMattePaperMaterial,
} from "./textures.js";

/**
 * 角落彩蛋：精美正方体丝带蝴蝶结礼盒
 * 打开后，4 只叠纸 Q 版卡通动物（兔子、小狗、小猪、上宽下窄胖胡萝卜）舒适地躺在礼盒内部，
 * 提示小卡片安放其中，暖黄细铜灯串温柔缠绕在卡片和小动物四周。
 */
export function createGiftBoxEasterEgg(config, card) {
  const root = new THREE.Group();
  root.position.set(4.02, 0.0, 2.25);
  root.rotation.y = -0.36;

  const SIZE = 1.72;
  const HALF = SIZE / 2;

  const boxOuterMat = createMattePaperMaterial("#B69BC8");
  const boxInnerMat = createMattePaperMaterial("#F6D9D0", { side: THREE.DoubleSide });
  const ribbonMat = createMattePaperMaterial(wingPaper,{side:THREE.DoubleSide});

  const lace = createMattePaperMaterial("#FFEADD");
  const gold = createMattePaperMaterial("#E6B769");
  const wallArt = referenceMaterial("box-panel", new THREE.MeshBasicMaterial({ toneMapped: false }));
  const edgeArt = referenceMaterial("box-liner", new THREE.MeshBasicMaterial({ toneMapped: false }));

  function dressWall(wall) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(SIZE - .09, SIZE * .70), wallArt);
    panel.position.z = .027;
    panel.userData = { action: "giftWall" };
    wall.add(panel);
    return panel;
  }

  // 盒底
  const bottom = new THREE.Mesh(
    new THREE.BoxGeometry(SIZE, 0.055, SIZE),
    boxOuterMat
  );
  bottom.position.y = 0.028;
  bottom.castShadow = true;
  bottom.receiveShadow = true;
  bottom.userData = { action: "giftWall" };
  root.add(bottom);

  // 后、左、右盒壁和丝带，枢轴沿盒底折线
  const walls = [];
  const ribbons = [];
  const fixedWalls = [
    { pos: [0, 0.055, -HALF], rotY: Math.PI },
    { pos: [HALF, 0.055, 0], rotY: Math.PI / 2 },
    { pos: [-HALF, 0.055, 0], rotY: -Math.PI / 2 },
  ];

  for (const wDef of fixedWalls) {
    const wg = new THREE.Group();
    wg.position.set(...wDef.pos);
    wg.rotation.order = "YXZ";
    wg.rotation.y = wDef.rotY;

    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(SIZE, SIZE * 0.72, 0.045),
      [boxOuterMat, boxOuterMat, boxOuterMat, boxOuterMat, boxOuterMat, boxInnerMat]
    );
    wall.position.y = SIZE * 0.36;
    wall.castShadow = true;
    wall.receiveShadow = true;
    wall.userData = { action: "giftWall" };
    wg.add(wall);
    wg.userData.art = dressWall(wall);

    // 侧壁竖向丝带与粉金细边
    const rib = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, SIZE * 0.73, 0.056),
      ribbonMat
    );
    rib.position.y = SIZE * 0.36;
    rib.userData = { action: "giftWall" };
    for (const side of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.BoxGeometry(.009, SIZE * .73, .004), gold);
      rim.position.set(side * .104, 0, .029);
      rib.add(rim);
    }
    wg.add(rib);

    root.add(wg);
    walls.push(wg);
    ribbons.push(rib);
  }

  // 前侧盒壁单独挂在盒底前沿的折线
  const frontWallPivot = new THREE.Group();
  frontWallPivot.position.set(0, 0.055, HALF);
  const frontWall = new THREE.Mesh(
    new THREE.BoxGeometry(SIZE, SIZE * 0.72, 0.045),
    [boxOuterMat, boxOuterMat, boxOuterMat, boxOuterMat, boxOuterMat, boxInnerMat]
  );
  frontWall.position.y = SIZE * 0.36;
  frontWall.castShadow = true;
  frontWall.receiveShadow = true;
  frontWall.userData = { action: "giftWall" };
  const frontRib = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, SIZE * 0.73, 0.056),
    ribbonMat
  );
  frontRib.position.y = SIZE * 0.36;
  frontRib.userData = { action: "giftWall" };
  for (const side of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.BoxGeometry(.009, SIZE * .73, .004), gold);
    rim.position.set(side * .104, 0, .029);
    frontRib.add(rim);
  }
  frontWallPivot.add(frontWall, frontRib);
  frontWallPivot.userData.art = dressWall(frontWall);
  root.add(frontWallPivot);
  walls.push(frontWallPivot);
  ribbons.push(frontRib);

  // 精美盒盖（含十字丝带 + 多层立体蝴蝶结 + 飘逸丝带尾）
  const lidGroup = new THREE.Group();
  lidGroup.position.set(0, SIZE * 0.72 + 0.055, 0);

  const lidTop = new THREE.Mesh(
    new THREE.BoxGeometry(SIZE + 0.12, 0.18, SIZE + 0.12),
    lace
  );
  lidTop.castShadow = true;
  lidTop.receiveShadow = true;
  lidTop.userData = { action: "giftLid" };
  lidGroup.add(lidTop);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(SIZE + .14, .026, SIZE + .14), gold);
  trim.position.y = .063;
  lidGroup.add(trim);
  for (let k = 0; k < 4; k++) {
    const border = new THREE.Group();
    border.rotation.y = k * Math.PI / 2;
    lidGroup.add(border);
    const scalloped = new THREE.Shape();
    scalloped.moveTo(-.91, .047);
    scalloped.lineTo(.91, .047);
    scalloped.lineTo(.91, -.057);
    for (let i = 0; i < 6; i++) {
      const x = .91 - i * .3033;
      scalloped.quadraticCurveTo(x - .15, -.228, x - .3033, -.057);
    }
    scalloped.closePath();
    const edge = paperPiece(border, scalloped, lace, 0, 0, .929, .016, gold);
    edge.userData.action = "giftLid";
    for (let i = 0; i < 6; i++) {
      const x = -.75 + .30 * i;
      paperPiece(border, paperOval(.024, .029), gold, x, -.087, .941, .008, gold);
      for (const side of [-1, 1]) {
        paperPiece(border, paperOval(.011, .011), gold, x + side * .074, -.079, .941, .005, gold);
      }
    }
  }

  // 盖顶丝带十字交叉
  const ribA = new THREE.Mesh(
    new THREE.BoxGeometry(SIZE + 0.14, 0.19, 0.22),
    ribbonMat
  );
  const ribB = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.19, SIZE + 0.14),
    ribbonMat
  );
  ribA.userData = { action: "giftWall" };
  ribB.userData = { action: "giftWall" };
  lidGroup.add(ribA, ribB);
  for (const side of [-1, 1]) {
    const horizontal = new THREE.Mesh(new THREE.BoxGeometry(SIZE + .13, .003, .009), gold);
    horizontal.position.set(0, .098, side * .103);
    ribA.add(horizontal);
    const vertical = new THREE.Mesh(new THREE.BoxGeometry(.009, .003, SIZE + .13), gold);
    vertical.position.set(side * .103, .098, 0);
    ribB.add(vertical);
  }

  // 盖顶精致双层蝴蝶结 + 燕尾丝带飘带
  const bowGroup = new THREE.Group();
  bowGroup.position.set(0, 0.11, 0);
  // Each side is a continuous strip, with the opening held above the lid.
  for (const side of [-1,1]) {
    const curve = new THREE.CubicBezierCurve3(
      new THREE.Vector3(side*.03,.075,0),new THREE.Vector3(side*.95,.52,-.26),
      new THREE.Vector3(side*.93,.045,.23),new THREE.Vector3(side*.044,.032,.036));
    const sections=34;
    const vertices=[], indices=[], rims=[[],[]];
    for(let i=0;i<=sections;i++){
      const t=i/sections, point=curve.getPoint(t);
      const width=.047+Math.sin(Math.PI*t)*.18;
      for(let j=0;j<2;j++){
        const edge=point.clone();
        edge.z+=(j===0?-1:1)*width;
        edge.y+=(j===0?-1:1)*.027*Math.sin(t*Math.PI);
        vertices.push(edge.x,edge.y,edge.z);
        rims[j].push(edge);
      }
      if(i<sections){const k=i*2;indices.push(k,k+2,k+1,k+1,k+2,k+3);}
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
    geometry.setIndex(indices);geometry.computeVertexNormals();
    const loop=new THREE.Mesh(geometry,ribbonMat);
    loop.castShadow=true;
    bowGroup.add(loop);
    for(const points of rims)bowGroup.add(new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),36,.006,6,false),gold));
  }
  // 两条燕尾飘带
  for (const side of [-1, 1]) {
    const tailShape = new THREE.Shape();
    tailShape.moveTo(0, 0);
    tailShape.lineTo(side * 0.46, -0.06);
    tailShape.lineTo(side * 0.38, -0.16);
    tailShape.lineTo(side * 0.48, -0.24);
    tailShape.lineTo(0, -0.12);
    tailShape.closePath();
    const tail = createCutPaperMesh(tailShape, 0.014, ribbonMat, ribbonMat);
    tail.rotation.x = -Math.PI / 2 + 0.08;
    tail.position.set(0, -0.01, 0.06);
    tail.userData = { action: "giftWall" };
    bowGroup.add(tail);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 14), ribbonMat);
  knot.scale.set(1, 0.72, 1);
  knot.position.y = 0.063;
  knot.userData = { action: "giftWall" };
  bowGroup.add(knot);
  const medallion = paperPiece(bowGroup, paperOval(.115, .122), gold, .13, .046, .49, .025, gold);
  medallion.rotation.x = -1.28;
  const chainPath = new THREE.CatmullRomCurve3(
    [[.035,.081,.064],[.088,.066,.17],[.132,.049,.29],[.13,.055,.39]].map(p=>new THREE.Vector3(...p)));
  bowGroup.add(new THREE.Mesh(new THREE.TubeGeometry(chainPath,20,.009,6,false),gold));
  paperPiece(medallion, paperOval(.094, .101), lace, 0, 0, .018);
  const star = new THREE.Shape();
  for (let i = 0; i < 16; i++) {
    const angle = i * Math.PI / 8, r = i % 2 ? .022 : .079;
    star[i ? "lineTo" : "moveTo"](Math.cos(angle) * r, Math.sin(angle) * r);
  }
  star.closePath();
  paperPiece(medallion, star, gold, 0, 0, .030, .008, gold);
  const lidLining = new THREE.Group();
  lidLining.rotation.x = -Math.PI / 2;
  lidLining.position.y = .095;
  lidLining.visible = false;
  lidGroup.add(lidLining);
  const linerPanel = new THREE.Mesh(new THREE.PlaneGeometry(1.67, 1.65),
    createMattePaperMaterial("#C59FC0", { side: THREE.DoubleSide }));
  lidLining.add(linerPanel);
  for (const [x, y, scale] of [[-.55,.43,.83],[.49,.35,.74],[-.46,-.29,.56],[.44,-.41,.70],[.04,.13,1.18],[-.18,.54,.40],[.21,-.45,.35]]) {
    const accent = paperPiece(lidLining, star, gold, x, y, .009, .009, gold);
    accent.scale.setScalar(scale);
  }

  lidGroup.add(bowGroup);
  root.add(lidGroup);
  ribbons.push(ribA, ribB, bowGroup);
  ribbons.forEach((mesh) => mesh.traverse((part) => {
    if (part.isMesh) part.userData.action = "giftRibbon";
  }));

  // ---------- 盒内软垫层 + 4 只躺着的纸艺动物 + 提示卡 + 缠绕灯串 ----------
  const insideGroup = new THREE.Group();
  insideGroup.position.set(0, 0.06, 0);
  root.add(insideGroup);

  // 柔软蓬松垫层（位于盒内底部，呈浅奶油色绒垫）
  const cushion = new THREE.Mesh(
    new THREE.BoxGeometry(SIZE - 0.14, 0.046, SIZE - 0.14),
    edgeArt
  );
  cushion.position.y = 0.023;
  cushion.receiveShadow = true;
  insideGroup.add(cushion);
  const filler = new THREE.Group();
  insideGroup.add(filler);
  const straw = new THREE.MeshStandardMaterial({ color: "#DCA96F", side: THREE.DoubleSide, roughness: .95 });
  const sliver = new THREE.PlaneGeometry(.22, .036, 6, 1);
  const sliverVertices = sliver.attributes.position;
  for (let i = 0; i < sliverVertices.count; i++) {
    const x = sliverVertices.getX(i);
    sliverVertices.setZ(i, .028 * Math.cos(x * 23));
  }
  sliver.computeVertexNormals();
  const stuffing = new THREE.InstancedMesh(sliver, straw, 72);
  const scrap = new THREE.Object3D();
  for (let i = 0; i < 72; i++) {
    scrap.position.set(.72 * Math.sin(i * 2.13), .070 + .028 * Math.sin(i * 1.57), .72 * Math.cos(i * 3.29));
    scrap.rotation.set(-1.34 + .18 * Math.cos(i), 0, i * 2.39996);
    scrap.updateMatrix();
    stuffing.setMatrixAt(i, scrap.matrix);
  }
  filler.add(stuffing);

  // 提示小卡片斜躺在盒内后方软垫
  const noteCardTex = createCardTextTexture({
    bgHex: "#FFFDF8",
    borderHex: "#F1B5A6",
    en: config.giftBox.en,
    zh: config.giftBox.zh,
    width: 640,
    height: 440,
    enSize: 31,
    zhSize: 28,
  });
  const noteCard = new THREE.Mesh(
    new THREE.BoxGeometry(0.86, 0.58, 0.025),
    [
      ribbonMat,
      ribbonMat,
      ribbonMat,
      ribbonMat,
      new THREE.MeshStandardMaterial({ map: noteCardTex, roughness: 0.85 }),
      ribbonMat,
    ]
  );
  noteCard.position.set(0.03, 0.26, -0.43);
  noteCard.rotation.x = -1.16;
  noteCard.castShadow = true;
  noteCard.userData = { action: "openGiftNote" };
  insideGroup.add(noteCard);

  const animalImages = collectImageGroup(() => [
    ["dog", .625 * 940 / 853, .625, -.40, .29, -.24, .13],
    ["rabbit", .72 * 643 / 940, .72, .37, .32, -.24, -.07],
    ["pig", .72 * 816 / 889, .72, -.37, .31, .40, .12],
    ["carrot", .70 * 566 / 940, .70, .43, .28, .41, -.16],
  ].map(([asset, width, height, x, y, z, roll]) => {
    const figure = placeReference(insideGroup, asset, width, height, x, y, z, { thickness: .020 });
    figure.rotation.set(-1.05, 0, roll, "YXZ");
    return figure;
  }));
  const display = animalImages.value;

  // 暖黄灯串：贴合盒内四周，温柔缠绕在小卡片和小动物旁边（非高架平台）
  const lights = new THREE.Group();
  insideGroup.add(lights);
  const bulbTex = createBokehTexture();
  const bulbSprites = [];
  const coilPoints = [
    new THREE.Vector3(-0.68, 0.22, 0.64),
    new THREE.Vector3(-0.37, 0.39, 0.19),
    new THREE.Vector3(-0.64, 0.36, -0.43),
    new THREE.Vector3(-0.18, 0.53, -0.4),
    new THREE.Vector3(0.46, 0.38, -0.48),
    new THREE.Vector3(0.24, 0.37, 0.05),
    new THREE.Vector3(0.67, 0.24, 0.53),
    new THREE.Vector3(0.02, 0.29, 0.42),
    new THREE.Vector3(-0.68, 0.22, 0.64),
  ];
  const wireCurve = new THREE.CatmullRomCurve3(coilPoints);
  const wireMesh = new THREE.Mesh(
    new THREE.TubeGeometry(wireCurve, 56, 0.0031, 6, false),
    new THREE.MeshStandardMaterial({ color: 0xd5b17e, metalness: 0.45, roughness: 0.35 })
  );
  lights.add(wireMesh);

  const BULBS = 14;
  for (let i = 0; i < BULBS; i++) {
    const pt = wireCurve.getPoint(i / BULBS);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xffe89e })
    );
    bulb.position.copy(pt);
    lights.add(bulb);

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: bulbTex,
        color: 0xffdc88,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.scale.setScalar(0.24);
    halo.position.copy(pt);
    lights.add(halo);
    bulbSprites.push(halo);
  }

  const fairyLight = new THREE.PointLight(0xffdca0, 0, 3.8);
  fairyLight.position.set(0, 0.72, 0.1);
  insideGroup.add(fairyLight);

  const storyImages = collectImageGroup(() => createGiftStory({
    root, card, lid: lidGroup, lidLining, bottom, liner: cushion, filler, walls, display, note: noteCard, lights,
    ribbon: ribbons.map((mesh) => ({ mesh, scale: mesh.scale.clone(), bow: mesh === bowGroup })),
  }));
  const story = storyImages.value;
  const prepareContents = priority => {
    storyImages.prepare(priority >= 8 ? priority : 7);
    animalImages.prepare(priority >= 8 ? 4 : priority);
  };
  let openAnim = 0;
  const update = (dt, elapsed, hovered) => {
    story.update(dt, hovered);
    openAnim += ((story.phase >= 2 ? 1 : 0) - openAnim) * Math.min(1, dt * 6);
    fairyLight.intensity = lights.visible ? openAnim * (.73 + Math.sin(elapsed * 2.9) * .15) : 0;
    bulbSprites.forEach((s, i) => {
      s.material.opacity = openAnim * (.48 + Math.sin(elapsed * 3.4 + i * .7) * .22);
    });
  };
  return {
    root,
    world: story.world,
    butterfly: story.butterfly,
    prepareContents,
    prepareButterfly: priority => storyImages.prepare(priority),
    interact(action) {
      if (action === "giftRibbon" || action === "giftLid") prepareContents(10);
      return story.interact(action);
    },
    getHeartPosition: story.getHeartPosition,
    update,
  };
}

