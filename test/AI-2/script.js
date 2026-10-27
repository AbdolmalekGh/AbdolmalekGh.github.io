/* PERSONAL LAB — nine small, live simulations.
   The simulations are deliberately implemented with plain JavaScript and Canvas.
   Each renderer is an experiment model, not a substitute for a scientific package. */
(() => {
  "use strict";

  const site = document.querySelector(".site");
  const canvas = document.querySelector("#world-canvas");
  if (!site || !canvas) return;

  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) return;

  const themeSwitch = document.querySelector("#theme-switch");
  const worldRadios = {
    math: document.querySelector("#world-math"),
    physics: document.querySelector("#world-physics"),
    computer: document.querySelector("#world-computer")
  };
  const optionsHost = document.querySelector("#simulation-options");
  const titleHost = document.querySelector("#simulation-title");
  const descriptionHost = document.querySelector("#simulation-description");
  const pauseButton = document.querySelector("#simulation-pause");
  const resetButton = document.querySelector("#simulation-reset");
  const renderMode = document.querySelector("#render-mode");
  const statusHost = document.querySelector("#simulation-status");

  const simulations = {
    math: [
      { id: "ulam", name: "Ulam Spiral", short: "01 / ULAM SPIRAL", description: "Prime numbers revealed on an expanding integer spiral. Each dot is calculated; brighter dots are prime numbers." },
      { id: "mandelbrot", name: "Mandelbrot Zoom", short: "02 / MANDELBROT", description: "A JavaScript escape-time calculation of the Mandelbrot set. The view gradually zooms toward its intricate boundary." },
      { id: "waves", name: "Wave Interference", short: "03 / WAVE FIELD", description: "Two sinusoidal sources overlap. The changing brightness represents constructive and destructive interference." }
    ],
    physics: [
      { id: "orbits", name: "Orbital Motion", short: "01 / ORBITAL MOTION", description: "A simplified Kepler-like orbital model with moving bodies and fading trails; it is an illustrative orbit, not a full n-body solver." },
      { id: "field", name: "Electric Field", short: "02 / ELECTRIC FIELD", description: "Vector arrows are calculated from two point charges using the inverse-square electric-field model." },
      { id: "pendulum", name: "Double Pendulum", short: "03 / DOUBLE PENDULUM", description: "A numerical double-pendulum model updates angular motion and traces the second bob's path." }
    ],
    computer: [
      { id: "maze", name: "BFS Maze Solver", short: "01 / BREADTH-FIRST SEARCH", description: "Breadth-first search explores an ASCII maze and reconstructs a shortest path from S to E." },
      { id: "sort", name: "Sorting Visualizer", short: "02 / BUBBLE SORT", description: "Bubble sort compares and swaps an array in real time. The text bars are generated from the current array state." },
      { id: "torus", name: "ASCII 3D Torus", short: "03 / ASCII 3D", description: "A rotating 3D torus is projected into a character grid using depth and lighting calculations." }
    ]
  };

  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let currentWorld = "math";
  let currentSim = "ulam";
  let currentState = {};
  let elapsed = 0;
  let previousTime = 0;
  let frameCount = 0;
  let running = !reducedMotion;
  let rafId = 0;
  let mandelbrotCanvas = null;
  let mandelbrotLastUpdate = -Infinity;
  let mandelbrotZoom = 1;
  let themeColors = {};

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const randomBetween = (min, max) => min + Math.random() * (max - min);

  function readThemeColors() {
    const styles = getComputedStyle(site);
    themeColors = {
      accent: styles.getPropertyValue("--accent").trim() || "#a6c9b1",
      muted: styles.getPropertyValue("--muted").trim() || "#9ba79e",
      faint: styles.getPropertyValue("--faint").trim() || "#68766e",
      line: styles.getPropertyValue("--line").trim() || "rgba(190,211,197,.15)",
      text: styles.getPropertyValue("--text").trim() || "#e8ece5",
      isLight: themeSwitch?.checked ?? false
    };
  }

  function hexToRgb(color) {
    const match = color.match(/^#([\da-f]{3}|[\da-f]{6})$/i);
    if (match) {
      let hex = match[1];
      if (hex.length === 3) hex = hex.split("").map((part) => part + part).join("");
      return { r: parseInt(hex.slice(0, 2), 16), g: parseInt(hex.slice(2, 4), 16), b: parseInt(hex.slice(4, 6), 16) };
    }
    const rgb = color.match(/[\d.]+/g);
    return rgb?.length >= 3
      ? { r: Number(rgb[0]), g: Number(rgb[1]), b: Number(rgb[2]) }
      : { r: 166, g: 201, b: 177 };
  }

  function accentRgba(alpha) {
    const { r, g, b } = hexToRgb(themeColors.accent);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    readThemeColors();
    if (currentSim === "ulam") prepareUlam();
    if (currentSim === "mandelbrot") prepareMandelbrot(true);
    if (currentSim === "maze") prepareMaze();
    if (currentSim === "sort") prepareSort();
  }

  function describeSimulation(id) {
    return Object.values(simulations).flat().find((item) => item.id === id);
  }

  function createSimulationButtons() {
    if (!optionsHost) return;
    optionsHost.replaceChildren();
    const entries = simulations[currentWorld];
    for (const item of entries) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "simulation-option";
      button.dataset.simulation = item.id;
      button.textContent = item.name;
      button.setAttribute("aria-pressed", String(item.id === currentSim));
      button.addEventListener("click", () => activateSimulation(item.id));
      optionsHost.append(button);
    }
  }

  function updateSimulationInfo() {
    const item = describeSimulation(currentSim);
    if (titleHost) titleHost.textContent = item?.name ?? "Live simulation";
    if (descriptionHost) descriptionHost.textContent = item?.description ?? "A live JavaScript experiment.";
    if (statusHost) statusHost.textContent = running ? "RUNNING" : "PAUSED";
    if (renderMode) renderMode.textContent = "JAVASCRIPT / CANVAS";
    optionsHost?.querySelectorAll(".simulation-option").forEach((button) => {
      const selected = button.dataset.simulation === currentSim;
      button.setAttribute("aria-pressed", String(selected));
    });
    if (pauseButton) {
      pauseButton.textContent = running ? "Pause" : "Resume";
      pauseButton.setAttribute("aria-pressed", String(!running));
    }
  }

  function activateWorld(world) {
    currentWorld = world;
    currentSim = simulations[world][0].id;
    elapsed = 0;
    frameCount = 0;
    running = !reducedMotion;
    createSimulationButtons();
    resetSimulation();
    updateSimulationInfo();
  }

  function activateSimulation(id) {
    const matchingWorld = Object.keys(simulations).find((world) => simulations[world].some((item) => item.id === id));
    if (!matchingWorld) return;
    if (matchingWorld !== currentWorld) {
      currentWorld = matchingWorld;
      worldRadios[matchingWorld].checked = true;
      createSimulationButtons();
    }
    currentSim = id;
    elapsed = 0;
    frameCount = 0;
    running = !reducedMotion;
    resetSimulation();
    updateSimulationInfo();
  }

  function resetSimulation() {
    currentState = {};
    mandelbrotCanvas = null;
    mandelbrotLastUpdate = -Infinity;
    mandelbrotZoom = 1;
    switch (currentSim) {
      case "ulam": prepareUlam(); break;
      case "mandelbrot": prepareMandelbrot(true); break;
      case "waves": break;
      case "orbits": prepareOrbits(); break;
      case "field": break;
      case "pendulum": preparePendulum(); break;
      case "maze": prepareMaze(); break;
      case "sort": prepareSort(); break;
      case "torus": break;
    }
    if (currentSim === "mandelbrot") mandelbrotLastUpdate = elapsed;
    updateSimulationInfo();
    drawCurrent(0);
  }

  // ── Mathematics 01: Ulam spiral ──────────────────────────────────────────
  function isPrime(n) {
    if (n < 2) return false;
    if (n === 2) return true;
    if (n % 2 === 0) return false;
    for (let d = 3; d * d <= n; d += 2) if (n % d === 0) return false;
    return true;
  }

  function generateSpiral(count) {
    const points = [{ x: 0, y: 0, n: 1, prime: false }];
    let x = 0, y = 0, n = 1, step = 1;
    const walk = (dx, dy, amount) => {
      for (let i = 0; i < amount && points.length < count; i++) {
        x += dx; y += dy; n++;
        points.push({ x, y, n, prime: isPrime(n) });
      }
    };
    while (points.length < count) {
      walk(1, 0, step);
      walk(0, 1, step);
      step++;
      walk(-1, 0, step);
      walk(0, -1, step);
      step++;
    }
    return points;
  }

  function prepareUlam() {
    const stepSize = clamp(width / 190, 4.1, 6.8);
    const count = clamp(Math.floor((width * height) / 155), 1200, 6500);
    currentState = { points: generateSpiral(count), stepSize, revealed: 12 };
  }

  function drawUlam(dt) {
    const state = currentState;
    if (!state.points) prepareUlam();
    state.revealed = Math.min(state.points.length, state.revealed + dt * 95);
    const centerX = width * 0.73;
    const centerY = height * 0.43;
    ctx.save();
    ctx.translate(centerX, centerY);
    const count = Math.floor(state.revealed);
    for (let i = 0; i < count; i++) {
      const point = state.points[i];
      const x = point.x * state.stepSize;
      const y = -point.y * state.stepSize;
      if (Math.abs(x) > width * 0.48 || Math.abs(y) > height * 0.47) continue;
      ctx.globalAlpha = point.prime ? 0.78 : 0.11;
      ctx.fillStyle = point.prime ? themeColors.accent : themeColors.muted;
      const radius = point.prime ? 1.45 : 0.75;
      ctx.fillRect(x - radius / 2, y - radius / 2, radius, radius);
    }
    ctx.restore();
    ctx.globalAlpha = 0.66;
    ctx.fillStyle = themeColors.accent;
    ctx.font = "10px monospace";
    ctx.fillText(`INTEGER SPIRAL / N = ${Math.floor(state.revealed).toString().padStart(4, "0")}`, Math.max(18, width * 0.53), height * 0.78);
    ctx.globalAlpha = 1;
  }

  // ── Mathematics 02: Mandelbrot set ───────────────────────────────────────
  function prepareMandelbrot(force) {
    if (!force && mandelbrotCanvas) return;
    const targetWidth = Math.round(clamp(width / 4.3, 150, 310));
    const targetHeight = Math.round(targetWidth * height / Math.max(1, width));
    const surface = document.createElement("canvas");
    surface.width = targetWidth;
    surface.height = targetHeight;
    const image = ctx.createImageData(targetWidth, targetHeight);
    const accent = hexToRgb(themeColors.accent);
    const maxIter = Math.round(clamp(52 + Math.log2(mandelbrotZoom + 1) * 9, 52, 105));
    const aspect = targetWidth / Math.max(1, targetHeight);
    const realSpan = 3.45 / mandelbrotZoom;
    const imagSpan = realSpan / Math.max(0.1, aspect);
    const centerRe = -0.52 + 0.08 * Math.sin(Math.log(mandelbrotZoom + 1) * 0.7);
    const centerIm = 0.0;

    for (let py = 0; py < targetHeight; py++) {
      const ci = centerIm + (py / targetHeight - 0.5) * imagSpan;
      for (let px = 0; px < targetWidth; px++) {
        const cr = centerRe + (px / targetWidth - 0.5) * realSpan;
        let zr = 0, zi = 0, iteration = 0;
        while (zr * zr + zi * zi <= 4 && iteration < maxIter) {
          const nextR = zr * zr - zi * zi + cr;
          zi = 2 * zr * zi + ci;
          zr = nextR;
          iteration++;
        }
        const offset = (py * targetWidth + px) * 4;
        if (iteration >= maxIter) {
          image.data[offset] = accent.r;
          image.data[offset + 1] = accent.g;
          image.data[offset + 2] = accent.b;
          image.data[offset + 3] = 74;
        } else {
          const brightness = iteration / maxIter;
          image.data[offset] = Math.round(accent.r * (0.18 + brightness * 0.52));
          image.data[offset + 1] = Math.round(accent.g * (0.18 + brightness * 0.52));
          image.data[offset + 2] = Math.round(accent.b * (0.18 + brightness * 0.52));
          image.data[offset + 3] = Math.round(8 + brightness * 45);
        }
      }
    }
    surface.getContext("2d").putImageData(image, 0, 0);
    mandelbrotCanvas = surface;
    mandelbrotLastUpdate = elapsed;
  }

  function drawMandelbrot(dt) {
    // Recompute occasionally, not every frame: each pixel runs an escape-time loop.
    if (!mandelbrotCanvas) prepareMandelbrot(true);
    if (elapsed - mandelbrotLastUpdate > 4.2) {
      mandelbrotZoom = mandelbrotZoom > 90 ? 1 : mandelbrotZoom * 1.42;
      prepareMandelbrot(true);
    }
    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(mandelbrotCanvas, 0, 0, width, height);
    ctx.restore();
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = themeColors.accent;
    ctx.font = "10px monospace";
    ctx.fillText(`MANDELBROT / ZOOM ${mandelbrotZoom.toFixed(2)}×`, Math.max(18, width * 0.57), height * 0.78);
    ctx.globalAlpha = 1;
  }

  // ── Mathematics 03: two-source wave interference ─────────────────────────
  function drawWaveInterference() {
    const x1 = width * 0.65, y1 = height * 0.39;
    const x2 = width * 0.83, y2 = height * 0.39;
    const spacing = width < 600 ? 10 : 8;
    const k = 0.052;
    const phase = elapsed * 2.1;
    for (let y = 80; y < height * 0.82; y += spacing) {
      for (let x = width * 0.43; x < width - 12; x += spacing) {
        const r1 = Math.hypot(x - x1, y - y1);
        const r2 = Math.hypot(x - x2, y - y2);
        const amplitude = Math.sin(k * r1 - phase) + Math.sin(k * r2 - phase);
        const intensity = Math.abs(amplitude) / 2;
        if (intensity < 0.34) continue;
        ctx.globalAlpha = 0.08 + intensity * 0.3;
        ctx.fillStyle = amplitude > 0 ? themeColors.accent : themeColors.muted;
        const radius = 0.65 + intensity * 1.1;
        ctx.fillRect(x - radius / 2, y - radius / 2, radius, radius);
      }
    }
    for (const [sx, sy] of [[x1, y1], [x2, y2]]) {
      ctx.globalAlpha = 0.21;
      ctx.strokeStyle = themeColors.accent;
      ctx.lineWidth = 1;
      for (let ring = 0; ring < 5; ring++) {
        const radius = ((elapsed * 30 + ring * 46) % 230) + 8;
        ctx.beginPath(); ctx.arc(sx, sy, radius, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.globalAlpha = 0.86;
      ctx.fillStyle = themeColors.accent;
      ctx.beginPath(); ctx.arc(sx, sy, 3.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = themeColors.accent;
    ctx.font = "10px monospace";
    ctx.fillText("u(x,y,t) = sin(kr₁ − ωt) + sin(kr₂ − ωt)", Math.max(18, width * 0.48), height * 0.78);
    ctx.globalAlpha = 1;
  }

  // ── Physics 01: illustrative orbital motion ───────────────────────────────
  function prepareOrbits() {
    currentState = {
      bodies: [
        { a: Math.min(width * 0.15, 175), b: 70, speed: 0.65, angle: 0.3, trail: [], radius: 3.2 },
        { a: Math.min(width * 0.22, 250), b: 125, speed: 0.36, angle: 2.1, trail: [], radius: 4.1 },
        { a: Math.min(width * 0.28, 325), b: 178, speed: 0.22, angle: 4.0, trail: [], radius: 4.8 }
      ]
    };
  }

  function drawOrbits(dt) {
    const state = currentState;
    if (!state.bodies) prepareOrbits();
    const cx = width * 0.77;
    const cy = height * 0.41;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = accentRgba(0.25);
    ctx.lineWidth = 1;
    for (const body of state.bodies) {
      ctx.beginPath(); ctx.ellipse(0, 0, body.a, body.b, -0.18, 0, Math.PI * 2); ctx.stroke();
      body.angle += body.speed * dt;
      const x = body.a * Math.cos(body.angle);
      const y = body.b * Math.sin(body.angle);
      body.trail.push({ x, y });
      if (body.trail.length > 85) body.trail.shift();
      ctx.beginPath();
      body.trail.forEach((point, index) => {
        if (index === 0) ctx.moveTo(point.x, point.y); else ctx.lineTo(point.x, point.y);
      });
      ctx.strokeStyle = accentRgba(0.08 + state.bodies.indexOf(body) * 0.025);
      ctx.stroke();
      ctx.fillStyle = themeColors.accent;
      ctx.globalAlpha = 0.72;
      ctx.beginPath(); ctx.arc(x, y, body.radius, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 30);
    glow.addColorStop(0, "rgba(225, 211, 160, .85)");
    glow.addColorStop(1, "rgba(225, 211, 160, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = themeColors.text;
    ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 0.67;
    ctx.fillStyle = themeColors.accent;
    ctx.font = "10px monospace";
    ctx.fillText("ORBITAL MOTION / ILLUSTRATIVE MODEL", Math.max(18, width * 0.48), height * 0.78);
    ctx.globalAlpha = 1;
  }

  // ── Physics 02: electric field of a positive/negative charge pair ─────────
  function drawElectricField() {
    const positive = { x: width * 0.69, y: height * 0.42, q: 1 };
    const negative = { x: width * 0.86, y: height * 0.42, q: -1 };
    const spacing = width < 600 ? 34 : 29;
    const startX = Math.max(width * 0.4, 16);
    for (let y = 115; y < height * 0.78; y += spacing) {
      for (let x = startX; x < width - 18; x += spacing) {
        let ex = 0, ey = 0;
        for (const charge of [positive, negative]) {
          const dx = x - charge.x, dy = y - charge.y;
          const r2 = dx * dx + dy * dy + 90;
          const factor = charge.q / (r2 * Math.sqrt(r2));
          ex += dx * factor; ey += dy * factor;
        }
        const magnitude = Math.hypot(ex, ey);
        if (magnitude < 1e-8) continue;
        const ux = ex / magnitude, uy = ey / magnitude;
        const length = 5 + 6 * clamp(magnitude * 14000, 0, 1);
        ctx.globalAlpha = 0.14 + 0.32 * clamp(magnitude * 14000, 0, 1);
        ctx.strokeStyle = themeColors.accent;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x - ux * length * 0.5, y - uy * length * 0.5); ctx.lineTo(x + ux * length * 0.5, y + uy * length * 0.5); ctx.stroke();
        const head = 2.6;
        ctx.beginPath();
        ctx.moveTo(x + ux * length * 0.5, y + uy * length * 0.5);
        ctx.lineTo(x + ux * length * 0.5 - ux * head - uy * head * 0.7, y + uy * length * 0.5 - uy * head + ux * head * 0.7);
        ctx.moveTo(x + ux * length * 0.5, y + uy * length * 0.5);
        ctx.lineTo(x + ux * length * 0.5 - ux * head + uy * head * 0.7, y + uy * length * 0.5 - uy * head - ux * head * 0.7);
        ctx.stroke();
      }
    }
    for (const charge of [positive, negative]) {
      ctx.globalAlpha = 0.2;
      ctx.fillStyle = themeColors.accent;
      ctx.beginPath(); ctx.arc(charge.x, charge.y, 22, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.92;
      ctx.strokeStyle = themeColors.accent;
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.arc(charge.x, charge.y, 16, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = themeColors.text;
      ctx.font = "18px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(charge.q > 0 ? "+" : "−", charge.x, charge.y - 1);
    }
    ctx.textAlign = "start"; ctx.textBaseline = "alphabetic"; ctx.globalAlpha = 0.68;
    ctx.fillStyle = themeColors.accent; ctx.font = "10px monospace";
    ctx.fillText("E(r) ∝ q · r / |r|³", Math.max(18, width * 0.55), height * 0.78);
    ctx.globalAlpha = 1;
  }

  // ── Physics 03: numerically integrated double pendulum ────────────────────
  function preparePendulum() {
    currentState = { theta1: 2.15, omega1: 0, theta2: 1.25, omega2: 0, trail: [], accumulator: 0 };
  }

  function pendulumDerivative(s) {
    const m1 = 1, m2 = 1, l1 = Math.min(112, height * 0.145), l2 = Math.min(105, height * 0.135), g = 9.81;
    const { theta1: a1, omega1: w1, theta2: a2, omega2: w2 } = s;
    const difference = a1 - a2;
    const denominator = 2 * m1 + m2 - m2 * Math.cos(2 * difference);
    const alpha1 = (-g * (2 * m1 + m2) * Math.sin(a1)
      - m2 * g * Math.sin(a1 - 2 * a2)
      - 2 * Math.sin(difference) * m2 * (w2 * w2 * l2 + w1 * w1 * l1 * Math.cos(difference))) / (l1 * denominator);
    const alpha2 = (2 * Math.sin(difference) * (w1 * w1 * l1 * (m1 + m2)
      + g * (m1 + m2) * Math.cos(a1)
      + w2 * w2 * l2 * m2 * Math.cos(difference))) / (l2 * denominator);
    return { theta1: w1, omega1: alpha1, theta2: w2, omega2: alpha2 };
  }

  function addState(a, b, factor) {
    return { theta1: a.theta1 + b.theta1 * factor, omega1: a.omega1 + b.omega1 * factor, theta2: a.theta2 + b.theta2 * factor, omega2: a.omega2 + b.omega2 * factor };
  }

  function integratePendulum(s, dt) {
    const k1 = pendulumDerivative(s);
    const k2 = pendulumDerivative(addState(s, k1, dt / 2));
    const k3 = pendulumDerivative(addState(s, k2, dt / 2));
    const k4 = pendulumDerivative(addState(s, k3, dt));
    for (const key of ["theta1", "omega1", "theta2", "omega2"]) s[key] += dt / 6 * (k1[key] + 2 * k2[key] + 2 * k3[key] + k4[key]);
  }

  function drawPendulum(dt) {
    const s = currentState;
    if (typeof s.theta1 !== "number") preparePendulum();
    const l1 = Math.min(112, height * 0.145), l2 = Math.min(105, height * 0.135);
    const pivot = { x: width * 0.77, y: Math.max(125, height * 0.23) };
    if (dt > 0) {
      const substeps = Math.max(1, Math.ceil(dt / 0.007));
      for (let i = 0; i < substeps; i++) integratePendulum(s, dt / substeps);
    }
    const bob1 = { x: pivot.x + l1 * Math.sin(s.theta1), y: pivot.y + l1 * Math.cos(s.theta1) };
    const bob2 = { x: bob1.x + l2 * Math.sin(s.theta2), y: bob1.y + l2 * Math.cos(s.theta2) };
    s.trail.push(bob2);
    if (s.trail.length > 150) s.trail.shift();
    ctx.strokeStyle = accentRgba(0.22); ctx.lineWidth = 1;
    ctx.beginPath();
    s.trail.forEach((point, index) => { if (index === 0) ctx.moveTo(point.x, point.y); else ctx.lineTo(point.x, point.y); });
    ctx.stroke();
    ctx.strokeStyle = themeColors.muted; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(pivot.x, pivot.y); ctx.lineTo(bob1.x, bob1.y); ctx.lineTo(bob2.x, bob2.y); ctx.stroke();
    ctx.fillStyle = themeColors.text; ctx.beginPath(); ctx.arc(pivot.x, pivot.y, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = themeColors.accent; ctx.beginPath(); ctx.arc(bob1.x, bob1.y, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(bob2.x, bob2.y, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.68; ctx.fillStyle = themeColors.accent; ctx.font = "10px monospace";
    ctx.fillText("DOUBLE PENDULUM / RK4", Math.max(18, width * 0.55), height * 0.78); ctx.globalAlpha = 1;
  }

  // ── Computer science 01: breadth-first search in an ASCII maze ────────────
  function prepareMaze() {
    const cols = width < 440 ? 35 : 43;
    const rows = width < 440 ? 13 : 17;
    const grid = Array.from({ length: rows }, (_, y) => Array.from({ length: cols }, (_, x) => (x === 0 || y === 0 || x === cols - 1 || y === rows - 1) ? "#" : "."));
    const gaps = [2, rows - 3, 4, rows - 4, Math.floor(rows / 2), 3, rows - 3];
    let wallIndex = 0;
    for (let x = 6; x < cols - 3; x += 6) {
      const gap = gaps[wallIndex % gaps.length];
      for (let y = 1; y < rows - 1; y++) if (y !== gap) grid[y][x] = "#";
      wallIndex++;
    }
    grid[1][1] = "S";
    grid[rows - 2][cols - 2] = "E";
    const start = [1, 1], end = [cols - 2, rows - 2];
    const queue = [start];
    const parent = new Map([["1,1", null]]);
    const visited = new Set(["1,1"]);
    currentState = { grid, cols, rows, start, end, queue, queueIndex: 0, parent, visited, frontier: new Set(["1,1"]), path: new Set(), done: false, accumulator: 0 };
  }

  function stepMaze() {
    const s = currentState;
    if (s.done || !s.queue) return;
    const neighbors = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    for (let iteration = 0; iteration < 7 && s.queueIndex < s.queue.length; iteration++) {
      const [x, y] = s.queue[s.queueIndex++];
      const key = `${x},${y}`;
      s.frontier.delete(key);
      if (x === s.end[0] && y === s.end[1]) {
        let cursor = key;
        while (cursor) { s.path.add(cursor); cursor = s.parent.get(cursor); }
        s.done = true;
        return;
      }
      for (const [dx, dy] of neighbors) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || nx >= s.cols || ny < 0 || ny >= s.rows || s.grid[ny][nx] === "#") continue;
        const nextKey = `${nx},${ny}`;
        if (s.visited.has(nextKey)) continue;
        s.visited.add(nextKey); s.frontier.add(nextKey); s.parent.set(nextKey, key); s.queue.push([nx, ny]);
      }
    }
    if (s.queueIndex >= s.queue.length) s.done = true;
  }

  function drawMaze(dt) {
    const s = currentState;
    if (!s.grid) prepareMaze();
    if (dt > 0) { s.accumulator += dt; if (s.accumulator > 0.035) { stepMaze(); s.accumulator = 0; } }
    const fontSize = width < 440 ? 7.2 : 9.1;
    const lineHeight = fontSize * 1.35;
    ctx.font = `${fontSize}px "SFMono-Regular", Consolas, monospace`;
    ctx.textBaseline = "top";
    const widest = s.cols * fontSize * 0.62;
    const x0 = Math.max(10, width - widest - 20);
    const y0 = width < 440 ? 185 : 175;
    for (let y = 0; y < s.rows; y++) {
      let line = "";
      for (let x = 0; x < s.cols; x++) {
        const key = `${x},${y}`;
        const cell = s.grid[y][x];
        if (s.path.has(key) && cell !== "S" && cell !== "E") line += "*";
        else if (s.frontier.has(key) && cell !== "S" && cell !== "E") line += "o";
        else if (s.visited.has(key) && cell === ".") line += "·";
        else if (cell === ".") line += " ";
        else line += cell;
      }
      ctx.globalAlpha = 0.68;
      ctx.fillStyle = themeColors.muted; ctx.fillText(line, x0, y0 + y * lineHeight);
    }
    ctx.textBaseline = "alphabetic"; ctx.globalAlpha = 0.72; ctx.fillStyle = themeColors.accent; ctx.font = "10px monospace";
    ctx.fillText(`BFS / VISITED ${String(s.visited.size).padStart(3, "0")} / ${s.done ? "PATH FOUND" : "SEARCHING"}`, Math.max(15, width * 0.51), height * 0.78);
    ctx.globalAlpha = 1;
  }

  // ── Computer science 02: bubble-sort stepper ──────────────────────────────
  function prepareSort() {
    const values = Array.from({ length: width < 440 ? 13 : 20 }, () => 2 + Math.floor(Math.random() * 22));
    currentState = { values, i: 0, j: 0, comparing: [-1, -1], sortedFrom: values.length, accumulator: 0, swaps: 0, comparisons: 0 };
  }

  function stepSort() {
    const s = currentState;
    const n = s.values.length;
    if (s.i >= n - 1) {
      s.values = s.values.sort((a, b) => a - b);
      s.i = n - 1; s.j = 0; s.comparing = [-1, -1];
      return;
    }
    if (s.j >= n - s.i - 1) { s.i++; s.j = 0; s.sortedFrom = n - s.i; return; }
    const a = s.j, b = s.j + 1;
    s.comparing = [a, b]; s.comparisons++;
    if (s.values[a] > s.values[b]) {
      [s.values[a], s.values[b]] = [s.values[b], s.values[a]];
      s.swaps++;
    }
    s.j++;
  }

  function drawSort(dt) {
    const s = currentState;
    if (!s.values) prepareSort();
    if (dt > 0) {
      s.accumulator += dt;
      if (s.accumulator > 0.14) { stepSort(); s.accumulator = 0; }
    }
    const fontSize = width < 440 ? 8 : 10;
    const lineHeight = fontSize * 1.8;
    ctx.font = `${fontSize}px monospace`;
    ctx.textBaseline = "top";
    const x0 = Math.max(16, width * (width < 600 ? 0.49 : 0.59));
    const y0 = 174;
    s.values.forEach((value, index) => {
      const active = s.comparing.includes(index);
      const bar = "#".repeat(value);
      const text = `${String(index).padStart(2, "0")} | ${bar}`;
      ctx.globalAlpha = active ? 0.95 : index >= s.sortedFrom ? 0.68 : 0.36;
      ctx.fillStyle = active ? themeColors.accent : themeColors.muted;
      ctx.fillText(text, x0, y0 + index * lineHeight);
    });
    ctx.textBaseline = "alphabetic"; ctx.globalAlpha = 0.72; ctx.fillStyle = themeColors.accent; ctx.font = "10px monospace";
    ctx.fillText(`BUBBLE SORT / CMP ${s.comparisons} / SWAP ${s.swaps}`, Math.max(15, width * 0.51), height * 0.78);
    ctx.globalAlpha = 1;
  }

  // ── Computer science 03: rotating 3D torus rendered as ASCII characters ───
  function drawAsciiTorus() {
    const fontSize = width < 440 ? 6.4 : 8.8;
    const lineHeight = fontSize * 1.18;
    const charWidth = fontSize * 0.62;
    const cols = Math.floor(clamp((width * 0.87) / charWidth, 34, 82));
    const rows = Math.floor(clamp(height * 0.43 / lineHeight, 17, 29));
    const chars = new Array(cols * rows).fill(" ");
    const zBuffer = new Float32Array(cols * rows);
    zBuffer.fill(0);
    const A = elapsed * 0.72;
    const B = elapsed * 0.43;
    const cA = Math.cos(A), sA = Math.sin(A), cB = Math.cos(B), sB = Math.sin(B);
    const shades = " .,-~:;=!*#$@";
    const R1 = 1.0, R2 = 2.0, K2 = 5.0;
    const K1 = cols * 2.25;
    for (let theta = 0; theta < Math.PI * 2; theta += 0.075) {
      const cT = Math.cos(theta), sT = Math.sin(theta);
      for (let phi = 0; phi < Math.PI * 2; phi += 0.025) {
        const cP = Math.cos(phi), sP = Math.sin(phi);
        const circleX = R2 + R1 * cT;
        const circleY = R1 * sT;
        const x = circleX * (cB * cP + sA * sB * sP) - circleY * cA * sB;
        const y = circleX * (sB * cP - sA * cB * sP) + circleY * cA * cB;
        const z = K2 + cA * circleX * sP + circleY * sA;
        const inverseZ = 1 / z;
        const xp = Math.floor(cols / 2 + K1 * inverseZ * x);
        const yp = Math.floor(rows / 2 - K1 * inverseZ * y * 0.48);
        const index = xp + cols * yp;
        const luminance = cP * cT * sB - cA * cT * sP - sA * sT + cB * (cA * sT - cT * sA * sP);
        if (xp >= 0 && xp < cols && yp >= 0 && yp < rows && inverseZ > zBuffer[index] && luminance > 0) {
          zBuffer[index] = inverseZ;
          chars[index] = shades[Math.floor(luminance * (shades.length - 1))] || ".";
        }
      }
    }
    const blockWidth = cols * charWidth;
    const x0 = Math.max(8, width - blockWidth - 10);
    const y0 = Math.max(115, height * 0.18);
    ctx.font = `${fontSize}px "SFMono-Regular", Consolas, monospace`;
    ctx.textBaseline = "top";
    ctx.fillStyle = themeColors.accent;
    ctx.globalAlpha = 0.7;
    for (let row = 0; row < rows; row++) {
      ctx.fillText(chars.slice(row * cols, (row + 1) * cols).join(""), x0, y0 + row * lineHeight);
    }
    ctx.textBaseline = "alphabetic"; ctx.globalAlpha = 0.73; ctx.font = "10px monospace";
    ctx.fillText("ASCII 3D / DEPTH + LIGHTING", Math.max(15, width * 0.54), height * 0.78);
    ctx.globalAlpha = 1;
  }

  function drawCurrent(dt) {
    ctx.clearRect(0, 0, width, height);
    switch (currentSim) {
      case "ulam": drawUlam(dt); break;
      case "mandelbrot": drawMandelbrot(dt); break;
      case "waves": drawWaveInterference(); break;
      case "orbits": drawOrbits(dt); break;
      case "field": drawElectricField(); break;
      case "pendulum": drawPendulum(dt); break;
      case "maze": drawMaze(dt); break;
      case "sort": drawSort(dt); break;
      case "torus": drawAsciiTorus(); break;
      default: drawUlam(dt);
    }
  }

  function frame(timestamp) {
    rafId = 0;
    if (!document.hidden) {
      const dt = previousTime ? clamp((timestamp - previousTime) / 1000, 0, 0.035) : 0.016;
      previousTime = timestamp;
      if (running) elapsed += dt;
      frameCount++;
      drawCurrent(running ? dt : 0);
    }
    rafId = window.requestAnimationFrame(frame);
  }

  // Wire up the existing CSS-radio world controls to the JavaScript renderers.
  Object.entries(worldRadios).forEach(([world, radio]) => {
    radio?.addEventListener("change", () => { if (radio.checked) activateWorld(world); });
  });

  themeSwitch?.addEventListener("change", () => {
    try { localStorage.setItem("personal-lab-theme", themeSwitch.checked ? "light" : "dark"); } catch (_) { /* storage may be unavailable */ }
    readThemeColors();
    if (currentSim === "mandelbrot") prepareMandelbrot(true);
    drawCurrent(0);
  });

  pauseButton?.addEventListener("click", () => {
    if (reducedMotion && !running) {
      // Respect the OS setting by default, but let the visitor explicitly start the motion.
      running = true;
    } else {
      running = !running;
    }
    updateSimulationInfo();
  });

  resetButton?.addEventListener("click", () => {
    elapsed = 0;
    frameCount = 0;
    resetSimulation();
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) previousTime = 0;
  });
  window.addEventListener("resize", resizeCanvas, { passive: true });

  // Restore the theme preference, if browser storage is available.
  try {
    const savedTheme = localStorage.getItem("personal-lab-theme");
    if (savedTheme === "light") themeSwitch.checked = true;
    if (savedTheme === "dark") themeSwitch.checked = false;
  } catch (_) { /* local files / private browsing can restrict storage */ }

  site.classList.add("js-ready");
  resizeCanvas();
  createSimulationButtons();
  resetSimulation();
  updateSimulationInfo();
  rafId = window.requestAnimationFrame(frame);
})();
