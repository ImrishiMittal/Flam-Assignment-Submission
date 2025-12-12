// -----------------------
// Vector helpers
// -----------------------
function v(x, y) { return { x, y }; }
function add(a, b) { return { x: a.x + b.x, y: a.y + b.y }; }
function sub(a, b) { return { x: a.x - b.x, y: a.y - b.y }; }
function mul(a, s) { return { x: a.x * s, y: a.y * s }; }
function div(a, s) { return { x: a.x / s, y: a.y / s }; }
function len(a) { return Math.hypot(a.x, a.y); }
function norm(a) { const l = len(a); return l > 0 ? div(a, l) : v(0,0); }

// -----------------------
// Canvas setup
// -----------------------
const canvas = document.getElementById("c");
const ctx = canvas.getContext("2d", { alpha: false });

function resizeCanvas() {
  canvas.width = canvas.clientWidth * devicePixelRatio;
  canvas.height = canvas.clientHeight * devicePixelRatio;
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
}
window.addEventListener("resize", resizeCanvas);

// -----------------------
// Control Points & Physics
// -----------------------
let P0, P1, P2, P3;
let v1 = v(0,0), v2 = v(0,0);
let targetP1, targetP2;

// adjustable parameters
let K = 120;     // spring stiffness
let DAMP = 18;   // damping factor
let tStep = 0.01;
let showTangents = true;

// initialize control points
function initPositions() {
  const W = canvas.clientWidth, H = canvas.clientHeight;

  P0 = v(W * 0.1, H * 0.5);
  P3 = v(W * 0.9, H * 0.5);
  P1 = v(W * 0.3, H * 0.35);
  P2 = v(W * 0.7, H * 0.65);

  targetP1 = { ...P1 };
  targetP2 = { ...P2 };

  v1 = v(0,0);
  v2 = v(0,0);
}

// -----------------------
// Bézier Math
// -----------------------
function bezierPoint(t, p0, p1, p2, p3) {
  const u = 1 - t;
  return {
    x:
      u*u*u * p0.x +
      3*u*u*t * p1.x +
      3*u*t*t * p2.x +
      t*t*t * p3.x,
    y:
      u*u*u * p0.y +
      3*u*u*t * p1.y +
      3*u*t*t * p2.y +
      t*t*t * p3.y
  };
}

function bezierDerivative(t, p0, p1, p2, p3) {
  const u = 1 - t;
  const term1 = mul(sub(p1, p0), 3 * u * u);
  const term2 = mul(sub(p2, p1), 6 * u * t);
  const term3 = mul(sub(p3, p2), 3 * t * t);
  return add(add(term1, term2), term3);
}

// -----------------------
// Mouse Input
// -----------------------
let dragging = null;
canvas.addEventListener("pointerdown", (e) => {
  const rect = canvas.getBoundingClientRect();
  const pos = v(e.clientX - rect.left, e.clientY - rect.top);

  const d1 = len(sub(pos, P1));
  const d2 = len(sub(pos, P2));
  dragging = d1 < d2 ? "p1" : "p2";

  if (dragging === "p1") targetP1 = pos;
  else targetP2 = pos;

  canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener("pointermove", (e) => {
  if (!dragging) return;
  const rect = canvas.getBoundingClientRect();
  const pos = v(e.clientX - rect.left, e.clientY - rect.top);

  if (dragging === "p1") targetP1 = pos;
  else targetP2 = pos;
});

canvas.addEventListener("pointerup", () => {
  dragging = null;
});

// -----------------------
// Device tilt (optional)
// -----------------------
window.addEventListener(
  "deviceorientation",
  (ev) => {
    if (ev.beta == null || ev.gamma == null) return;

    const W = canvas.clientWidth;
    const H = canvas.clientHeight;

    const pitch = ev.beta * Math.PI / 180;
    const roll = ev.gamma * Math.PI / 180;

    const xOff = roll * 200;
    const yOff = pitch * 200;

    targetP1 = { x: W*0.3 + xOff*0.6, y: H*0.35 + yOff*0.8 };
    targetP2 = { x: W*0.7 + xOff*0.4, y: H*0.65 + yOff*0.6 };
  },
  { passive: true }
);

// -----------------------
// Physics update
// -----------------------
let lastTime = performance.now();
let fpsSamples = [];

function update(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  // P1 physics
  const disp1 = sub(P1, targetP1);
  const acc1 = sub(mul(disp1, -K), mul(v1, DAMP));
  v1 = add(v1, mul(acc1, dt));
  P1 = add(P1, mul(v1, dt));

  // P2 physics
  const disp2 = sub(P2, targetP2);
  const acc2 = sub(mul(disp2, -K), mul(v2, DAMP));
  v2 = add(v2, mul(acc2, dt));
  P2 = add(P2, mul(v2, dt));

  draw();  

  const fps = 1 / dt;
  fpsSamples.push(fps);
  if (fpsSamples.length > 20) fpsSamples.shift();
  const avg = Math.round(
    fpsSamples.reduce((a, b) => a + b, 0) / fpsSamples.length
  );
  document.getElementById("fpsStat").textContent = "FPS: " + avg;

  requestAnimationFrame(update);
}

// -----------------------
// Drawing
// -----------------------
function draw() {
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  ctx.clearRect(0, 0, W, H);

  ctx.fillStyle = "#071028";
  ctx.fillRect(0, 0, W, H);

  // draw curve
  ctx.strokeStyle = "#3b82f6";
  ctx.lineWidth = 3;
  ctx.beginPath();
  let first = true;

  for (let t = 0; t <= 1 + 1e-6; t += tStep) {
    const p = bezierPoint(t, P0, P1, P2, P3);
    if (first) { ctx.moveTo(p.x, p.y); first = false; }
    else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();

  // tangents
  if (showTangents) {
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 1;
    for (let t = 0; t <= 1; t += 0.1) {
      const p = bezierPoint(t, P0, P1, P2, P3);
      const d = norm(bezierDerivative(t, P0, P1, P2, P3));
      const L = 22;
      const a = sub(p, mul(d, L*0.5));
      const b = add(p, mul(d, L*0.5));
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }

  // control polygon
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(P0.x, P0.y);
  ctx.lineTo(P1.x, P1.y);
  ctx.lineTo(P2.x, P2.y);
  ctx.lineTo(P3.x, P3.y);
  ctx.stroke();

  // control points
  drawPoint(P0, 7, "#ef4444");
  drawPoint(P1, 8, "#10b981");
  drawPoint(P2, 8, "#10b981");
  drawPoint(P3, 7, "#ef4444");
}

function drawPoint(p, r, color) {
  ctx.beginPath();
  ctx.fillStyle = color;
  ctx.arc(p.x, p.y, r, 0, Math.PI*2);
  ctx.fill();
}

// -----------------------
// UI Controls
// -----------------------
document.getElementById("kRange").addEventListener("input", (e) => {
  K = Number(e.target.value);
  document.getElementById("kVal").textContent = K;
});

document.getElementById("dRange").addEventListener("input", (e) => {
  DAMP = Number(e.target.value);
  document.getElementById("dVal").textContent = DAMP;
});

document.getElementById("tRange").addEventListener("input", (e) => {
  tStep = Number(e.target.value);
  document.getElementById("tVal").textContent = tStep.toFixed(3);
});

document.getElementById("toggleTangents").addEventListener("click", () => {
  showTangents = !showTangents;
});

document.getElementById("resetBtn").addEventListener("click", initPositions);

// -----------------------
// Start
// -----------------------
resizeCanvas();
initPositions();
requestAnimationFrame((t) => {
  lastTime = t;
  requestAnimationFrame(update);
});

// auto-resize on container resize
new ResizeObserver(() => {
  resizeCanvas();
  initPositions();
}).observe(canvas.parentElement);
