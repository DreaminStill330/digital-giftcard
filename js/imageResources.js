import { optimizedArt } from "./optimizedArt.js";
import * as THREE from "three";
import { mobileRendering } from "./renderPerformance.js";

const siteRoot = new URL("../", import.meta.url);
const r2TestPage = location.pathname === new URL("js/r2-test.html", siteRoot).pathname;
const testArtwork = new Set([
  "assets/optimized/ornate/birthday-arch.webp",
  "assets/optimized/ornate/cake.webp",
  "assets/optimized/ornate/carousel-back.webp",
  "assets/optimized/ornate/carousel-base.webp",
  "assets/optimized/ornate/carousel-facet.webp",
  "assets/optimized/ornate/carousel-frame.webp",
  "assets/optimized/ornate/carousel-valance.webp",
  "assets/optimized/ornate/cloud-v2.webp",
  "assets/optimized/ornate/harbor-envelope.webp",
  "assets/optimized/ornate/harbor-frame-v2.webp",
  "assets/optimized/ornate/harbor-lighthouse.webp",
  "assets/optimized/ornate/harbor-waves.webp",
  "assets/optimized/ornate/horse.webp",
  "assets/optimized/ornate/letter-v2.webp",
  "assets/optimized/ornate/moon-v2.webp",
  "assets/optimized/ornate/plaque-v2.webp",
  "assets/optimized/ornate/printer-v2.webp",
  "assets/optimized/ornate/sail-v2.webp",
  "assets/optimized/ornate/star-v2.webp",
  "assets/optimized/photos/01-blush-pink.webp",
  "assets/optimized/photos/02-buttercream.webp",
  "assets/optimized/photos/03-sky-blue.webp",
  "assets/optimized/photos/04-pistachio-mint.webp",
  "assets/optimized/photos/05-lavender.webp",
  "assets/optimized/photos/06-apricot.webp",
  "assets/ornate/gift-box-icon.png",
  "assets/ornate/theater-wing.webp",
  "assets/reference/box-liner.webp",
  "assets/reference/box-panel.webp",
  "assets/reference/butterfly-body.webp",
  "assets/reference/carrot.webp",
  "assets/reference/cover-lettering-base.webp",
  "assets/reference/cover.webp",
  "assets/reference/dog.webp",
  "assets/reference/meadow.webp",
  "assets/reference/pig.webp",
  "assets/reference/rabbit.webp",
  "assets/reference/wing-left.webp",
  "assets/reference/wing-right.webp",
]);
function testDeliveryURL(url) {
  if (!r2TestPage) return url;
  const relative = url.startsWith(siteRoot.href) && url.slice(siteRoot.href.length);
  return testArtwork.has(relative)
    ? "https://pub-16e604a4dd914a2888db4e84aa11c130.r2.dev/" + relative
    : url;
}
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

export function retireUnusedImageTextures(scene, now, keep = []) {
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
  const protectedUrls = new Set(keep.map(imageURL));
  let bytes = [...residentTextures].reduce((sum, texture) => {
    const [w, h] = texture.userData.imageResource.size;
    return sum + w * h * 16 / 3;
  }, 0);
  const budget = 120 * 1048576;
  const oldest = [...residentTextures].sort((a, b) =>
    a.userData.imageResource.lastUseMs - b.userData.imageResource.lastUseMs);
  for (const texture of oldest) {
    const item = texture.userData.imageResource;
    const age = now - item.lastUseMs;
    if (protectedUrls.has(item.url) || age < 8_000 || (age < 60_000 && bytes <= budget) ||
        item.size[0] * item.size[1] < 256 ** 2) continue;
    bytes -= item.size[0] * item.size[1] * 16 / 3;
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

export function imageReadiness(paths, requireUpload = true) {
  const entries = paths.map(path => records.get(imageURL(path)));
  return {
    ready: entries.every(record => record?.status === "decoded" &&
      record.textures.some(texture => texture.bindings > 0 &&
        (requireUpload ? texture.resident : true))),
    failed: entries.filter(record => record?.status === "failed" ||
      (record?.errors?.length && !record.textures.some(texture => texture.bindings > 0)))
      .map(record => {
        const last = record.attempts.at(-1);
        const reason = last?.http >= 400 ? `HTTP ${last.http}` :
          last?.stage?.includes("timeout") ? "超时" :
          last?.stage === "decode" ? "解码失败" : "加载失败";
        return `${record.name.split("/").at(-1)}（${reason}）`;
      }),
  };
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
let lookaheadLoads = 0;
let imageGroup;
const decodeQueue = [];
let activeDecodes = 0;
const imageUses = new Map();
let useFrame;

function scheduleImageUse(url, use) {
  if (!imageUses.has(url)) imageUses.set(url, []);
  imageUses.get(url).push(use);
  if (useFrame === undefined) useFrame = requestAnimationFrame(flushImageUse);
}

function flushImageUse() {
  useFrame = undefined;
  const ready = [...imageUses.keys()].sort((a, b) =>
    (records.get(b)?.priority ?? 0) - (records.get(a)?.priority ?? 0));
  for (const url of ready.slice(0, 2)) {
    const uses = imageUses.get(url);
    imageUses.delete(url);
    for (const use of uses) use();
  }
  if (imageUses.size && useFrame === undefined) useFrame = requestAnimationFrame(flushImageUse);
}

function drainDecodes() {
  decodeQueue.sort((a, b) => b.job.priority - a.job.priority);
  while (activeDecodes < 2 && decodeQueue.length) {
    const { resolve } = decodeQueue.shift();
    activeDecodes++;
    resolve(() => {
      activeDecodes--;
      drainDecodes();
      drainQueue();
    });
  }
}

// Scene construction stays synchronous while its image requests remain parked.
export function collectImageGroup(build) {
  const previous = imageGroup;
  const starters = new Set();
  imageGroup = starters;
  try {
    const value = build();
    return { value, prepare(priority = 0, include = () => true) {
      return Promise.allSettled([...starters].filter(start => include(start.path)).map(start => start(priority)));
    }, downgrade(priority) {
      for (const start of starters) {
        const job = jobs.get(imageURL(start.path));
        if (job?.claims.has(starters)) {
          job.claims.set(starters, priority);
          updateJobPriority(job);
        }
      }
      drainQueue();
    } };
  } finally {
    imageGroup = previous;
  }
}

function updateJobPriority(job) {
  job.priority = Math.max(...job.claims.values());
  job.record.priority = job.priority;
}

function drainQueue() {
  queue.sort((a, b) => b.job.priority - a.job.priority);
  while (queue.length && activeLoads < concurrentLoads && activeLoads + decodeQueue.length < 6) {
    const priority = queue[0].job.priority;
    const background = priority < 7;
    const lookahead = priority === 7;
    if (priority < 8 && backgroundLoads + lookaheadLoads >= 3) return;
    if ((background && backgroundLoads >= 2) || (lookahead && lookaheadLoads >= 2)) return;
    const { run, resolve, reject, expires } = queue.shift();
    clearTimeout(expires);
    activeLoads++;
    if (background) backgroundLoads++;
    if (lookahead) lookaheadLoads++;
    let downloading = true;
    const release = () => {
      if (!downloading) return;
      downloading = false;
      activeLoads--;
      if (background) backgroundLoads--;
      if (lookahead) lookaheadLoads--;
      drainQueue();
    };
    run(release).then(resolve, reject).finally(release);
  }
}

async function download(url, attempt, job, releaseDownload) {
  const deadline = job.deadline;
  let releaseDecode;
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
    const queuedDecode = performance.now();
    const admission = new Promise(resolve => decodeQueue.push({ job, resolve }));
    releaseDownload();
    drainDecodes();
    releaseDecode = await admission;
    attempt.decodeQueueMs = Math.round(performance.now() - queuedDecode);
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
    releaseDecode?.();
    if (!("downloadMs" in attempt)) attempt.downloadMs = Math.round(performance.now() - start);
    if (objectURL && !decoded) URL.revokeObjectURL(objectURL);
  }
}

export function loadImage(path, priority = 0, scope = null) {
  const url = imageURL(path);
  const current = jobs.get(url);
  if (current) {
    current.claims.set(scope, Math.max(current.claims.get(scope) ?? priority, priority));
    updateJobPriority(current);
    drainDecodes();
    drainQueue();
  }
  if (images.has(url)) {
    if (!current) {
      const record = records.get(url);
      record.priority = Math.max(record.priority, priority);
    }
    return images.get(url);
  }
  const record = records.get(url) || { url, name: path, attempts: [], textures: [] };
  records.set(url, record);
  record.status = "loading";
  const job = { priority, deadline: 0, record, claims: new Map([[scope, priority]]) };
  updateJobPriority(job);
  jobs.set(url, job);
  const requestedUrl = new URL(url);
  const optimized = requestedUrl.origin === siteRoot.origin &&
    requestedUrl.pathname.startsWith(siteRoot.pathname) && !requestedUrl.search
    ? optimizedArt[requestedUrl.pathname.slice(siteRoot.pathname.length)] : undefined;
  const pending = (async () => {
    let useOriginal = !optimized;
    for (let retry = 0; ; retry++) {
      const queued = performance.now();
      const attempt = { state: "queued", retry, requestUrl: testDeliveryURL(useOriginal ? url : imageURL(optimized)) };
      record.attempts.push(attempt);
      try {
        const image = await new Promise((resolve, reject) => {
          const task = { job, resolve, reject, run: async release => {
            const start = performance.now();
            if (!job.deadline) job.deadline = start + loadBudget;
            attempt.queueMs = Math.round(start - queued);
            attempt.state = "requesting";
            try {
              return await download(attempt.requestUrl, attempt, job, release);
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
        if (retry === 2 || error.stage === "overall-timeout") throw error;
        if (clientFailure || error.stage === "decode") {
          if (useOriginal && clientFailure) throw error;
          useOriginal = true;
        }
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
    scheduleImageUse(url, () => {
      Promise.resolve().then(() => {
        if (active) return use(image);
      }).then(cancel, error => {
        notified = false;
        observed = undefined;
        if (active) onError(error);
      });
    });
  };
  const startOnReconnect = () => start();
  const start = (priority = 0) => {
    if (!active) return;
    if (!requested) window.addEventListener("online", startOnReconnect);
    requested = true;
    const pending = loadImage(path, priority, group ?? null);
    if (pending === observed) return pending;
    observed = pending;
    pending.then(notify, error => {
      if (active) onError(error);
    });
    return pending;
  };
  start.path = path;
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
    await use(image, () => alive);
    material.removeEventListener("dispose", dispose);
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
    label, url: record.url, createdMs: performance.now(), state: "created", size: [texture.image.width, texture.image.height],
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
    if (material.map !== previousMap) return;
    const texture = imageTexture(path, image);
    if (bindings.get(material) === cancel) bindings.delete(material);
    applyImageTexture(material, texture);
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
