import * as THREE from "three";
import { artworkSize, applyImageTexture, reportImageError, subscribeImage, trackImageTexture } from "./imageResources.js";
import { markReference, placeReference } from "./referenceArt.js";

const paints = [
  ["#EEB6BC","#AB637C","#CC7797"], ["#F7DDA7","#AE8139","#DBA750"],
  ["#CADDEB","#688DBE","#7FB2D6"], ["#D5E8C8","#6B9C82","#79B39F"],
  ["#E4CFEC","#9879BE","#AE84CC"], ["#F4D0BA","#AD725B","#DD916A"],
];

const paintQueue = [];
let paintFrame;

function paintOnNextFrame(use) {
  paintQueue.push(use);
  if (paintFrame === undefined) paintFrame = requestAnimationFrame(paintOne);
}

function paintOne() {
  const paint = paintQueue.shift();
  paintFrame = paintQueue.length ? requestAnimationFrame(paintOne) : undefined;
  paint();
}

export function carouselHorse(parent, index) {
  const horse=placeReference(parent,"ornate/horse",1.12,1.12*1199/1312,-.12,.39,.125,{thickness:.035});
  markReference(horse,{action:"selectFacet",facetIndex:index});
  const path = "assets/ornate/horse.png";
  const materials = new Set(horse.children.map(part => part.material));
  const listeners = [...materials].map(material => {
    const dispose = () => {
      material.removeEventListener("dispose", dispose);
      materials.delete(material);
      if (!materials.size) unsubscribe();
    };
    material.addEventListener("dispose", dispose);
    return [material, dispose];
  });
  // Spread six full-image recolor passes across frames so they cannot all
  // block the harbor animation when the carousel is being prefetched.
  const unsubscribe = subscribeImage(path, image => new Promise((resolve, reject) => {
    paintOnNextFrame(() => {
      try {
        paintHorse(image);
        resolve();
      } catch (error) {
        reject(error);
      }
    });
  }), error => reportImageError(path, "canvas texture", error));
  return horse;

  function paintHorse(image) {
    for (const [material, dispose] of listeners) material.removeEventListener("dispose", dispose);
    if (!materials.size) return;
    const canvas = document.createElement("canvas");
    const [width, height] = artworkSize(path, image.naturalWidth, image.naturalHeight);
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(image, 0, 0, width, height);
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
    const tones=paints[index%paints.length].map(hex=>hex.slice(1).match(/../g).map(v=>parseInt(v,16)));
    const data=pixels.data;
    const source = new Uint8ClampedArray(data);
    for(let i=0;i<data.length;i+=4){
      if(data[i+3]===0)continue;
      const pos=i/4,x=pos%canvas.width/canvas.width,y=Math.floor(pos/canvas.width)/canvas.height;
      const row = Math.floor(pos / canvas.width);
      let [r, g, b] = [source[i], source[i+1], source[i+2]];
      const pupilZone = ((x-.275)/.049)**2 + ((y-.381)/.060)**2;
      const eyeArea = ((x-.282)/.070)**2 + ((y-.381)/.073)**2 < 1.22;
      const pupil = pupilZone < 1 && (g < 136 || pupilZone < .54);
      if (pupil || ((x-.36)/.044)**2+((y-.43)/.040)**2<1 ||
          (x>.51&&x<.69&&y>.56&&y<.71&&g>r*.82)) continue;

      const isOldEyeColor = eyeArea;
      if (isOldEyeColor) {
        // Sample the adjacent cheek on the same row, before recoloring.
        const sample = (row * canvas.width + Math.floor(canvas.width * .198)) * 4;
        const paperGrain = ((r + g + b) % 9 - 4) * .55;
        [r, g, b] = [0,1,2].map(channel => source[sample + channel] + paperGrain);
      }
      const base = [r, g, b];
      const shade = r*.21+g*.72+b*.07;
      const rose=r-g>33 && g/b<1.28;
      const dark=shade<159 && r-g>19;
      const kind=isOldEyeColor?0:rose?2:dark?1:0;
      const mix=kind===0?.43:.76;
      const anchor=[213,130,162][kind];
      for(let c=0;c<3;c++)data[i+c]=base[c]*(1-mix)+(tones[kind][c]+(shade-anchor)*.87)*mix;
    }
    ctx.putImageData(pixels,0,0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    trackImageTexture(path, texture, `horse tint ${index + 1}`, { owned: true });
    for (const material of materials) applyImageTexture(material, texture);
  }
}
