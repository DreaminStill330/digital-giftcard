export const mobileRendering = window.matchMedia("(pointer: coarse) and (hover: none)").matches;

export function createRenderResolution(renderer, container) {
  const pixelBudget = 950_000;
  const minimum = .85;
  const ceiling = mobileRendering ? 1.5 : 2;
  let ratio = ceiling;
  let meanFrame = 16.7;
  let samples = 0;
  let previous;
  let lastChange = -Infinity;

  function resize(width, height) {
    const budgetRatio = mobileRendering ? Math.sqrt(pixelBudget / (width * height)) : Infinity;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, ratio, budgetRatio));
    renderer.setSize(width, height);
    reset();
  }

  function reset() {
    previous = undefined;
    meanFrame = 16.7;
    samples = 0;
  }

  function frame(now) {
    if (!mobileRendering) return;
    const delta = now - (previous ?? now);
    previous = now;
    if (delta <= 0 || delta > 250) return;
    meanFrame += (delta - meanFrame) * .045;
    samples++;
    if (now - lastChange < 3000) return;
    const step = samples >= 65 && meanFrame > 25 ? -.2 :
      samples >= 210 && meanFrame < 18.5 ? .1 : 0;
    const next = Math.min(ceiling, Math.max(minimum, ratio + step));
    if (next === ratio) return;
    ratio = next;
    const old = renderer.getPixelRatio();
    const width = container.clientWidth || innerWidth;
    const height = container.clientHeight || innerHeight;
    const target = Math.min(window.devicePixelRatio || 1, ratio, Math.sqrt(pixelBudget / (width * height)));
    if (Math.abs(old - target) > .01) renderer.setPixelRatio(target);
    lastChange = now;
    reset();
  }

  return { resize, reset, frame };
}

export function installPerformanceDiagnostics(renderer, keyLight, textureStats) {
  if (!new URLSearchParams(location.search).has("perfDebug")) return null;
  const limit = 360;
  const sceneSamples = new Map();
  const letterSamples = [];
  let letterCursor = 0;
  let previousLetter;
  const transitions = [];
  let requestedScene;
  const visibility = [];
  let current;
  let stage;
  let previous;
  let firstFrameMs;
  let shadowMs = 0;
  let shadowCalls = 0;
  let shadowTriangles = 0;
  const renderShadows = renderer.shadowMap.render.bind(renderer.shadowMap);
  renderer.shadowMap.render = (...args) => {
    const start = performance.now();
    const info = renderer.info.render;
    const beforeCalls = info.calls;
    const beforeTriangles = info.triangles;
    renderShadows(...args);
    shadowMs = performance.now() - start;
    shadowCalls = info.calls - beforeCalls;
    shadowTriangles = info.triangles - beforeTriangles;
  };
  document.addEventListener("visibilitychange", () => {
    visibility.push({ atMs: performance.now(), hidden: document.hidden });
    if (visibility.length > 80) visibility.shift();
    previous = previousLetter = undefined;
  });
  window.giftPerfDiagnostics = () => ({
    firstFrameMs,
    ratio: renderer.getPixelRatio(),
    buffer: [renderer.domElement.width, renderer.domElement.height],
    scenes: Object.fromEntries([...sceneSamples].map(([name, { frames }]) => {
      const values = frames.filter(f => f.interval > 0);
      const mean = key => values.reduce((total, f) => total + f[key], 0) / (values.length || 1);
      const intervals = values.map(f => f.interval).sort((a, b) => a - b);
      const frameMs = mean("interval");
      return [name, {
        frames: values.length,
        fps: frameMs ? 1000 / frameMs : 0,
        frameMs,
        p95Ms: intervals[Math.floor((intervals.length - 1) * .95)] ?? 0,
        framesOver50Ms: values.filter(f => f.interval > 50).length,
        updateMs: mean("updateMs"),
        renderSubmitMs: mean("submitMs"),
        drawCalls: mean("calls"),
        triangles: mean("triangles"),
        shadowDrawCalls: mean("shadowCalls"),
        shadowTriangles: mean("shadowTriangles"),
        shadowSubmitMs: mean("shadowMs"),
      }];
    })),
    letter: {
      samples: letterSamples.length,
      averageUpdateMs: letterSamples.reduce((sum, sample) => sum + sample.cpu, 0) / (letterSamples.length || 1),
      averageFrameMs: letterSamples.reduce((sum, sample) => sum + sample.interval, 0) / (letterSamples.length || 1),
    },
    transitions: structuredClone(transitions),
    visibility: structuredClone(visibility),
    shadow: {
      size: keyLight.shadow.mapSize.toArray(),
      estimatedMiB: keyLight.shadow.mapSize.x * keyLight.shadow.mapSize.y * 8 / 1048576,
    },
    textures: { count: renderer.info.memory.textures, ...textureStats() },
  });

  return {
    sceneRequested(name) { requestedScene = { name, at: performance.now() }; },
    letterFrame(start, end) {
      const interval = start - (previousLetter ?? start);
      if (interval > 0 && interval < 500) {
        letterSamples[letterCursor] = { interval, cpu: end - start };
        letterCursor = (letterCursor + 1) % limit;
      }
      previousLetter = start;
    },
    begin(name, now) {
      current = now;
      if (name === stage) return;
      stage = name;
      const requestMs = requestedScene?.name === name ? requestedScene.at : now;
      requestedScene = undefined;
      transitions.push({ scene: name, requestMs, startMs: now });
      if (transitions.length > 80) transitions.shift();
      previous = undefined;
    },
    end(beforeRender) {
      const end = performance.now();
      firstFrameMs ??= end;
      const transition = transitions.at(-1);
      transition.firstFrameMs ??= end - transition.requestMs;
      let bucket = sceneSamples.get(stage);
      if (!bucket) {
        bucket = { frames: [], cursor: 0 };
        sceneSamples.set(stage, bucket);
      }
      const { calls, triangles } = renderer.info.render;
      bucket.frames[bucket.cursor] = {
        interval: previous === undefined ? 0 : current - previous,
        updateMs: beforeRender - current, submitMs: end - beforeRender, calls, triangles,
        shadowCalls, shadowTriangles, shadowMs,
      };
      bucket.cursor = (bucket.cursor + 1) % limit;
      previous = current;
    },
  };
}
