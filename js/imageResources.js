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

function imageTexture(path, image) {
  const url = imageURL(path);
  if (textures.has(url)) return textures.get(url);
  const texture = new THREE.Texture(image);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  texture.addEventListener("dispose", () => {
    if (textures.get(url) === texture) textures.delete(url);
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
