/* Independent image-to-particle portrait engine.
   Source: images/saniya-ascii.png
   No eye-blink animation. Particles fall from above and assemble into the portrait. */
(() => {
  "use strict";

  const stage = document.getElementById("portraitStage");
  const canvas = document.getElementById("asciiCanvas");
  if (!stage || !canvas || canvas.dataset.portraitInitialized === "true") return;
  canvas.dataset.portraitInitialized = "true";

  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) {
    console.error("Portrait canvas is not supported by this browser.");
    return;
  }

  const SOURCE_IMAGE = "images/saniya-ascii.png";
  const FALL_TIME = 1800;
  const FALL_TOTAL = 2900 + FALL_TIME;
  const RAMP = ".,:;-=+*x#%&@"; // sparse (dark) to dense (bright)
  const section = document.getElementById("portrait");
  const status = document.getElementById("portraitStatus");
  const pointer = { x: -1000, y: -1000, active: false };
  const particles = [];
  const image = new Image();

  let width = 0;
  let height = 0;
  let fontSize = 8;
  let lastTime = 0;
  let animationFrame = 0;
  let isReady = false;
  let resizeTimer = 0;
  let startTime = 0;

  const isVisible = () => section.classList.contains("is-active") && !document.hidden;

  // The portrait is drawn inside the free slot between the phrases and the shayari.
  function portraitBounds(imgWidth, imgHeight) {
    const slot = document.getElementById("portraitSlot");
    const maxW = Math.min(width - 16, 1100);
    const maxH = slot.offsetHeight;
    const scale = Math.min(maxW / imgWidth, maxH / imgHeight);
    const w = imgWidth * scale;
    const h = imgHeight * scale;
    return { w, h, x: (width - w) / 2, y: slot.offsetTop + (maxH - h) / 2 };
  }

  function resizeCanvas() {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (!w || !h) return false;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = w;
    height = h;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return true;
  }

  // One character per grid cell, keeping the picture's proportions.
  function buildParticles(fall) {
    if (!image.naturalWidth || !width) return;
    const bounds = portraitBounds(image.naturalWidth, image.naturalHeight);
    const cellW = Math.max(width <= 800 ? 2.4 : 3.6, bounds.w / 230);
    const cellH = cellW * 1.4;
    const cols = Math.max(1, Math.round(bounds.w / cellW));
    const rows = Math.max(1, Math.round(bounds.h / cellH));
    fontSize = cellH * 1.05;

    const sample = document.createElement("canvas");
    sample.width = cols;
    sample.height = rows;
    const sampleCtx = sample.getContext("2d", { willReadFrequently: true });
    sampleCtx.imageSmoothingQuality = "high";
    sampleCtx.drawImage(image, 0, 0, cols, rows);

    let pixels;
    try {
      pixels = sampleCtx.getImageData(0, 0, cols, rows).data;
    } catch (error) {
      console.error("The browser blocked reading the portrait image.", error);
      status.textContent = "Portrait ke liye site ko Live Server se kholein (double-click se nahi).";
      return;
    }

    const cells = [];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const i = (row * cols + col) * 4;
        if (pixels[i + 3] < 30) continue;
        const light = (pixels[i] * 0.299 + pixels[i + 1] * 0.587 + pixels[i + 2] * 0.114) / 255;
        cells.push({ col, row, light });
      }
    }
    if (!cells.length) return;

    const lights = new Float32Array(cols * rows).fill(-1);
    cells.forEach(c => { lights[c.row * cols + c.col] = c.light; });
    const R = Math.max(3, Math.round(cols / 40));
    for (const c of cells) {
      let sum = 0, count = 0;
      for (let y = Math.max(0, c.row - R); y <= Math.min(rows - 1, c.row + R); y++) {
        for (let x = Math.max(0, c.col - R); x <= Math.min(cols - 1, c.col + R); x++) {
          const l = lights[y * cols + x];
          if (l >= 0) { sum += l; count++; }
        }
      }
      c.light += (c.light - sum / count) * 1.3;
    }

    // Stretch contrast so dull or dark photos still show facial detail.
    const sorted = cells.map(c => c.light).sort((a, b) => a - b);
    const low = sorted[Math.floor(sorted.length * 0.02)];
    const range = Math.max(0.05, sorted[Math.floor(sorted.length * 0.98)] - low);

    // A rebuild during the fall (resize, late font) must not snap the picture into place.
    const falling = fall || performance.now() - startTime < FALL_TOTAL;
    particles.length = 0;
    for (const cell of cells) {
      const v = Math.pow(Math.min(1, Math.max(0, (cell.light - low) / range)), 1.7);
      if (v < 0.04) continue;
      const tx = bounds.x + (cell.col + 0.5) * (bounds.w / cols);
      const ty = bounds.y + (cell.row + 0.5) * (bounds.h / rows);
      const grey = Math.round(40 + v * 215);
      const startX = tx + (Math.random() - 0.5) * 90;
      const startY = -20 - Math.random() * height * 0.4;
      particles.push({
        x: falling ? startX : tx, y: falling ? startY : ty, startX, startY,
        vx: 0, vy: 0, tx, ty, falling,
        colour: `rgb(${grey},${grey},${grey})`,
        glyph: RAMP[Math.min(RAMP.length - 1, Math.floor(v * RAMP.length))],
        // Lower rows land first, so the picture builds up from the bottom.
        delay: (1 - cell.row / rows) * 2200 + Math.random() * 700
      });
    }
    isReady = particles.length > 0;
    status.textContent = "Har zarre mein tumhara aks…";
    if (fall) startTime = performance.now();
    startAnimation();
  }

  function moveParticle(p, dt) {
    if (pointer.active) {
      const px = p.x - pointer.x;
      const py = p.y - pointer.y;
      const distance = Math.hypot(px, py);
      const radius = width <= 800 ? 60 : 90;
      if (distance < radius && distance > 0.1) {
        const force = (1 - distance / radius) * 4;
        p.vx += (px / distance) * force * dt;
        p.vy += (py / distance) * force * dt;
      }
    }
    const damping = Math.pow(0.8, dt);
    p.vx = (p.vx + (p.tx - p.x) * 0.06 * dt) * damping;
    p.vy = (p.vy + (p.ty - p.y) * 0.06 * dt) * damping;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }

  function render(now) {
    animationFrame = 0;
    if (!isVisible() || !isReady) return;
    const dt = Math.min(2, Math.max(0.5, (now - lastTime) / 16.67 || 1));
    lastTime = now;
    let moving = pointer.active;

    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, width, height);
    ctx.font = `bold ${fontSize}px "Courier New", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const p of particles) {
      if (p.falling) {
        const t = (now - startTime - p.delay) / FALL_TIME;
        if (t < 1) {
          moving = true;
          if (t <= 0) continue;
          p.x = p.startX + (p.tx - p.startX) * t;
          p.y = p.startY + (p.ty - p.startY) * t * t * (2 - t); // gathers speed, then settles
        } else {
          p.falling = false;
          p.x = p.tx;
          p.y = p.ty;
        }
      } else {
        moveParticle(p, dt);
      }
      if (Math.abs(p.tx - p.x) > 0.3 || Math.abs(p.ty - p.y) > 0.3) moving = true;
      ctx.fillStyle = p.colour;
      ctx.fillText(p.glyph, p.x, p.y);
    }
    // Stop redrawing once the portrait has settled (saves battery).
    if (moving) animationFrame = window.requestAnimationFrame(render);
  }

  function startAnimation() {
    if (animationFrame || !isReady || !isVisible()) return;
    lastTime = performance.now();
    animationFrame = window.requestAnimationFrame(render);
  }

  function stopAnimation() {
    window.cancelAnimationFrame(animationFrame);
    animationFrame = 0;
  }

  // Rebuild only when the stage size really changed; mobile address bars fire many small resizes.
  function refresh(fall) {
    if (!isVisible()) { stopAnimation(); return; }
    const changed = stage.clientWidth !== width || Math.abs(stage.clientHeight - height) > 90;
    if (fall || changed) {
      if (resizeCanvas()) buildParticles(fall);
    } else {
      startAnimation();
    }
  }

  function setPointer(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
    pointer.active = true;
  }
  function movePointer(event) { setPointer(event); startAnimation(); }
  const releasePointer = () => { pointer.active = false; startAnimation(); };
  canvas.addEventListener("pointermove", movePointer, { passive: true });
  canvas.addEventListener("pointerdown", movePointer, { passive: true });
  ["pointerleave", "pointerup", "pointercancel"].forEach(type =>
    canvas.addEventListener(type, releasePointer, { passive: true }));

  image.onload = () => refresh(true);
  image.onerror = () => {
    console.error(`Portrait image not found: ${SOURCE_IMAGE}. Check the filename and images folder.`);
    status.textContent = "Portrait image nahi mili — images/saniya-ascii.png ka naam check karein.";
  };
  image.src = SOURCE_IMAGE;

  window.addEventListener("resize", () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => refresh(false), 160);
  }, { passive: true });
  window.addEventListener("storysectionchange", () => {
    if (image.complete) refresh(true);
  });
  document.addEventListener("visibilitychange", () => refresh(false));
  if (document.fonts) document.fonts.ready.then(() => { if (isReady && isVisible()) buildParticles(false); });
})();
