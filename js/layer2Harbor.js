import * as THREE from "three";
import { CARD_CONFIG } from "../config.js";
import { plaque } from "./cardOrnaments.js";
import { createPaperLift } from "./paperLift.js";
import { markReference, placeReference } from "./referenceArt.js";

export function createLayer2Harbor() {
  const root = new THREE.Group();
  const openLetter = { action: "openLetter" };
  placeReference(root, "ornate/harbor-frame-v2", 4.80, 4.16, 0, 2.10, -1.71, { cutout: false });
  placeReference(root, "ornate/moon-v2", .68, .62, -.60, 2.97, -1.51);
  placeReference(root, "ornate/cloud-v2", 1.05, .53, .73, 2.88, -1.44);
  placeReference(root, "ornate/cloud-v2", .71, .36, -1.25, 2.46, -1.42);
  for (const [x, y, size] of [[-1.18, 3.15, .20], [.22, 3.11, .19], [.06, 2.72, .11],
    [1.12, 3.17, .13], [-.96, 2.73, .10], [.75, 3.34, .09]]) {
    placeReference(root, "ornate/star-v2", size, size, x, y, -1.40, { thickness: .006 });
  }

  const lift = createPaperLift(root, {
    width: 3.85, depth: 1.05, centerZ: .23, rise: .34, color: "#C5DDE7",
  });
  const body = lift.platform;
  placeReference(body, "ornate/harbor-lighthouse", 1.08, 2.16, 1.41, 1.12, -.60);
  const envelope = new THREE.Group();
  envelope.position.set(-.27, .68, .10);
  envelope.rotation.y = -.12;
  body.add(envelope);
  const letter = markReference(placeReference(envelope, "ornate/letter-v2",
    1.44, 1.92, 0, .55, .065, { thickness: .029 }), openLetter);
  markReference(placeReference(envelope, "ornate/harbor-envelope",
    2.53, 1.69, 0, 0, .14), openLetter);

  const rearWave = placeReference(body, "ornate/harbor-waves", 3.70, 1.02, 0, .40, -.32);
  rearWave.scale.x = -1;
  const frontWave = markReference(placeReference(body, "ornate/harbor-waves",
    4.24, .88, 0, .32, .84), openLetter);
  const rearMotion = createWaveMotion(rearWave, 3.70, 1.02, .035, 1.24, 1.8);
  const frontMotion = createWaveMotion(frontWave, 4.24, .88, .061, 1.08, 0);
  const boat = markReference(placeReference(body, "ornate/sail-v2",
    1.12, .75, -1.43, .70, 1.03), openLetter);

  const label = plaque(root, CARD_CONFIG.layer2.titleEn, CARD_CONFIG.layer2.titleZh, 4.35);
  label.position.z = 1.85;
  markReference(label, openLetter);

  let active = false;
  let progress = 0;
  let letterOut = false;
  let fly = 0;
  return {
    root,
    setActive(next) { active = next; },
    setLetterFlyOut(next) { letterOut = next; },
    update(dt, elapsed) {
      progress += ((active ? 1 : 0) - progress) * Math.min(1, dt * 6.5);
      root.visible = progress > (active ? .015 : .12);
      root.scale.y = Math.max(.001, progress);
      lift.update(progress);
      fly += ((letterOut ? 1 : 0) - fly) * Math.min(1, dt * 7);
      if (!root.visible && !active) return;
      const breeze = elapsed * 1.55;
      letter.position.set(0, .53 + fly * 1.15 + Math.sin(breeze) * .034,
        .065 + Math.max(0, fly - .48) * .76);
      letter.rotation.z = Math.sin(breeze + .62) * .015;
      letter.rotation.x = Math.cos(breeze) * .009;
      rearMotion(elapsed);
      frontMotion(elapsed);
      boat.rotation.z = Math.sin(elapsed * 1.8) * .045;
      boat.position.y = .70 + Math.sin(elapsed * 1.8 + .8) * .025;
    },
  };
}

function createWaveMotion(sheet, width, height, amplitude, speed, phase) {
  const previous = sheet.children[0].geometry;
  const geometry = new THREE.PlaneGeometry(width, height, 32, 6);
  for (const mesh of sheet.children) mesh.geometry = geometry;
  previous.dispose();
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.hypot(width, height) / 2 + amplitude);
  const position = geometry.attributes.position;
  position.setUsage(THREE.DynamicDrawUsage);
  const uv = geometry.attributes.uv;
  const columns = geometry.parameters.widthSegments + 1;
  const crestByVertex = new Float64Array(position.count);
  const baseByVertex = new Float64Array(position.count);
  const waveByColumn = new Float64Array(columns);
  const depthByColumn = new Float64Array(columns);
  for (let i = 0; i < position.count; i++) {
    const fromBase = uv.getY(i);
    crestByVertex[i] = fromBase ** 1.24;
    baseByVertex[i] = (fromBase - .5) * height;
  }

  return elapsed => {
    const time = elapsed * speed + phase;
    for (let column = 0; column < columns; column++) {
      const horizontal = uv.getX(column);
      const wave = Math.sin(horizontal * Math.PI * 3.2 - time * 2.0);
      const swell = Math.sin(horizontal * Math.PI * 1.4 + time * 1.4);
      waveByColumn[column] = .68 * wave + .32 * swell;
      depthByColumn[column] = Math.cos(horizontal * 8 - time * 2.0);
    }
    for (let i = 0; i < position.count; i++) {
      const crest = amplitude * crestByVertex[i];
      const column = i % columns;
      position.setY(i, baseByVertex[i] + crest * waveByColumn[column]);
      position.setZ(i, crest * .43 * depthByColumn[column]);
    }
    position.needsUpdate = true;
  };
}
