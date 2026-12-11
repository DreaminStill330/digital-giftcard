const IDLE_DELAY = 1000;
const RETURN_TIME = 1580;
const WAVE_FADE = 2550;
const MOTION_THRESHOLD = 3;
const smooth = value => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};

export function createBoatLetterController(config, measureFrame) {
  const stage = document.getElementById("letter-water-stage");
  const scrollBody = document.getElementById("letter-scroll-body");
  const enBlock = document.getElementById("letter-en-block");
  const zhBlock = document.getElementById("letter-zh-block");
  const boatEl = document.getElementById("paper-boat-cursor");
  const rippleCanvas = document.getElementById("water-ripple-canvas");
  const titleEnEl = document.getElementById("letter-title-en");
  const titleZhEl = document.getElementById("letter-title-zh");

  const ctx = rippleCanvas.getContext("2d");

  titleEnEl.textContent = config.layer2.titleEn;
  titleZhEl.textContent = config.layer2.titleZh;

  const tokenList = [];

  function populateStanzas(container, paragraphs, isChinese) {
    container.innerHTML = "";
    paragraphs.forEach((item) => {
      const p = document.createElement("p");
      p.className = "letter-stanza";

      const textSpan = document.createElement("span");
      textSpan.className = "letter-stanza-text";

      if (isChinese) {
        for (const ch of item.text) {
          if (ch === " ") {
            textSpan.appendChild(document.createTextNode(" "));
          } else {
            const tk = document.createElement("span");
            tk.className = "wave-token";
            tk.textContent = ch;
            textSpan.appendChild(tk);
            tokenList.push({ el: tk, drawX: 0, drawY: 0, waveY: 0, waveWeight: 0, cx: 0, cy: 0, halfWidth: 0 });
          }
        }
      } else {
        const parts = item.text.split(/(\s+)/);
        for (const part of parts) {
          if (!part) continue;
          if (/^\s+$/.test(part)) {
            textSpan.appendChild(document.createTextNode(part));
          } else {
            const tk = document.createElement("span");
            tk.className = "wave-token";
            tk.textContent = part;
            textSpan.appendChild(tk);
            tokenList.push({ el: tk, drawX: 0, drawY: 0, waveY: 0, waveWeight: 0, cx: 0, cy: 0, halfWidth: 0 });
          }
        }
      }

      const poetTag = document.createElement("span");
      poetTag.className = "letter-poet-tag";
      poetTag.textContent = item.poet ? `— ${item.poet}` : "";
      poetTag.hidden = !item.poet;

      p.appendChild(textSpan);
      p.appendChild(poetTag);
      container.appendChild(p);
    });
  }

  populateStanzas(enBlock, config.layer2.enParagraphs, false);
  populateStanzas(zhBlock, config.layer2.zhParagraphs, true);

  let isOpen = false;
  let rafId = null;

  let pointerInside = false;
  let targetX = -120;
  let targetY = -120;
  let boatX = -120;
  let boatY = -120;
  let boatAngle = 0;
  const ripples = [];
  let lastRipple = -Infinity;
  let lines = [];
  let activeWave = null;
  const fadingWaves = [];
  const dirty = new Set();
  const currentBoat = { x: 0, y: 0 };
  const previousBoat = { x: 0, y: 0 };
  const motionPoint = { x: 0, y: 0 };
  let stageWidth = 0;
  let stageHeight = 0;
  let paintedRipples = false;
  let lastMotion = 0;
  let motionAnchor = null;
  let lastBoat = null;
  let lastFrame = 0;
  let touchDrag = null;
  const wakes = new Map();
  const displaced = new Set();

  function drawToken(token, x, y) {
    x = Math.round(x * 100) / 100;
    y = Math.round(y * 100) / 100;
    if (token.drawX === x && token.drawY === y) return;
    token.drawX = x;
    token.drawY = y;
    token.el.style.transform = x || y ? `translate3d(${x}px, ${y}px, 0)` : "";
    if (x || y) displaced.add(token);
    else displaced.delete(token);
  }

  function resetText(now = performance.now()) {
    for (const token of displaced) drawToken(token, 0, 0);
    wakes.clear();
    activeWave = null;
    fadingWaves.length = 0;
    motionAnchor = lastBoat = null;
    lastMotion = now;
  }

  function pulse(now, strong = false) {
    if (strong || now - lastRipple > 160) {
      ripples.push({ x: boatX, y: boatY, born: now, strong });
      if (ripples.length > 27) ripples.shift();
      lastRipple = now;
    }
  }

  function recordMotion(now) {
    lastMotion = now;
    if (activeWave) {
      activeWave.leftAt = now;
      fadingWaves.push(activeWave);
      activeWave = null;
    }
  }

  function createWave(point, now) {
    const row = lines.reduce((closest, line, index) =>
      Math.abs(line.y - point.y) < Math.abs(lines[closest].y - point.y) ? index : closest, 0);
    const width = stageWidth;
    const speed = Math.max(295, width * .82);
    const wavelength = Math.max(138, Math.min(240, width * .36));
    return {
      start: now,
      leftAt: null,
      tokens: lines.slice(row, row + 3).flatMap((line, index) => line.tokens.map(token => {
        const distance = Math.abs(token.cx - point.x);
        return {
          token,
          delay: distance / speed + index * .125,
          amplitude: Math.min(12, line.height * .43) * [.65, .45, .30][index] *
            (1 - .16 * Math.min(1, distance / Math.max(1, width / 2))),
          phase: distance * Math.PI * 2 / wavelength + index * .29,
        };
      })),
    };
  }

  function sweepHull(from, to, now, blend) {
    const stepX = (to.x - from.x) / 83;
    const stepY = (to.y - from.y) / 60;
    const stepLength = stepX * stepX + stepY * stepY;
    const minY = Math.min(from.y, to.y) - 76;
    const maxY = Math.max(from.y, to.y) + 66;
    const minX = Math.min(from.x, to.x) - 95;
    const maxX = Math.max(from.x, to.x) + 95;
    for (const line of lines) {
      if (line.y < minY) continue;
      if (line.y > maxY) break;
      const left = minX - line.maxHalfWidth * .4;
      const right = maxX + line.maxHalfWidth * .4;
      let start = 0;
      let end = line.tokens.length;
      while (start < end) {
        const mid = (start + end) >>> 1;
        if (line.tokens[mid].cx < left) start = mid + 1;
        else end = mid;
      }
      for (let i = start; i < line.tokens.length; i++) {
        const token = line.tokens[i];
        if (token.cx > right) break;
        const x = (token.cx - from.x) / 83;
        const y = (token.cy - from.y + 10) / 60;
        const along = stepLength ? Math.max(0, Math.min(1, (x * stepX + y * stepY) / stepLength)) : 0;
        const dx = (x - along * stepX) * 83;
        const dy = (y - along * stepY) * 60;
        const bearing = Math.atan2(dy, dx);
        // Each angle has a slightly different radius; adjacent letters share the same continuous field.
        const rim = 1 + .085 * Math.sin(3 * bearing + .6) + .055 * Math.cos(2 * bearing - .45);
        const distance = Math.hypot(Math.max(0, Math.abs(dx) - token.halfWidth * .40) / 83, dy / 60);
        const force = Math.max(0, 1 - distance / rim) ** 1.55;
        if (force <= .015) continue;

        const normal = Math.max(13, Math.hypot(dx, dy));
        const desiredX = dx / normal * force * 34;
        const desiredY = dy / normal * force * 16;
        const onHull = Math.hypot(Math.max(0, Math.abs(token.cx - to.x) -
          token.halfWidth * .4) / 83, (token.cy - to.y + 10) / 60) < rim * .9;
        const wake = wakes.get(token);
        const oldWeight = wake ? 1 - smooth((now - wake.touched) / RETURN_TIME) : 0;
        const oldX = (wake?.x || 0) * oldWeight;
        const oldY = (wake?.y || 0) * oldWeight;
        if (!onHull && wake && Math.hypot(desiredX, desiredY) <= Math.hypot(oldX, oldY)) continue;
        const renewed = !wake || now - wake.touched > 440;
        const arrival = renewed ? now + distance * 200 : wake.arrival;
        const mix = onHull ? blend : Math.max(blend, .66);
        const next = wake || {};
        next.x = oldX + (desiredX - oldX) * mix;
        next.y = oldY + (desiredY - oldY) * mix;
        next.arrival = arrival;
        next.touched = now;
        if (!wake) wakes.set(token, next);
      }
    }
  }

  function updateText(now, from, to, frameTime) {
    if (pointerInside) {
      if (!motionAnchor || Math.hypot(to.x - motionAnchor.x, to.y - motionAnchor.y) >= MOTION_THRESHOLD) {
        motionPoint.x = to.x;
        motionPoint.y = to.y;
        motionAnchor = motionPoint;
        recordMotion(now);
      }
      sweepHull(from || to, to, now, 1 - Math.exp(-frameTime / 37));
      if (!activeWave && lines.length && now - lastMotion >= IDLE_DELAY) activeWave = createWave(to, now);
    }

    dirty.clear();
    for (const token of displaced) dirty.add(token);
    for (const token of wakes.keys()) dirty.add(token);
    for (let i = fadingWaves.length - 1; i >= 0; i--) {
      if (now - fadingWaves[i].leftAt >= WAVE_FADE) fadingWaves.splice(i, 1);
    }
    const count = fadingWaves.length + (activeWave ? 1 : 0);
    for (let i = 0; i < count; i++) {
      const wave = i === fadingWaves.length ? activeWave : fadingWaves[i];
      const age = (now - wave.start) / 1000;
      const decay = wave.leftAt === null ? 1 : 1 - smooth((now - wave.leftAt) / WAVE_FADE);
      for (const { token, delay, amplitude, phase } of wave.tokens) {
        const weight = smooth((age - delay) / .42) * decay;
        if (!weight) continue;
        const angle = age * 7.15 - phase;
        token.waveY += amplitude * weight * (.91 * Math.sin(angle) + .09 * Math.sin(2 * angle + .65));
        token.waveWeight += weight;
        dirty.add(token);
      }
    }

    // Normalize overlapping waves and write each disturbed token once.
    for (const token of dirty) {
      const wake = wakes.get(token);
      const weight = wake ? 1 - smooth((now - wake.touched) / RETURN_TIME) : 0;
      if (wake && !weight) wakes.delete(token);
      const swell = token.waveY / Math.max(1, token.waveWeight);
      token.waveY = token.waveWeight = 0;
      const front = wake ? smooth((now - wake.arrival) / 115) : 0;
      drawToken(token, (wake?.x || 0) * weight * front,
        Math.max(-13, Math.min(13, (wake?.y || 0) * weight * front + swell)));
    }
  }

  function paintRipple(ring, now) {
    const duration = ring.strong ? 2370 : 1710;
    const count = ring.strong ? 4 : 2;
    for (let i = 0; i < count; i++) {
      const age = (now-ring.born-i*125)/duration;
      if(age < 0 || age >= 1) continue;
      const radius = 8+(ring.strong?172:126)*Math.pow(age,.74);
      const opacity = Math.min(1,age*12)*Math.pow(1-age,.89)*(ring.strong?.32:.19);
      const path = new Path2D();
      const perturbation = Math.sin(age * Math.PI);
      for (let j = 0; j <= 64; j++) {
        const a = j / 64 * Math.PI * 2;
        const r = radius * (1 + (.018 * Math.sin(3 * a + age * 4) +
          .013 * Math.cos(7 * a - age * 5)) * perturbation);
        const x = ring.x + Math.cos(a) * r;
        const y = ring.y + Math.sin(a) * r * .40;
        if (j === 0) path.moveTo(x, y);
        else path.lineTo(x, y);
      }
      path.closePath();
      ctx.save();
      ctx.translate(0, 1.3);
      ctx.lineWidth = 1.4 + age * 1.9;
      ctx.strokeStyle = `rgba(77, 131, 151, ${opacity * .42})`;
      ctx.stroke(path);
      ctx.translate(0, -1.3);
      ctx.lineWidth = 1.05;
      ctx.strokeStyle = `rgba(131, 188, 202, ${opacity})`;
      ctx.stroke(path);
      ctx.translate(0, -1.1);
      ctx.strokeStyle = `rgba(255, 255, 250, ${opacity * .85})`;
      ctx.stroke(path);
      ctx.restore();
    }
  }

  function measureTokens() {
    if (!isOpen) return;
    let layoutChanged = !lines.length;
    for (const token of tokenList) {
      const halfWidth = token.el.offsetWidth / 2;
      let cx = halfWidth;
      let cy = token.el.offsetHeight / 2;
      // Layout offsets ignore both the opening panel's rotation and token
      // transforms, and retain document coordinates inside the scroll box.
      for (let node = token.el; node && node !== stage; node = node.offsetParent) {
        cx += node.offsetLeft;
        cy += node.offsetTop;
      }
      layoutChanged ||= Math.abs(token.cx - cx) > .9 || Math.abs(token.cy - cy) > .9 ||
        Math.abs(token.halfWidth - halfWidth) > .35;
      Object.assign(token, { cx, cy, halfWidth });
    }
    if (!layoutChanged) return;
    resetText();
    lines = [];
    for (const token of [...tokenList].sort((a, b) => a.cy - b.cy || a.cx - b.cx)) {
      const last = lines.at(-1);
      if (last && Math.abs(token.cy - last.y) < 4) last.tokens.push(token);
      else lines.push({
        y: token.cy,
        height: parseFloat(getComputedStyle(token.el).lineHeight) || 26,
        tokens: [token],
      });
    }
    for (const line of lines) {
      line.tokens.sort((a, b) => a.cx - b.cx);
      line.maxHalfWidth = line.tokens.reduce((max, token) => Math.max(max, token.halfWidth), 0);
    }
  }

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    stageWidth = stage.clientWidth;
    stageHeight = stage.clientHeight;
    const width = Math.max(1, Math.floor(stageWidth * dpr));
    const height = Math.max(1, Math.floor(stageHeight * dpr));
    if (rippleCanvas.width !== width || rippleCanvas.height !== height) {
      rippleCanvas.width = width;
      rippleCanvas.height = height;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    measureTokens();
  }

  const resizeObserver = new ResizeObserver(() => {
    if (isOpen) resizeCanvas();
  });
  resizeObserver.observe(stage);
  resizeObserver.observe(enBlock);
  resizeObserver.observe(zhBlock);
  document.fonts?.addEventListener("loadingdone", measureTokens);

  function scheduleFrame() {
    if (isOpen && rafId === null) rafId = requestAnimationFrame(tick);
  }

  function onPointerMove(clientX, clientY, now) {
    scheduleFrame();
    const rect = stage.getBoundingClientRect();
    const scale = rect.width / stage.offsetWidth || 1;
    targetX = (clientX - rect.left) / scale + (touchDrag?.center || 0);
    targetY = (clientY - rect.top) / scale + (touchDrag?.waterline || 0);
    if (!pointerInside) {
      pointerInside = true;
      boatX = targetX;
      boatY = targetY;
      lastBoat = null;
      motionAnchor = null;
      recordMotion(now);
      boatEl.classList.add("is-visible");
      pulse(now, true);
    }
  }

  stage.addEventListener("pointermove", event => {
    if (event.pointerType === "touch" && touchDrag?.id !== event.pointerId) return;
    const now = performance.now();
    onPointerMove(event.clientX, event.clientY, now);
    pulse(now);
  });

  stage.addEventListener("pointerdown", event => {
    const now = performance.now();
    if (event.pointerType === "touch" && boatEl.contains(event.target)) {
      const rect = stage.getBoundingClientRect();
      const scale = rect.width / stage.offsetWidth || 1;
      touchDrag = {
        id: event.pointerId,
        center: boatX - (event.clientX - rect.left) / scale,
        waterline: boatY - (event.clientY - rect.top) / scale,
      };
      stage.setPointerCapture(event.pointerId);
    }
    onPointerMove(event.clientX, event.clientY, now);
    pulse(now, true);
  });

  function leaveStage() {
    pointerInside = false;
    lastBoat = motionAnchor = null;
    touchDrag = null;
    recordMotion(performance.now());
    boatEl.classList.remove("is-visible");
  }
  stage.addEventListener("pointerleave", event => {
    if (event.pointerType !== "touch") leaveStage();
  });
  stage.addEventListener("pointercancel", event => {
    if (event.pointerType !== "touch" || touchDrag?.id === event.pointerId) leaveStage();
  });
  stage.addEventListener("lostpointercapture", event => {
    if (touchDrag?.id === event.pointerId) touchDrag = null;
  });

  window.addEventListener("resize", () => {
    if (isOpen) resizeCanvas();
  });

  function tick(now) {
    rafId = null;
    if (!isOpen) return;
    const started = measureFrame ? performance.now() : 0;
    if (paintedRipples) ctx.clearRect(0, 0, stageWidth, stageHeight);
    paintedRipples = false;

    const dx = targetX - boatX;
    const dy = targetY - boatY;
    const anchorEase = Math.hypot(dx, dy) > 18 ? 0.62 : 0.36;
    boatX += dx * anchorEase;
    boatY += dy * anchorEase;

    const tiltTarget = Math.max(-13, Math.min(13, dx * 0.42));
    boatAngle += (tiltTarget - boatAngle) * 0.16;

    if (pointerInside) {
      boatEl.style.transform = `translate3d(${boatX - 36}px, ${boatY - 47}px, 0) rotate(${boatAngle.toFixed(2)}deg)`;

      // 航行时船尾微微生出 V 形水痕
      if (Math.hypot(dx, dy) > 1.5) {
        paintedRipples = true;
        const dir = dx >= 0 ? -1 : 1;
        ctx.save();
        ctx.strokeStyle = "rgba(128, 188, 208, 0.26)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(boatX + dir * 16, boatY);
        ctx.quadraticCurveTo(boatX + dir * 34, boatY - 8, boatX + dir * 44, boatY - 9);
        ctx.moveTo(boatX + dir * 16, boatY + 2);
        ctx.quadraticCurveTo(boatX + dir * 34, boatY + 10, boatX + dir * 44, boatY + 10);
        ctx.stroke();
        ctx.restore();
      }
    }

    for (let i = ripples.length - 1; i >= 0; i--) {
      const ring = ripples[i];
      if (now-ring.born > (ring.strong?2750:1880)) ripples.splice(i,1);
      else {
        paintRipple(ring, now);
        paintedRipples = true;
      }
    }

    currentBoat.x = boatX;
    currentBoat.y = boatY + scrollBody.scrollTop;
    updateText(now, lastBoat, currentBoat, Math.min(60, now - (lastFrame || now - 17)));
    previousBoat.x = currentBoat.x;
    previousBoat.y = currentBoat.y;
    lastBoat = pointerInside ? previousBoat : null;
    lastFrame = now;
    if (measureFrame) measureFrame(started, performance.now());

    if (pointerInside || ripples.length || wakes.size || fadingWaves.length || displaced.size || paintedRipples) scheduleFrame();
  }

  function open() {
    if (isOpen) return;
    isOpen = true;
    lastFrame = 0;
    scrollBody.scrollTop = 0;
    rafId = requestAnimationFrame(() => {
      rafId = null;
      if (!isOpen) return;
      resizeCanvas();
      // 打开时默认让小船静静浮在正上方优雅文字水面处（也可随鼠标立刻游走）
      pointerInside = true;
      targetX = stage.clientWidth * 0.5;
      targetY = Math.min(110, stage.clientHeight * 0.24);
      boatX = targetX;
      boatY = targetY;
      boatEl.classList.add("is-visible");
      recordMotion(performance.now());
      pulse(performance.now(), true);
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(tick);
    });
  }

  let hiddenAt;
  document.addEventListener("visibilitychange", () => {
    const now = performance.now();
    if (document.hidden) {
      hiddenAt = now;
      return;
    }
    if (!isOpen || hiddenAt === undefined) return;
    const pause = now - hiddenAt;
    hiddenAt = undefined;
    lastFrame = 0;
    lastMotion += pause;
    lastRipple += pause;
    for (const ring of ripples) ring.born += pause;
    for (const wake of wakes.values()) {
      wake.arrival += pause;
      wake.touched += pause;
    }
    if (activeWave) activeWave.start += pause;
    for (const wave of fadingWaves) {
      wave.start += pause;
      wave.leftAt += pause;
    }
  });

  function close() {
    isOpen = false;
    pointerInside = false;
    touchDrag = null;
    ripples.length = 0;
    lastRipple = -Infinity;
    if (paintedRipples) ctx.clearRect(0, 0, stageWidth, stageHeight);
    paintedRipples = false;
    boatEl.classList.remove("is-visible");
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    resetText();
  }

  return { open, close };
}
