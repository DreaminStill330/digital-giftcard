import * as THREE from "three";

const siteRoot = new URL("../", import.meta.url);
const images = new Map();
const textures = new Map();
const records = new Map();
const bindings = new WeakMap();
const materialTextures = new WeakMap();
const gpuEvents = [];

export function imageURL(path) {
  return new URL(path, siteRoot).href;
}

function failure(stage, message) {
  return Object.assign(new Error(message), { stage });
}

async function download(url, attempt) {
  const controller = new AbortController();
  let stage = "network";
  let objectURL;
  let decoded = false;
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      cache: attempt.retry ? "reload" : "default",
    });
    attempt.http = response.status;
    if (!response.ok) throw failure("http", `HTTP ${response.status}`);
    const blob = await response.blob();
    attempt.state = "downloaded";
    attempt.bytes = blob.size;
    stage = "decode";
    const image = new Image();
    objectURL = URL.createObjectURL(blob);
    await new Promise((resolve, reject) => {
      const abort = () => reject(failure("timeout", "Image decoding timed out"));
      controller.signal.addEventListener("abort", abort, { once: true });
      let decoding;
      if (typeof image.decode === "function") {
        image.src = objectURL;
        decoding = image.decode();
      } else {
        decoding = new Promise((loaded, failed) => {
          image.onload = loaded;
          image.onerror = failed;
          image.src = objectURL;
        });
      }
      decoding.then(resolve, reject).finally(() => controller.signal.removeEventListener("abort", abort));
    });
    if (!image.naturalWidth || !image.naturalHeight) throw failure("decode", "Empty image");
    attempt.state = "decoded";
    attempt.size = [image.naturalWidth, image.naturalHeight];
    decoded = true;
    return image;
  } catch (error) {
    const category = controller.signal.aborted ? "timeout" : error?.stage || stage;
    throw failure(category, error?.message || String(error));
  } finally {
    clearTimeout(timer);
    // Keep successful source URLs alive with the page cache for DOM reuse
    // and for WebGL to read the original image again after context restoration.
    if (objectURL && !decoded) URL.revokeObjectURL(objectURL);
  }
}

export function loadImage(path) {
  const url = imageURL(path);
  if (images.has(url)) return images.get(url);
  const record = records.get(url) || { url, name: path, attempts: [], textures: [] };
  records.set(url, record);
  const pending = (async () => {
    for (let retry = 0; ; retry++) {
      const attempt = { state: "requesting", retry };
      record.attempts.push(attempt);
      const start = performance.now();
      try {
        return await download(url, attempt);
      } catch (error) {
        Object.assign(attempt, { state: "failed", reason: error.message, stage: error.stage });
        console.warn("[image resource]", url, attempt);
        if (retry === 2 || attempt.http === 404 || attempt.http === 410) throw error;
      } finally {
        attempt.ms = Math.round(performance.now() - start);
      }
      await new Promise(resolve => setTimeout(resolve, 350 * 2 ** retry));
    }
  })();
  images.set(url, pending);
  pending.catch(() => {
    if (images.get(url) === pending) images.delete(url);
  });
  return pending;
}

export async function setManagedImage(path, element) {
  const image = await loadImage(path);
  if (element.isConnected) element.src = image.src;
}

export function trackImageTexture(path, texture, label, { owned = false } = {}) {
  const record = records.get(imageURL(path));
  const item = {
    label, state: "created", size: [texture.image.width, texture.image.height],
    bindings: 0, uploadCallbacks: 0, owned,
  };
  record.textures.push(item);
  texture.userData.imageResource = item;
  const previousUpdate = texture.onUpdate;
  texture.onUpdate = () => {
    previousUpdate?.();
    item.uploadCallbacks++;
    item.uploadVersion = texture.version;
  };
  texture.addEventListener("dispose", () => { item.state = "disposed"; });
  return texture;
}

export function reportImageError(path, stage, error) {
  const url = imageURL(path);
  const record = records.get(url);
  const entry = { stage: error?.stage || stage, reason: error?.message || String(error) };
  if (record) (record.errors ??= []).push(entry);
  console.error("[image resource]", url, entry);
}

function imageTexture(path) {
  const url = imageURL(path);
  if (textures.has(url)) return textures.get(url);
  const pending = loadImage(path).then(image => {
    const texture = new THREE.Texture(image);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    texture.addEventListener("dispose", () => {
      if (textures.get(url) === pending) textures.delete(url);
    });
    return trackImageTexture(path, texture, "artwork");
  });
  textures.set(url, pending);
  pending.catch(() => {
    if (textures.get(url) === pending) textures.delete(url);
  });
  return pending;
}

function releaseMaterialTexture(material) {
  const texture = materialTextures.get(material);
  if (!texture) return;
  materialTextures.delete(material);
  const item = texture.userData.imageResource;
  item.bindings--;
  if (item.owned && item.bindings === 0) texture.dispose();
}

function onMaterialDispose(event) {
  releaseMaterialTexture(event.target);
  event.target.removeEventListener("dispose", onMaterialDispose);
}

export function applyImageTexture(material, texture) {
  if (materialTextures.get(material) === texture) return;
  releaseMaterialTexture(material);
  material.map = texture;
  material.visible = true;
  material.needsUpdate = true;
  materialTextures.set(material, texture);
  material.addEventListener("dispose", onMaterialDispose);
  texture.userData.imageResource.bindings++;
}

export function bindImage(material, path) {
  const token = {};
  bindings.set(material, token);
  material.visible = false;
  const cancel = () => bindings.delete(material);
  material.addEventListener("dispose", cancel);
  imageTexture(path).then(texture => {
    if (bindings.get(material) === token && !material.map) applyImageTexture(material, texture);
  }).catch(error => reportImageError(path, "texture", error)).finally(() => {
    material.removeEventListener("dispose", cancel);
    if (bindings.get(material) === token) bindings.delete(material);
  });
  return material;
}

export function whenMaterialAlive(material, task) {
  let alive = true;
  const dispose = () => { alive = false; };
  material.addEventListener("dispose", dispose);
  return Promise.resolve().then(() => task(() => alive)).finally(() => {
    material.removeEventListener("dispose", dispose);
  });
}

export function installTextureDiagnostics(renderer) {
  const gl = renderer.getContext();
  const enabled = new URLSearchParams(location.search).has("textureDebug");
  let lost = false;
  const record = (event, detail = {}) => {
    gpuEvents.push({ event, ...detail, at: performance.now() });
    if (event !== "restored") console.warn("[texture GPU]", event, detail);
  };
  renderer.domElement.addEventListener("webglcontextlost", event => {
    event.preventDefault();
    lost = true;
    record("context-lost", { message: event.statusMessage });
  });
  renderer.domElement.addEventListener("webglcontextrestored", () => {
    lost = false;
    record("restored");
  });
  renderer.debug.onShaderError = (context, program, vertex, fragment) => {
    record("shader-error", {
      program: context.getProgramInfoLog(program),
      vertex: context.getShaderInfoLog(vertex),
      fragment: context.getShaderInfoLog(fragment),
    });
  };
  if (enabled) {
    window.giftTextureDiagnostics = () => ({
      images: structuredClone([...records.values()]),
      gpu: structuredClone(gpuEvents),
      maxTextureSize: renderer.capabilities.maxTextureSize,
      residentTextures: renderer.info.memory.textures,
      lost,
    });
  }
  return {
    get lost() { return lost; },
    afterRender() {
      if (!enabled) return;
      const error = gl.getError();
      if (error !== gl.NO_ERROR) record("gl-error", { error });
    },
  };
}
