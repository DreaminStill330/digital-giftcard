import { mobileRendering } from "./renderPerformance.js";
import { wingPaper } from "./giftPalette.js";
import * as THREE from "three";
import { createMattePaperMaterial } from "./textures.js";
import { makePaperBloom, paperOval, paperPiece } from "./paperBotanicals.js";
import { markReference, placeReference } from "./referenceArt.js";

const clamp = (n) => THREE.MathUtils.clamp(n, 0, 1);
const smooth = (n) => THREE.MathUtils.smoothstep(n, 0, 1);

export function createGiftStory({ root, card, lid, lidLining, bottom, liner, filler, ribbon, walls, display, note, lights }) {
  const world = new THREE.Group();
  const butterfly = new THREE.Group();
  butterfly.visible = false;
  butterfly.scale.setScalar(0.67);
  world.add(butterfly);
  const rose = createMattePaperMaterial(wingPaper);
  const pale = createMattePaperMaterial("#F5A6C3");
  const cream = createMattePaperMaterial("#FFF0DA");
  const roofPaper = createMattePaperMaterial("#BF617F");
  const stripe = createMattePaperMaterial("#E2B288");

  const pickButterfly = { action: "chaseButterfly" };
  const wings = ["wing-left", "wing-right"].map(asset => {
    const joint = new THREE.Group();
    butterfly.add(joint);
    markReference(placeReference(joint, asset, 1.26, 1.26 * 859 / 940,
      .016, -.039, .005, { thickness: .006 }), pickButterfly);
    return joint;
  });
  markReference(placeReference(butterfly, "butterfly-body", 1.26, 1.26 * 859 / 940,
    .016, -.039, .026, { thickness: .010 }), pickButterfly);

  if (mobileRendering) butterfly.traverse(part => {
    if (part.isMesh) part.castShadow = false;
  });

  const stripSegments = 24;
  const strips = [-1, 1].map((side) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array((stripSegments + 1) * 6), 3));
    const indices = [];
    for (let i = 0; i < stripSegments * 2; i += 2) indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    geometry.setIndex(indices);
    const mesh = new THREE.Mesh(geometry, createMattePaperMaterial(wingPaper, { side: THREE.DoubleSide }));
    mesh.frustumCulled = false;
    mesh.visible = false;
    world.add(mesh);
    return { mesh, side };
  });
  const gather = root.localToWorld(new THREE.Vector3(0.42, .59, 1.54));
  const knot = root.localToWorld(new THREE.Vector3(0, 1.49, 0));
  const edge = root.localToWorld(new THREE.Vector3(.10, 1.45, .97));

  function untieRibbon(t) {
    const loosening = smooth(t / .62);
    const detach = smooth((t - .46) / .52);
    for (const item of ribbon) {
      item.mesh.scale.copy(item.scale);
      if (item.bow) {
        item.mesh.scale.x *= 1 + loosening * .58;
        item.mesh.scale.y *= 1 - loosening * .72;
      } else {
        item.mesh.scale.x *= 1 - detach * .64;
      }
      item.mesh.visible = t < (item.bow ? .64 : .91);
    }
    const drop = smooth((t - .45) / 1.07);
    const join = smooth((t - 1.42) / .84);
    const center = knot.clone().lerp(edge, smooth((t - .30) / .49)).lerp(gather, drop);
    for (const { mesh, side } of strips) {
      mesh.visible = t >= .36 && t < 2.33;
      if (!mesh.visible) continue;
      const attr = mesh.geometry.attributes.position;
      for (let i = 0; i <= stripSegments; i++) {
        const f = i / stripSegments;
        const wave = Math.sin(f * 5.8 - t * 4.6);
        const spread = (1 - join) * (.43 + .16 * drop);
        const px = center.x + side * (f * spread + .055 * (1 - join) * wave);
        const py = center.y + (1 - join) * (.08 * wave - f * .28 * drop);
        const pz = center.z + (1 - join) * f * .39 * drop;
        const width = .08 * (1 - join * .78) * (1 - .34 * Math.abs(2 * f - 1));
        attr.setXYZ(i * 2, px, py - width * .3, pz + width * .5);
        attr.setXYZ(i * 2 + 1, px, py + width * .3, pz - width * .5);
      }
      attr.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
    }
  }

  const WIDTH = .97, DEPTH = .73, WALL_HEIGHT = .53;
  const HOUSE_Z = -.26;
  const baseHeight = .10;
  const wallHomes = walls.map((wall) => wall.position.clone());
  const wallShells = walls.map((wall, i) => {
    const width = i === 1 || i === 2 ? DEPTH : WIDTH;
    const panels = new THREE.Group();
    // Sized in the deployed wall's coordinates. The panel travels with its box hinge.
    for (let j = i === 3 ? 2 : 0; j < 6; j++) {
      const w = width;
      const shape = new THREE.Shape();
      shape.moveTo(-w / 2, 0);
      shape.lineTo(w / 2, 0);
      shape.lineTo(w / 2, .038);
      shape.lineTo(-w / 2, .038);
      shape.closePath();
      paperPiece(panels, shape, j % 2 ? cream : stripe, 0, .077 * j + .031, .035);
    }
    panels.visible = false;
    root.add(panels);
    return panels;
  });
  const houseFoundation = new THREE.Mesh(
    new THREE.BoxGeometry(WIDTH + .05, .073, DEPTH + .048), cream);
  houseFoundation.position.set(0, .040, HOUSE_Z);
  houseFoundation.visible = false;
  houseFoundation.castShadow = true;
  root.add(houseFoundation);
  const roof = new THREE.Group();
  roof.position.set(0, baseHeight + WALL_HEIGHT, HOUSE_Z);
  roof.visible = false;
  root.add(roof);
  const gable = new THREE.Shape();
  gable.moveTo(-WIDTH / 2, 0);
  gable.lineTo(0, .28);
  gable.lineTo(WIDTH / 2, 0);
  gable.closePath();
  for (const side of [-1, 1]) paperPiece(roof, gable, cream, 0, 0, side * DEPTH / 2, .02);
  const roofHinges = [-1, 1].map(side => {
    const hinge = new THREE.Group();
    hinge.position.set(side * WIDTH / 2, 0, 0);
    roof.add(hinge);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(.61, .025, .88), roofPaper);
    panel.position.x = -side * .25;
    panel.castShadow = true;
    panel.receiveShadow = true;
    hinge.add(panel);
    return { hinge, side };
  });
  const door = new THREE.Shape();
  door.moveTo(-.147, 0);
  door.lineTo(.147, 0);
  door.lineTo(.147, .16);
  door.bezierCurveTo(.147, .32, -.147, .32, -.147, .16);
  door.closePath();
  const doorMesh = paperPiece(root, door, rose, 0, baseHeight + .13, HOUSE_Z + .415);
  paperPiece(doorMesh, paperOval(.017, .017), cream, .08, .10, .013, .008);
  doorMesh.visible = false;
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(.13, .23, .14), stripe);
  chimney.position.set(.24, .19, -.13);
  roof.add(chimney);

  const heartShape = new THREE.Shape();
  heartShape.moveTo(0, -.075);
  heartShape.bezierCurveTo(-.21, .08, -.095, .17, 0, .08);
  heartShape.bezierCurveTo(.095, .17, .21, .08, 0, -.075);
  const heart = paperPiece(note, heartShape, pale, 0, -.17, .023);
  heart.visible = false;
  heart.userData.action = "giftHeart";
  const noteMaterial = createMattePaperMaterial("#F4DEC0");
  const noteStart = note.position.clone();
  const lidHome = lid.position.clone();
  const parkedLid = new THREE.Vector3(.04, .87, -1.36);
  const displayHome = display.map(p => p.position.clone());
  const displayPositions = [[-.78,.28,.46],[.83,.30,.09],[-1.01,.28,-.13],[.87,.24,.83]]
    .map(position => new THREE.Vector3(...position));
  const houseWallPositions = [
    [0, baseHeight, HOUSE_Z - DEPTH / 2], [ WIDTH / 2, baseHeight, HOUSE_Z],
    [-WIDTH / 2, baseHeight, HOUSE_Z], [0, baseHeight, HOUSE_Z + DEPTH / 2],
  ].map(position => new THREE.Vector3(...position));
  const houseLidPosition = new THREE.Vector3(0, .79, HOUSE_Z);

  let phase = 0;
  let phaseTime = 0;
  let ribbonTime = -1;
  let flightTime = -1;
  let flutter = 0;
  let visits = 0;
  let onCard = false;
  let landed = false;
  const start = new THREE.Vector3();
  const destination = new THREE.Vector3();
  const gardens = [];
  const cardBounds = new THREE.Box3();
  const boxBounds = new THREE.Box3();
  const landingBounds = [cardBounds, boxBounds];
  const wingReach = .43;
  const meadowPerch = .166;
  let reveal = 0;

  function surfaceHeight(x, z) {
    let height = 0;
    for (const bounds of landingBounds) {
      if (x >= bounds.min.x - wingReach && x <= bounds.max.x + wingReach &&
          z >= bounds.min.z - wingReach && z <= bounds.max.z + wingReach) {
        height = Math.max(height, bounds.max.y);
      }
    }
    for (const { group } of gardens) {
      if (!group.visible) continue;
      const distance = Math.hypot(x - group.position.x, z - group.position.z);
      if (distance > .12 && distance < 1.08) height = Math.max(height, group.position.y + .39);
    }
    return height;
  }

  function safeLanding(first) {
    if (!first && visits % 3 === 0 && card.getOpenProgress() < .001 && !card.isOpening()) {
      onCard = true;
      return new THREE.Vector3(-1.86, .11, .76);
    }
    onCard = false;
    const places = [[1.65, 3.35], [-1.9, 3.45], [-3.56, .65], [4.2, 4.92], [-.95, -3.70], [3.92, -1.22]];
    const [x, z] = places[(visits - 1) % places.length];
    return new THREE.Vector3(x, .005, z);
  }

  function takeFlight(first = false) {
    start.copy(butterfly.position);
    visits++;
    destination.copy(safeLanding(first));
    flightTime = 0;
    landed = false;
  }

  function bloom() {
    if (gardens.length === 4) {
      const old = gardens.shift().group;
      old.removeFromParent();
      const materials = new Set();
      old.traverse((obj) => {
        obj.geometry?.dispose();
        if (obj.material) for (const mat of [].concat(obj.material)) materials.add(mat);
        if (obj.customDepthMaterial) materials.add(obj.customDepthMaterial);
      });
      materials.forEach((mat) => mat.dispose());
    }
    const group = new THREE.Group();
    group.position.copy(destination);
    group.position.y += .016;
    const plants = [];
    const carpet = placeReference(group, "meadow", 1.64, 1.08, 0, -.012, 0, { thickness: 0 });
    carpet.rotation.x = -Math.PI / 2;
    const perch = makePaperBloom(7, 0);
    perch.position.y = .135;
    perch.rotation.x = -Math.PI / 2;
    perch.scale.setScalar(.001);
    group.add(perch);
    const meadowColors = createMattePaperMaterial("#8EAA63");
    const grass = new THREE.Shape();
    grass.moveTo(-.052, 0);
    grass.quadraticCurveTo(-.069, .045, -.105, .107);
    grass.quadraticCurveTo(-.048, .091, -.022, .048);
    grass.quadraticCurveTo(-.016, .097, -.008, .123);
    grass.quadraticCurveTo(.012, .098, .013, .04);
    grass.quadraticCurveTo(.041, .099, .074, .106);
    grass.quadraticCurveTo(.046, .038, .049, 0);
    grass.closePath();
    for (let i = 0; i < 29; i++) {
      const a = i * 2.39996;
      const r = .04 + Math.sqrt(i / 29) * .76;
      const tilt = Math.sin(i * 2.7) * .24;
      const plant = makePaperBloom(i + visits, r < .43 ? .035 : .11 + Math.sin(i * 1.17) ** 2 * .16);
      if (i % 2 === 0) paperPiece(plant, grass, meadowColors, .047, 0, -.015);
      if (r < .43) plant.scale.setScalar(.78);
      const x = Math.cos(a) * r, z = Math.sin(a) * r * .72;
      plant.position.set(x, 0, z);
      const hinge = new THREE.Group();
      hinge.position.copy(plant.position);
      hinge.rotation.y = tilt;
      plant.position.set(0, 0, 0);
      plant.rotation.x = Math.PI / 2;
      plant.rotation.z = tilt;
      hinge.add(plant);
      group.add(hinge);
      plants.push(plant);
    }
    if (mobileRendering) group.traverse(part => {
      if (part.isMesh) part.castShadow = false;
    });
    world.add(group);
    gardens.push({ group, plants, perch, age: 0 });
  }

  function updateFlight(dt, hovered) {
    card.root.updateWorldMatrix(true, false);
    root.updateWorldMatrix(true, false);
    cardBounds.setFromObject(card.root);
    boxBounds.setFromObject(root);
    if (onCard && (card.getOpenProgress() >= .001 || card.isOpening())) takeFlight();
    flightTime += dt;
    reveal = Math.min(1, reveal + dt * 2.9);
    butterfly.scale.setScalar(.67 * THREE.MathUtils.lerp(.08, 1, smooth(reveal)));
    const t = flightTime;
    const takeoff = smooth(t / .85);
    const traverse = smooth((t - .78) / 2.09);
    const descend = smooth((t - 2.82) / 1.14);
    const surface = destination.y;
    const perchHeight = onCard ? .042 : meadowPerch;
    const contact = surface + perchHeight;
    butterfly.position.lerpVectors(start, destination, traverse);
    butterfly.position.x += .31 * Math.sin(traverse * Math.PI * 2);
    butterfly.position.z += .24 * Math.sin(traverse * Math.PI);
    const cruiseY = Math.max(2.55, cardBounds.max.y + .54, boxBounds.max.y + .54);
    const height = THREE.MathUtils.lerp(THREE.MathUtils.lerp(start.y, cruiseY, takeoff), contact, descend);
    const cardContact = onCard && !card.isOpening() && card.getOpenProgress() < .001 &&
      Math.abs(butterfly.position.x - destination.x) < .015 && Math.abs(butterfly.position.z - destination.z) < .015;
    const floor = cardContact ? surface : surfaceHeight(butterfly.position.x, butterfly.position.z);
    const flightPose = 1 - descend;
    const minimum = floor + perchHeight + flightPose * .40;
    butterfly.position.y = Math.max(height, minimum);
    butterfly.rotation.set(-Math.PI / 2 + flightPose * 1.29, 0, Math.sin(traverse * Math.PI * 2) * .30);
    flutter += dt * (hovered ? 37 : t < 4 ? 23 : 7);
    const amplitude = t < 4 ? .95 : hovered ? .62 : .28;
    const fold = (.5 + .5 * Math.sin(flutter)) * amplitude;
    wings[0].rotation.y = fold;
    wings[1].rotation.y = -fold;
    if (t >= 3.96 && !landed) {
      landed = true;
      if (!onCard && Math.abs(butterfly.position.y - contact) < .015) bloom();
    } else if (t > 7.4 && !hovered) {
      takeFlight();
    }
  }

  function foldHouse(t) {
    const out = smooth(t / .64);
    const inward = smooth((t - .29) / 1.12);
    const close = smooth((t - .83) / .67);
    walls.forEach((wall, i) => {
      wall.position.copy(wallHomes[i]).lerp(houseWallPositions[i], inward);
      const width = i === 1 || i === 2 ? DEPTH : WIDTH;
      wall.scale.set(THREE.MathUtils.lerp(1, width / 1.72, inward),
        THREE.MathUtils.lerp(1, WALL_HEIGHT / (1.72 * .72), inward), 1);
      wall.rotation.x = Math.PI * .43 * out * (1 - close);
      if (i === 3) {
        wall.position.y += .145 * close;
        wall.scale.y -= .145 / (1.72 * .72) * close;
      }
      const cladding = wallShells[i];
      cladding.position.copy(wall.position);
      if (i === 3) cladding.position.y -= .145 * close;
      cladding.rotation.copy(wall.rotation);
      cladding.visible = close > .78;
      wall.userData.art.visible = inward < .64;
    });
    display.forEach((animal, i) => {
      animal.position.copy(displayHome[i]).lerp(displayPositions[i], smooth(t / .32));
    });
    const roofProgress = smooth((t - 1.20) / .67);
    roof.visible = roofProgress > 0;
    roof.scale.y = Math.max(.001, roofProgress);
    roofHinges.forEach(({ hinge, side }) => { hinge.rotation.z = side * (-.51 - (1 - roofProgress) * .96); });
    doorMesh.visible = close > .96;
    const reuseLid = smooth((t - .19) / 1.28);
    lid.position.lerp(houseLidPosition, reuseLid);
    lid.rotation.x *= 1 - reuseLid;
    lid.rotation.z = reuseLid * .54;
    lid.scale.set(1 - reuseLid * .55, 1 - reuseLid * .92, 1 - reuseLid * .62);
    lid.visible = roofProgress < .78;

    const reuseBase = smooth(t / 1.44);
    bottom.position.z = HOUSE_Z * reuseBase;
    bottom.scale.set(1 - .42 * reuseBase, 1 + .39 * reuseBase, 1 - .55 * reuseBase);
    bottom.material = reuseBase > .82 ? cream : bottom.material;
    bottom.visible = reuseBase < .995;
    houseFoundation.visible = !bottom.visible;
    liner.visible = reuseBase < .79;
    liner.scale.setScalar(Math.max(.001, 1 - reuseBase));
    filler.visible = reuseBase < .67;
    filler.scale.setScalar(Math.max(.001, 1 - reuseBase));
    lights.visible = inward < .66;
    lights.scale.setScalar(Math.max(.001, 1 - 1.55 * inward));
    if (t > 1.87) {
      const p = smooth((t - 1.87) / 1.02);
      note.visible = true;
      note.position.set(0, .06 + .055 * p, THREE.MathUtils.lerp(HOUSE_Z + .19, .85, p));
      note.rotation.set(-Math.PI / 2, 0, -.035);
      note.material[4] = noteMaterial;
      note.scale.setScalar(.63);
      heart.visible = p > .86;
    }
  }

  function update(dt, hovered) {
    if (!phase) return;
    phaseTime += dt;
    if (ribbonTime >= 0 && ribbonTime < 2.34) {
      ribbonTime += dt;
      untieRibbon(ribbonTime);
      if (ribbonTime >= 2.17 && flightTime < 0) {
        butterfly.visible = true;
        butterfly.position.copy(gather);
        takeFlight(true);
      }
    }
    if (phase >= 2) {
      const p = smooth(lid.userData.age / 1.06);
      lid.userData.age += dt;
      lid.position.copy(lidHome).lerp(parkedLid, p);
      lid.position.y += Math.sin(Math.PI * p) * .65;
      lid.rotation.x = p * 1.04 - .16 * Math.sin(Math.PI * p);
      lidLining.visible = p > .4;
    }
    if (phase === 3) foldHouse(phaseTime);
    if (flightTime >= 0 && butterfly.visible) updateFlight(dt, hovered);
    for (const garden of gardens) {
      if (garden.age >= .66 + (garden.plants.length - 1) * .035) continue;
      garden.age += dt;
      garden.perch.scale.setScalar(Math.max(.001, smooth(garden.age / .46) * .74));
      garden.plants.forEach((plant, i) => {
        plant.rotation.x = Math.PI / 2 * (1 - smooth((garden.age - i * .035) / .66));
      });
    }
  }

  function interact(action) {
    if (action === "chaseButterfly") {
      takeFlight();
    } else if (action === "giftRibbon" && phase === 0) {
      phase = 1;
      ribbonTime = 0;
      return "focus";
    } else if (action === "giftLid" && phase === 1 && ribbonTime >= .91) {
      phase = 2;
      lid.userData.age = 0;
      return "overhead";
    } else if (action === "giftWall" && phase === 2) {
      phase = 3;
      phaseTime = 0;
      note.visible = false;
      delete note.userData.action;
      return "unfold";
    }
  }

  return {
    world, update, interact, butterfly,
    get phase() { return phase; },
    getHeartPosition: () => heart.getWorldPosition(new THREE.Vector3()),
  };
}
