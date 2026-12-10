import * as THREE from "three";
import { placeReference } from "./referenceArt.js";
import { createCardTextTexture, createMattePaperMaterial } from "./textures.js";
import { makePaperBloom, paperOval, paperPiece } from "./paperBotanicals.js";

export const ivory = createMattePaperMaterial("#FFF0DC");
export const foil = createMattePaperMaterial("#D8A854", { roughness: .38, metalness: .26 });

export function shape(draw) {
  const path = new THREE.Shape();
  draw(path);
  path.closePath();
  return path;
}

export function rounded(w, h, r = .09) {
  const x = w / 2, y = h / 2;
  return shape(p => {
    p.moveTo(-x + r, -y); p.lineTo(x-r,-y); p.quadraticCurveTo(x,-y,x,-y+r);
    p.lineTo(x,y-r); p.quadraticCurveTo(x,y,x-r,y); p.lineTo(-x+r,y);
    p.quadraticCurveTo(-x,y,-x,y-r); p.lineTo(-x,-y+r); p.quadraticCurveTo(-x,-y,-x+r,-y);
  });
}

export function gleam(r) {
  return shape(p => {
    p.moveTo(0,r); p.quadraticCurveTo(r*.13,r*.12,r*.71,0);
    p.quadraticCurveTo(r*.12,-r*.12,0,-r); p.quadraticCurveTo(-r*.12,-r*.12,-r*.71,0);
    p.quadraticCurveTo(-r*.12,r*.12,0,r);
  });
}

export function line(parent, coords, radius = .012, material = foil) {
  const curve = new THREE.CatmullRomCurve3(coords.map(p => new THREE.Vector3(...p)));
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(10, coords.length * 5), radius, 6), material);
  parent.add(mesh);
  return curve;
}

export function beads(parent, curve, count, radius = .025, mat = ivory) {
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(radius, 8, 6), mat, count);
  const matrix = new THREE.Matrix4();
  for (let i=0;i<count;i++) {
    const point = curve.getPointAt(count === 1 ? .5 : i/(count-1));
    mesh.setMatrixAt(i,matrix.makeTranslation(point.x,point.y,point.z));
  }
  parent.add(mesh);
}

export function ribbon(parent, material, x, y, z, scale = 1) {
  const bow = new THREE.Group();
  bow.position.set(x,y,z);
  bow.scale.setScalar(scale);
  parent.add(bow);
  for (const s of [-1,1]) {
    const tail = shape(p => {
      p.moveTo(0,0); p.bezierCurveTo(s*.26,-.10,s*.38,-.31,s*.59,-.37);
      p.lineTo(s*.42,-.36); p.lineTo(s*.45,-.49);
      p.bezierCurveTo(s*.24,-.4,s*.13,-.21,0,0);
    });
    paperPiece(bow,tail,material,0,0,0,.023,foil);
    const loop = shape(p => {
      p.moveTo(0,0); p.bezierCurveTo(s*.23,.18,s*.48,.28,s*.56,.12);
      p.bezierCurveTo(s*.65,-.09,s*.36,-.18,0,0);
    });
    paperPiece(bow,loop,material,0,0,.027,.026,foil).rotation.y = s * -.19;
    line(bow, [[0,.01,.055],[s*.24,.105,.069],[s*.43,.145,.12],[s*.55,.098,.154]], .008, ivory);
    line(bow, [[0,-.03,.051],[s*.22,-.21,.029],[s*.46,-.365,.026]], .007, ivory);
  }
  paperPiece(bow,paperOval(.086,.095),foil,0,0,.077,.019);
  paperPiece(bow,paperOval(.062,.069),ivory,0,0,.094,.014);
  return bow;
}

export function flowers(parent, x, y, z, seed = 0, scale = 1) {
  for (let i=0;i<4;i++) {
    const bloom = makePaperBloom([6,5,3,0][(i + seed) % 4]);
    bloom.position.set(x+(i-1.5)*.115*scale,y+Math.sin(i*2.38)*.067*scale,z+i*.018);
    bloom.rotation.z = i*.74;
    bloom.scale.setScalar(scale*(i === 1 ? 1.62 : 1.03));
    parent.add(bloom);
  }
}

export function sceneArch(parent, field, trim, bowMaterial) {
  const arch = new THREE.Group();
  arch.position.set(0,.15,-1.61);
  parent.add(arch);
  const outline = (r, h) => shape(p => {
    p.moveTo(-r,0); p.lineTo(-r,1.28);
    p.bezierCurveTo(-r,h*.74,-r*.50,h,0,h);
    p.bezierCurveTo(r*.50,h,r,h*.74,r,1.28);
    p.lineTo(r,0);
  });
  paperPiece(arch,rounded(4.64,3.91,.12),trim,0,1.84,-.05,.04);
  const points = [];
  for (let i=0;i<=32;i++) {
    const a=i/32*Math.PI;
    const x=Math.cos(a)*2.04, y=1.13+Math.sin(a)*2.37;
    points.push([x,y,.041]);
    paperPiece(arch,paperOval(.101,.116),ivory,x,y,.008,.016);
    paperPiece(arch,paperOval(.035,.043),trim,x,y,.018,.008);
  }
  paperPiece(arch,outline(1.98,3.47),ivory,0,0,.026,.024);
  paperPiece(arch,outline(1.82,3.25),field,0,0,.056,.024);
  line(arch,points,.013);
  for (const s of [-1,1]) {
    const swag = line(arch,[[0,3.36,.09],[s*.42,3.05,.10],[s*.82,2.91,.12],[s*1.18,3.0,.13]],.008);
    beads(arch,swag,15,.025);
    flowers(arch,s*1.74,2.30,.11,s>0?1:3,.9);
    flowers(arch,s*1.89,3.55,.11,0,.76);
  }
  ribbon(arch,bowMaterial,0,3.53,.14,1.36);
  return arch;
}

export function plaque(parent, en, zh, width = 3.25) {
  const group = new THREE.Group();
  const height = width / 4.05;
  group.position.set(0, height * .21 + .04, 1.78);
  group.rotation.x = -.88;
  parent.add(group);

  placeReference(group, "ornate/plaque-v2", width, height, 0, 0, 0);
  const texture = createCardTextTexture({
    en, zh, textOnly: true, width: 1536, height: 440,
    enSize: 76, zhSize: 65, enColor: "#543545", zhColor: "#543545",
  });
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(width * .90, height * .49),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false }),
  );
  face.position.set(0, height * .038, .012);
  group.add(face);
  return group;
}
