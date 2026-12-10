import * as THREE from "three";
import { createCardTextTexture, createMattePaperMaterial } from "./textures.js";
import { createPrinterBody, inlet, outlet, printerSize } from "./printerBody.js";

const phases = [
  ["heartBurst", 1.22], ["heartConverge", 1.40], ["heartMerged", .33],
  ["heartFeeding", 1.18], ["printing", .72],
  ["cardEjecting", 1.38], ["cardDropping", 1.10],
];
const smooth = t => THREE.MathUtils.smoothstep(t, 0, 1);
const floor = -.015;

function heartMap() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 160;
  const ctx = canvas.getContext("2d");
  ctx.beginPath();
  ctx.moveTo(80, 140);
  ctx.bezierCurveTo(54,119,11,87,13,49);
  ctx.bezierCurveTo(14,17,58,9,80,42);
  ctx.bezierCurveTo(103,8,145,17,147,49);
  ctx.bezierCurveTo(151,83,109,118,80,140);
  const fill = ctx.createLinearGradient(32,26,116,137);
  fill.addColorStop(0,"#fff0eb"); fill.addColorStop(.35,"#fbbbd0"); fill.addColorStop(1,"#bd557c");
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = "#ffe5cd"; ctx.lineWidth = 3; ctx.stroke();
  ctx.save(); ctx.clip();
  ctx.globalAlpha = .22;
  ctx.strokeStyle = "#fff5e3"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(20,53); ctx.bezierCurveTo(23,23,54,19,72,42); ctx.stroke();
  ctx.restore();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function createVoucherPrinter(scene, giftRoot) {
  const root = createPrinterBody();
  // The note ends at z=.85 in the gift group. The printer has its own forward footprint.
  root.position.set(-.36, floor, 1.50);
  giftRoot.add(root);
  root.visible = false;

  const map = heartMap();
  const hearts = new THREE.Group();
  scene.add(hearts);
  const merged = new THREE.Sprite(new THREE.SpriteMaterial({
    map, transparent: true, depthWrite: false, toneMapped: false,
  }));
  hearts.add(merged);
  const flecks = [];
  const warm = new THREE.PointLight("#ffd09c", 0, .75, 2);
  warm.position.copy(inlet).add(new THREE.Vector3(0,.045,0));
  root.add(warm);

  const width = .302;
  const length = .279;
  const gap = .028;
  const ticket = new THREE.Group();
  const cardArt = new THREE.Mesh(new THREE.PlaneGeometry(width,length),
    new THREE.MeshBasicMaterial({
      map:createCardTextTexture({
        en:"Gift Voucher", zh:"礼品兑换卡", width:768, height:690, enSize:89, zhSize:79,
        bgHex:"#FFF0DC",borderHex:"#D4A66D",
      }),
      toneMapped:false,
    }));
  const stock = new THREE.Mesh(new THREE.BoxGeometry(width,.004,length),createMattePaperMaterial("#F7DAB9"));
  cardArt.rotation.x = -Math.PI / 2;
  cardArt.position.y = .0021;
  stock.castShadow = stock.receiveShadow = true;
  stock.userData.action = cardArt.userData.action = "openPrintedVoucher";
  ticket.add(stock,cardArt);
  root.add(ticket);

  const localMerge = inlet.clone().add(new THREE.Vector3(0,.51,.045));
  const preInlet = inlet.clone().add(new THREE.Vector3(0,.16,0));
  const clear = outlet.clone().add(new THREE.Vector3(0,0,length/2+gap+.085));
  const landing = new THREE.Vector3(printerSize.width/2+width/2+.071,.0025,clear.z+.035);
  const flight = new THREE.CubicBezierCurve3(clear,
    clear.clone().add(new THREE.Vector3(.15,.032,.054)),
    landing.clone().add(new THREE.Vector3(-.08,.025,0)),landing);
  const corners = [-width/2,width/2].flatMap(x => [-length/2,length/2].map(z => new THREE.Vector3(x,0,z)));
  const cornerTest = new THREE.Vector3();
  const cardBox = new THREE.Box3();
  const chassis = new THREE.Box3(new THREE.Vector3(-printerSize.width/2,0,-printerSize.depth/2),
    new THREE.Vector3(printerSize.width/2,printerSize.height,outlet.z));

  let stage = -1;
  let time = 0;
  const origin = new THREE.Vector3();
  const center = new THREE.Vector3();
  const input = new THREE.Vector3();
  const approach = new THREE.Vector3();
  const heartTravel = new THREE.Vector3();

  function clearFlecks() {
    for (const { sprite } of flecks) {
      hearts.remove(sprite);
      sprite.material.dispose();
    }
    flecks.length = 0;
  }

  function reset() {
    stage = -1;
    time = 0;
    clearFlecks();
    merged.visible = ticket.visible = root.visible = false;
    warm.intensity = 0;
  }
  reset();

  function start(point, camera) {
    if (stage >= 0 && stage < phases.length) return false;
    reset();
    origin.copy(point);
    root.visible = true;
    root.localToWorld(center.copy(localMerge));
    root.localToWorld(input.copy(inlet));
    root.localToWorld(approach.copy(preInlet));
    const span = 2 * camera.position.distanceTo(origin) * Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
    for (let i=0;i<82;i++) {
      const angle = i * 2.39996 + Math.random() * .65;
      const reach = span * (.18 + .72 * Math.sqrt(Math.random()));
      const axis = new THREE.Vector3(Math.cos(angle)*camera.aspect,Math.sin(angle),0).applyQuaternion(camera.quaternion);
      const end = origin.clone().addScaledVector(axis,reach);
      const curl = new THREE.Vector3(-Math.sin(angle),Math.cos(angle),0).applyQuaternion(camera.quaternion).multiplyScalar(span*.13);
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map, color:i%4===0 ? "#ffe1ec" : "#fff6f7", transparent:true, depthTest:false, depthWrite:false, toneMapped:false,
      }));
      hearts.add(sprite);
      flecks.push({sprite,end,curl,angle,size:span*(.022+Math.random()*.059),delay:Math.random()*.25});
    }
    stage = 0;
    return true;
  }

  function poseCard(p, eject) {
    const lengthShown = eject ? Math.min(length, (length + gap + .085) * p) : length;
    ticket.visible = lengthShown > .0001;
    ticket.scale.z = Math.max(.001,lengthShown/length);
    const uv = cardArt.geometry.attributes.uv;
    uv.setY(0,lengthShown/length);
    uv.setY(1,lengthShown/length);
    uv.needsUpdate = true;
    ticket.rotation.set(0,0,0);
    if (eject) {
      const distance = (length+gap+.085)*p;
      ticket.position.set(0,outlet.y,outlet.z+distance-lengthShown/2);
      return;
    }

    flight.getPoint(smooth(p),ticket.position);
    ticket.rotation.set(-.13*Math.sin(Math.PI*p),.17*Math.sin(Math.PI*p),.075*Math.sin(2*Math.PI*p));
    cardBox.makeEmpty();
    for (const corner of corners) cardBox.expandByPoint(cornerTest.copy(corner).applyEuler(ticket.rotation));
    if (ticket.position.z + cardBox.min.z < chassis.max.z + gap &&
        ticket.position.x + cardBox.min.x < chassis.max.x + gap) {
      ticket.position.z = chassis.max.z + gap - cardBox.min.z;
    }
    ticket.position.y = Math.max(ticket.position.y,.0025-cardBox.min.y);
  }

  function update(dt) {
    if (stage < 0 || stage >= phases.length) return;
    time += dt;
    const p = Math.min(1,time/phases[stage][1]);
    if (stage <= 1) {
      for (const {sprite,end,curl,angle,size,delay} of flecks) {
        const t = smooth(Math.max(0,(p-delay)/(1-delay)));
        sprite.position.copy(stage===0?origin:end).lerp(stage===0?end:center,t)
          .addScaledVector(curl,Math.sin(Math.PI*t)*(stage===0?.55:1));
        sprite.scale.setScalar(Math.max(.001,size*(stage===0?.4+.6*t:1-.94*t)));
        sprite.material.opacity = stage===0 ? .87*Math.min(1,t*5) : .87*(1-t*t);
        sprite.material.rotation = angle*.21 + (stage===0?.42*t:.42-.64*t);
      }
      merged.visible = stage === 1;
      merged.position.copy(center);
      merged.scale.setScalar(.07 + .21*smooth(p));
      merged.material.opacity = smooth(p);
    } else if (stage === 2) {
      merged.visible = true;
      merged.material.opacity = 1;
      merged.scale.setScalar(.28+.018*Math.sin(p*Math.PI));
      warm.intensity = .24*Math.sin(p*Math.PI);
    } else if (stage === 3) {
      const q = smooth(p);
      // Approach above the opening, then feed straight down within the inlet.
      if (q < .68) {
        const approachProgress = q/.68;
        heartTravel.copy(center).lerp(approach,approachProgress);
        heartTravel.y += .125*Math.sin(Math.PI*approachProgress);
        merged.scale.setScalar(.28-.226*smooth(approachProgress));
      } else {
        const feed = (q-.68)/.32;
        heartTravel.copy(approach).lerp(input,feed);
        heartTravel.y -= .035*feed;
        merged.scale.setScalar(.054*(1-.88*feed));
      }
      merged.position.copy(heartTravel);
    } else if (stage === 4) {
      warm.intensity = .2+.7*Math.sin(Math.PI*p)**2;
    } else {
      warm.intensity = stage===5?.22*(1-p):0;
      poseCard(p,stage===5);
    }

    if (p === 1) {
      if (stage === 1) clearFlecks();
      if (stage === 3) merged.visible = false;
      stage++;
      time = 0;
    }
  }

  return {
    start, update, reset,
    root, ticket,
    get state() { return stage < 0 ? "idle" : phases[stage]?.[0] ?? "cardResting"; },
  };
}
