import * as THREE from "three";
import { mobileRendering } from "./renderPerformance.js";

const siteRoot = new URL("../", import.meta.url);
const images = new Map();
const textures = new Map();
const records = new Map();
const bindings = new WeakMap();
const materialTextures = new WeakMap();
const residentTextures = new Set();
const evicting = new WeakSet();
let lastSweep = 0;
let textureLimit = Infinity;

export function artworkSize(path, width, height) {
  const resource = new URL(path, siteRoot).pathname;
  const smallDecoration = /\/(moon-v2|star-v2|cloud-v2|plaque-v2)\.png$/.test(resource);
  const narrowArtwork = /\/(carousel-(frame|base|facet|valance)|harbor-waves|sail-v2)\.png$/.test(resource);
  const mobileLimit = smallDecoration ? 640 : resource.endsWith("/horse.png") ? 768 :
    narrowArtwork ? 896 : 1280;
  const limit = Math.min(textureLimit, mobileRendering ? mobileLimit : Infinity);
  const ratio = Math.min(1, limit / Math.max(width, height));
  return [Math.max(1, Math.round(width * ratio)), Math.max(1, Math.round(height * ratio))];
}

function artworkSource(path, image) {
  const [width, height] = artworkSize(path, image.naturalWidth, image.naturalHeight);
  if (width === image.naturalWidth && height === image.naturalHeight) return image;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return image;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, width, height);
  return canvas;
}

export function retireUnusedImageTextures(scene, now) {
  if (!mobileRendering || now - lastSweep < 1500) return;
  lastSweep = now;
  const touch = material => {
    const item = material?.map?.userData.imageResource;
    if (material?.visible && item?.resident) item.lastUseMs = now;
  };
  scene.traverseVisible(object => {
    if (Array.isArray(object.material)) object.material.forEach(touch);
    else touch(object.material);
    if (object.castShadow) touch(object.customDepthMaterial);
  });
  for (const texture of residentTextures) {
    const item = texture.userData.imageResource;
    if (now - item.lastUseMs < 20_000 || item.size[0] * item.size[1] < 256 ** 2) continue;
    // Release Three.js's GPU allocation while retaining the same texture,
    // decoded image and material references for the next visible frame.
    evicting.add(texture);
    try {
      texture.dispose();
    } finally {
      evicting.delete(texture);
    }
  }
}

export function getTexturePerformance() {
  let bytes = 0;
  for (const texture of residentTextures) {
    const { size } = texture.userData.imageResource;
    bytes += size[0] * size[1] * 4 * (texture.generateMipmaps ? 4 / 3 : 1);
  }
  return {
    managedResidentCount: residentTextures.size,
    estimatedManagedMiB: bytes / 1048576,
    assets: [...records.values()].map(({ name, status, attempts, textures }) => ({
      name, status,
      attempts: attempts.map(({ state, queueMs, downloadMs, decodeMs }) => ({state, queueMs, downloadMs, decodeMs})),
      textures: textures.map(({ size, firstUploadMs, resident }) => ({size, firstUploadMs, resident})),
    })),
  };
}

const gpuEvents = [];

export function imageURL(path) {
  return new URL(path, siteRoot).href;
}

function failure(stage, message) {
  return Object.assign(new Error(message), { stage });
}

const downloadBudget = 40000;
const decodeBudget = 15000;
const loadBudget = 115000;
const concurrentLoads = 4;
const subscriptions = new Map();
const jobs = new Map();
const queue = [];
let activeLoads = 0;
let backgroundLoads = 0;
let imageGroup;

// Scene construction stays synchronous while its image requests remain parked.
export function collectImageGroup(build) {
  const previous = imageGroup;
  const starters = new Set();
  imageGroup = starters;
  try {
    const value = build();
    return { value, prepare(priority = 0) {
      return Promise.allSettled([...starters].map(start => start(priority)));
    } };
  } finally {
    imageGroup = previous;
  }
}

function drainQueue() {
  queue.sort((a, b) => b.job.priority - a.job.priority);
  while (queue.length && activeLoads < concurrentLoads) {
    const background = queue[0].job.priority <= 1;
    if (background && backgroundLoads >= 2) return;
    const { run, resolve, reject, expires } = queue.shift();
    clearTimeout(expires);
    activeLoads++;
    if (background) backgroundLoads++;
    run().then(resolve, reject).finally(() => {
      activeLoads--;
      if (background) backgroundLoads--;
      drainQueue();
    });
  }
}

async function download(url, attempt, deadline) {
  const controller = new AbortController();
  const start = performance.now();
  let timer;
  let objectURL;
  let decoded = false;
  let stage = "download";
  const budget = limit => Math.min(limit, deadline - performance.now());
  try {
    const allotted = budget(downloadBudget);
    if (allotted <= 0) throw failure("overall-timeout", "Image load budget exhausted");
    timer = setTimeout(() => controller.abort(), allotted);
    const response = await fetch(url, {
      signal: controller.signal,
      cache: attempt.retry ? "reload" : "default",
    });
    attempt.http = response.status;
    attempt.headersMs = Math.round(performance.now() - start);
    if (!response.ok) throw failure("http", `HTTP ${response.status}`);
    const blob = await response.blob();
    clearTimeout(timer);
    attempt.downloadMs = Math.round(performance.now() - start);
    attempt.bytes = blob.size;
    attempt.state = "downloaded";
    stage = "decode";
    const image = new Image();
    objectURL = URL.createObjectURL(blob);
    const decodeStart = performance.now();
    try {
      const allotted = budget(decodeBudget);
      if (allotted <= 0) throw failure("overall-timeout", "Image load budget exhausted before decoding");
      await new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(failure("decode-timeout", "Image decoding timed out")), allotted);
        if (typeof image.decode === "function") {
          image.src = objectURL;
          image.decode().then(resolve, reject);
        } else {
          image.onload = resolve;
          image.onerror = reject;
          image.src = objectURL;
        }
      });
    } finally {
      attempt.decodeMs = Math.round(performance.now() - decodeStart);
    }
    if (!image.naturalWidth || !image.naturalHeight) throw failure("decode", "Empty image");
    attempt.state = "decoded";
    attempt.size = [image.naturalWidth, image.naturalHeight];
    decoded = true;
    return image;
  } catch (error) {
    const category = controller.signal.aborted ? "download-timeout" : error?.stage || stage;
    throw failure(category, error?.message || String(error));
  } finally {
    clearTimeout(timer);
    if (!("downloadMs" in attempt)) attempt.downloadMs = Math.round(performance.now() - start);
    if (objectURL && !decoded) URL.revokeObjectURL(objectURL);
  }
}

export function loadImage(path, priority = 0) {
  const url = imageURL(path);
  const current = jobs.get(url);
  if (current && priority > current.priority) {
    current.priority = priority;
    drainQueue();
  }
  if (images.has(url)) return images.get(url);
  const record = records.get(url) || { url, name: path, attempts: [], textures: [] };
  records.set(url, record);
  record.status = "loading";
  const job = { priority, deadline: 0 };
  jobs.set(url, job);
  const pending = (async () => {
    for (let retry = 0; ; retry++) {
      const queued = performance.now();
      const attempt = { state: "queued", retry };
      record.attempts.push(attempt);
      try {
        const image = await new Promise((resolve, reject) => {
          const task = { job, resolve, reject, run: async () => {
            const start = performance.now();
            if (!job.deadline) job.deadline = start + loadBudget;
            attempt.queueMs = Math.round(start - queued);
            attempt.state = "requesting";
            try {
              return await download(url, attempt, job.deadline);
            } finally {
              attempt.ms = Math.round(performance.now() - start);
            }
          } };
          if (job.deadline) {
            task.expires = setTimeout(() => {
              const index = queue.indexOf(task);
              if (index < 0) return;
              queue.splice(index, 1);
              attempt.queueMs = Math.round(performance.now() - queued);
              reject(failure("overall-timeout", "Image load budget expired in the retry queue"));
            }, Math.max(0, job.deadline - performance.now()));
          }
          queue.push(task);
          drainQueue();
        });
        record.status = "decoded";
        delete record.errors;
        for (const notify of [...(subscriptions.get(url) || [])]) notify(image);
        return image;
      } catch (error) {
        Object.assign(attempt, { state: "failed", reason: error.message, stage: error.stage });
        console.warn("[image resource]", url, attempt);
        const clientFailure = attempt.http >= 400 && attempt.http < 500 &&
          attempt.http !== 408 && attempt.http !== 429;
        if (retry === 2 || clientFailure || error.stage === "overall-timeout") throw error;
      }
      await new Promise(resolve => setTimeout(resolve, 750 * 2 ** retry));
    }
  })();
  images.set(url, pending);
  pending.then(() => jobs.delete(url), () => {
    jobs.delete(url);
    if (images.get(url) === pending) images.delete(url);
    record.status = "failed";
  });
  return pending;
}

export function subscribeImage(path, use, onError = error => reportImageError(path, "image", error)) {
  const url = imageURL(path);
  const group = imageGroup;
  let listeners = subscriptions.get(url);
  if (!listeners) subscriptions.set(url, listeners = new Set());
  let active = true;
  let requested = false;
  let notified = false;
  let observed;
  const cancel = () => {
    if (!active) return;
    active = false;
    group?.delete(start);
    listeners.delete(notify);
    if (!listeners.size) subscriptions.delete(url);
    if (requested) window.removeEventListener("online", startOnReconnect);
  };
  const notify = image => {
    if (!active || notified) return;
    notified = true;
    Promise.resolve().then(() => {
      if (active) return use(image);
    }).catch(error => {
      if (active) onError(error);
    }).finally(cancel);
  };
  const startOnReconnect = () => start();
  const start = (priority = 0) => {
    if (!active) return;
    if (!requested) window.addEventListener("online", startOnReconnect);
    requested = true;
    const pending = loadImage(path, priority);
    if (pending === observed) return pending;
    observed = pending;
    pending.then(notify, error => {
      if (active) onError(error);
    });
    return pending;
  };
  listeners.add(notify);
  if (group) group.add(start);
  else start();
  return cancel;
}

export function subscribeMaterialImage(path, material, use, onError) {
  let alive = true;
  const dispose = () => {
    alive = false;
    if (bindings.get(material) === dispose) bindings.delete(material);
    cancel();
    material.removeEventListener("dispose", dispose);
  };
  const cancel = subscribeImage(path, async image => {
    try {
      await use(image, () => alive);
    } finally {
      material.removeEventListener("dispose", dispose);
    }
  }, onError);
  material.addEventListener("dispose", dispose);
  return dispose;
}

export function setManagedImage(path, element, onError) {
  return subscribeImage(path, image => {
    if (element.isConnected) element.src = image.src;
  }, onError);
}

export function trackImageTexture(path, texture, label, { owned = false } = {}) {
  const record = records.get(imageURL(path));
  const item = {
    label, state: "created", size: [texture.image.width, texture.image.height],
    bindings: 0, uploadCallbacks: 0, resident: false, owned,
  };
  record.textures.push(item);
  texture.userData.imageResource = item;
  const previousUpdate = texture.onUpdate;
  texture.onUpdate = () => {
    previousUpdate?.();
    item.uploadCallbacks++;
    item.uploadVersion = texture.version;
    item.lastUseMs = performance.now();
    item.firstUploadMs ??= item.lastUseMs;
    item.resident = true;
    residentTextures.add(texture);
  };
  texture.addEventListener("dispose", () => {
    residentTextures.delete(texture);
    item.resident = false;
    if (!evicting.has(texture)) item.state = "disposed";
  });
  return texture;
}

export function reportImageError(path, stage, error) {
  const url = imageURL(path);
  const record = records.get(url);
  const entry = { stage: error?.stage || stage, reason: error?.message || String(error) };
  if (record) (record.errors ??= []).push(entry);
  console.error("[image resource]", url, entry);
}

function imageTexture(path, image) {
  const url = imageURL(path);
  if (textures.has(url)) return textures.get(url);
  const texture = new THREE.Texture(artworkSource(path, image));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  texture.addEventListener("dispose", () => {
    if (!evicting.has(texture) && textures.get(url) === texture) textures.delete(url);
  });
  textures.set(url, trackImageTexture(path, texture, "artwork"));
  return texture;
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
  bindings.get(material)?.();
  releaseMaterialTexture(material);
  material.map = texture;
  material.visible = true;
  material.needsUpdate = true;
  materialTextures.set(material, texture);
  material.addEventListener("dispose", onMaterialDispose);
  texture.userData.imageResource.bindings++;
}

export function bindImage(material, path) {
  bindings.get(material)?.();
  const previousMap = material.map;
  material.visible = false;
  const cancel = subscribeMaterialImage(path, material, image => {
    if (bindings.get(material) === cancel) bindings.delete(material);
    if (material.map === previousMap) applyImageTexture(material, imageTexture(path, image));
  });
  bindings.set(material, cancel);
  return material;
}

export function installTextureDiagnostics(renderer) {
  const gl = renderer.getContext();
  textureLimit = renderer.capabilities.maxTextureSize;
  const enabled = new URLSearchParams(location.search).has("textureDebug");
  let lost = false;
  const record = (event, detail = {}) => {
    gpuEvents.push({ event, ...detail, at: performance.now() });
    if (event !== "restored") console.warn("[texture GPU]", event, detail);
  };
  renderer.domElement.addEventListener("webglcontextlost", event => {
    event.preventDefault();
    lost = true;
    for (const texture of residentTextures) texture.userData.imageResource.resident = false;
    residentTextures.clear();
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
    window.giftRetryImage = path => loadImage(path, 10).then(() => undefined);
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
