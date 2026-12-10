import * as THREE from "three";
import { referenceTexture } from "./referenceArt.js";
import { createMattePaperMaterial } from "./textures.js";

export const printerSize = Object.freeze({ width: .58, height: .30, depth: .38 });
export const outlet = new THREE.Vector3(0, .108, printerSize.depth / 2);
export const inlet = new THREE.Vector3(0, printerSize.height, -.112);

function roundedRect(x, y, w, h, r, Path = THREE.Shape) {
  const p = new Path();
  p.moveTo(x+r,y); p.lineTo(x+w-r,y); p.quadraticCurveTo(x+w,y,x+w,y+r);
  p.lineTo(x+w,y+h-r); p.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  p.lineTo(x+r,y+h); p.quadraticCurveTo(x,y+h,x,y+h-r);
  p.lineTo(x,y+r); p.quadraticCurveTo(x,y,x+r,y);
  return p;
}

export function createPrinterBody() {
  const group = new THREE.Group();
  const { width, depth, height } = printerSize;
  const blush = createMattePaperMaterial("#E5ACAF");
  const cream = createMattePaperMaterial("#FAEAD8");
  const gold = createMattePaperMaterial("#CB9A5B", { metalness: .22, roughness: .47 });
  const interior = createMattePaperMaterial("#543239");
  const art = new THREE.MeshBasicMaterial({ map: referenceTexture("ornate/printer-v2"), toneMapped: false });

  function add(shape, thickness, face, edge, z, uvRect) {
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 10 });
    if (uvRect) {
      const [x,y,w,h,u0,v0,u1,v1] = uvRect;
      const uv = geometry.attributes.uv;
      const pos = geometry.attributes.position;
      for (let i=0; i<uv.count; i++) uv.setXY(i,
        THREE.MathUtils.lerp(u0,u1,(pos.getX(i)-x)/w),
        THREE.MathUtils.lerp(v0,v1,(pos.getY(i)-y)/h));
    }
    const mesh = new THREE.Mesh(geometry, [face,edge]);
    mesh.position.z = z;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  // The belts and the upper rim wrap continuously across both sides and the rear.
  function belt(y, w, d, thickness, material, hole) {
    const shape = roundedRect(-w/2,-d/2,w,d,.038);
    if (hole) shape.holes.push(roundedRect(-.113,.088,.226,.048,.011,THREE.Path));
    const layer = add(shape, thickness, material, material, 0);
    layer.rotation.x = -Math.PI / 2;
    layer.position.y = y;
    return layer;
  }
  belt(.005,.55,.369,.024,gold);
  belt(.025,.563,.375,.017,cream);
  const shell = roundedRect(-.276,.042,.552,.164,.019);
  shell.holes.push(roundedRect(-.177,outlet.y-.017,.354,.034,.008,THREE.Path));
  add(shell,.359,blush,blush,-.1795);
  belt(.187,.566,.373,.008,gold);
  belt(.198,.573,.379,.074,cream,true);
  belt(.271,.581,.380,.009,gold,true);

  const topShape = roundedRect(-width/2,-depth/2,width,depth,.045);
  topShape.holes.push(roundedRect(-.113,.088,.226,.048,.011,THREE.Path));
  const top = add(topShape,.020,art,cream,0,[-width/2,-depth/2,width,depth,.058,.678,.942,.949]);
  top.rotation.x = -Math.PI / 2;
  top.position.y = height - .020;

  const frontHeight = .215;
  const frontShape = roundedRect(-width/2,.037,width,frontHeight,.028);
  frontShape.holes.push(roundedRect(-.176,outlet.y-.016,.352,.032,.008,THREE.Path));
  add(frontShape,.015,art,gold,outlet.z-.015,[-width/2,.037,width,frontHeight,.031,.092,.969,.657]);
  // The front tunnel has a genuine cut opening and a recessed dark termination.
  const slotBack = add(roundedRect(-.175,outlet.y-.017,.350,.034,.007),.002,interior,interior,outlet.z-.033);
  slotBack.castShadow = false;

  // Understated rose inlays on the sides and back match the original laminated palette.
  for (const side of [-1,1]) {
    const inlay = add(roundedRect(-.127,-.044,.254,.088,.023),.004,cream,gold,0);
    inlay.rotation.y = side * Math.PI / 2;
    inlay.position.set(side * .277,.109,0);
    const foil = add(roundedRect(-.100,-.023,.20,.046,.016),.003,gold,blush,0);
    foil.rotation.y = inlay.rotation.y;
    foil.position.set(side * .281,.109,0);
  }
  add(roundedRect(-.196,.075,.392,.067,.023),.003,cream,gold,-.182);
  return group;
}
