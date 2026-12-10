import * as THREE from "three";
import { createCutPaperMesh, createMattePaperMaterial } from "./textures.js";

export function paperOval(rx, ry) {
  const shape = new THREE.Shape();
  shape.absellipse(0, 0, rx, ry, 0, Math.PI * 2);
  return shape;
}

export function paperPiece(parent, shape, material, x = 0, y = 0, z = 0, depth = 0.012, edge) {
  const piece = createCutPaperMesh(shape, depth, material, edge);
  piece.position.set(x, y, z);
  parent.add(piece);
  return piece;
}

const palettes = [
  ["#DB627B", "#F39CB1"], ["#C584DC", "#EAB8F2"], ["#5FA7CF", "#A6D6F1"],
  ["#E59A46", "#F9D07C"], ["#DF6A65", "#F9A397"], ["#76A963", "#BBD99A"],
];

function lobes(count, r, indentation) {
  const shape = new THREE.Shape();
  for (let i = 0; i <= count * 12; i++) {
    const a = i * Math.PI * 2 / (count * 12);
    const d = r * (1 - indentation + indentation * Math.cos(a * count));
    shape[i ? "lineTo" : "moveTo"](d * Math.cos(a), d * Math.sin(a));
  }
  shape.closePath();
  return shape;
}

export function makePaperBloom(index, stemHeight = 0) {
  const flower = new THREE.Group();
  const [dark, light] = palettes[index % palettes.length];
  const outer = createMattePaperMaterial(dark);
  const inner = createMattePaperMaterial(light);
  const sepal = createMattePaperMaterial("#79A268");
  const cream = createMattePaperMaterial("#FFE6A3");
  const kind = index % 7;

  if (stemHeight) {
    const stem = new THREE.Shape();
    stem.moveTo(-0.013, 0);
    stem.quadraticCurveTo(-0.03, stemHeight * 0.52, 0, stemHeight);
    stem.lineTo(0.015, stemHeight);
    stem.quadraticCurveTo(-0.008, stemHeight * 0.65, 0.013, 0);
    stem.closePath();
    paperPiece(flower, stem, sepal);
    for (const side of [-1, 1]) {
      const leaf = new THREE.Shape();
      leaf.moveTo(0, 0);
      leaf.quadraticCurveTo(side * 0.008, 0.085, side * 0.10, 0.11);
      leaf.quadraticCurveTo(side * 0.091, 0.036, 0, 0);
      paperPiece(flower, leaf, sepal, 0, stemHeight * (side === 1 ? 0.51 : 0.28), 0.011).rotation.y = side * 0.36;
    }
  }

  if (kind === 1) {
    const cup = new THREE.Shape();
    cup.moveTo(0, -0.062);
    cup.bezierCurveTo(-0.077, -0.056, -0.092, 0.003, -0.082, 0.065);
    cup.quadraticCurveTo(-0.053, 0.062, -0.032, 0.036);
    cup.quadraticCurveTo(0, 0.096, 0.034, 0.04);
    cup.quadraticCurveTo(0.072, 0.064, 0.083, 0.066);
    cup.bezierCurveTo(0.097, 0.006, 0.054, -0.053, 0, -0.062);
    paperPiece(flower, cup, outer, 0, stemHeight);
    for (const side of [-1, 1]) {
      const petal = paperPiece(flower, paperOval(0.032, 0.055), inner, side * 0.029, stemHeight + 0.002, 0.012);
      petal.rotation.z = side * 0.29;
      petal.rotation.y = side * 0.3;
    }
  } else if (kind === 2) {
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 0.4;
      const x = Math.cos(a) * 0.046;
      const y = stemHeight + Math.sin(a) * 0.043;
      paperPiece(flower, lobes(4, 0.044, 0.16), i % 2 ? outer : inner, x, y, i % 2 * 0.011);
      paperPiece(flower, paperOval(0.009, 0.009), cream, x, y, 0.022);
    }
  } else if (kind === 4) {
    const stalk = new THREE.Shape();
    stalk.moveTo(-.016, stemHeight - .056);
    stalk.lineTo(-.043, stemHeight - .038);
    for (let i = 0; i < 4; i++) {
      const y = stemHeight - .037 + i * .029;
      const x = -.046 + i * .008;
      stalk.quadraticCurveTo(x - .012, y + .023, x + .027, y + .026);
    }
    stalk.quadraticCurveTo(0, stemHeight + .115, .012, stemHeight + .059);
    for (let i = 3; i >= 0; i--) {
      const y = stemHeight - .037 + i * .029;
      const x = .046 - i * .008;
      stalk.quadraticCurveTo(x + .014, y + .021, x, y);
    }
    stalk.closePath();
    paperPiece(flower, stalk, createMattePaperMaterial("#8763BE"), 0, 0, .007);
    for (let i = 0; i < 3; i++) {
      paperPiece(flower, paperOval(.013, .026), createMattePaperMaterial("#C6A3E4"),
        i % 2 ? -.015 : .015, stemHeight + i * .021, .019).rotation.z = i % 2 ? .56 : -.56;
    }
  } else if (kind === 5) {
    const ivory = createMattePaperMaterial("#FFF2D9");
    const peach = createMattePaperMaterial("#F4BAC3");
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      const petal = paperPiece(flower, paperOval(.028, .063), i % 2 ? ivory : peach,
        -Math.sin(a) * .045, stemHeight + Math.cos(a) * .045, .015);
      petal.rotation.set(.22 * Math.cos(a), .18 * Math.sin(a), a);
    }
    paperPiece(flower, paperOval(.019, .021), cream, 0, stemHeight, .027);
  } else if (kind === 6) {
    for (let i = 0; i < 3; i++) {
      const petalRing = paperPiece(flower, lobes(9 - i, .091 - i * .021, .11),
        i === 1 ? outer : inner, 0, stemHeight, i * .013);
      petalRing.rotation.z = i * .21;
    }
    paperPiece(flower, paperOval(.016, .016), cream, 0, stemHeight, .041);
  } else {
    const count = kind === 3 ? 8 : 5;
    paperPiece(flower, lobes(count, 0.088, 0.16), outer, 0, stemHeight);
    for (let i = 0; i < count; i++) {
      const a = i * Math.PI * 2 / count;
      const petal = paperPiece(flower, paperOval(kind === 3 ? 0.019 : 0.027, 0.047), inner,
        -Math.sin(a) * 0.035, stemHeight + Math.cos(a) * 0.035, 0.012);
      petal.rotation.set(Math.sin(a) * 0.25, Math.cos(a) * 0.25, a);
    }
    paperPiece(flower, paperOval(0.024, 0.022), cream, 0, stemHeight, 0.026);
  }
  return flower;
}
