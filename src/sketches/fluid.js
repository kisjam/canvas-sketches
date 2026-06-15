// 液体/流体（8bit マス目レンダー）。
// Jos Stam の Stable Fluids（Navier–Stokes のリアルタイム解法、Mike Ash 版ベース）を
// 粗いグリッドで解き、各セルを塗りつぶす。階調を量子化してドット絵（8bit）の質感にする。
// 注入点（emitter）がノイズで動き回り、染料と力を注ぎ込んで色が渦巻く。

import { noise3 } from "../engine/noise.js";
import { rand } from "../engine/rng.js";

let F = null; // 流体の状態（グリッド・各フィールド）
let emitters = [];
let palette = [];

function buildFluid(nx, ny) {
  const size = nx * ny;
  F = {
    nx,
    ny,
    s: new Float32Array(size), // density (prev)
    density: new Float32Array(size),
    vx: new Float32Array(size),
    vy: new Float32Array(size),
    vx0: new Float32Array(size),
    vy0: new Float32Array(size),
  };
}

function makeEmitters(count) {
  emitters = [];
  for (let i = 0; i < count; i++) {
    emitters.push({
      x: 0.2 + rand() * 0.6, // 正規化位置
      y: 0.2 + rand() * 0.6,
      seed: rand() * 1000, // ノイズ位相
    });
  }
}

const IX = (x, y, nx) => x + y * nx;

export default {
  id: "fluid",
  name: "流体 (8bit)",

  params: [
    { type: "group", label: "シミュレーション" },
    { type: "range", key: "cell", label: "マスの大きさ(px)", min: 4, max: 24, step: 1, value: 9 },
    { type: "range", key: "iter", label: "反復(精度)", min: 2, max: 30, step: 1, value: 6 },
    { type: "range", key: "visc", label: "粘性", min: 0, max: 2, step: 0.02, value: 0 },
    { type: "range", key: "diff", label: "拡散", min: 0, max: 2, step: 0.02, value: 0 },
    { type: "range", key: "dissipation", label: "消え方", min: 0.9, max: 1, step: 0.002, value: 0.984 },
    { type: "group", label: "注入" },
    { type: "range", key: "emitters", label: "注入点の数", min: 1, max: 6, step: 1, value: 3 },
    { type: "range", key: "force", label: "力", min: 0, max: 200, step: 5, value: 70 },
    { type: "range", key: "dye", label: "量", min: 10, max: 400, step: 10, value: 180 },
    { type: "range", key: "swirl", label: "渦", min: 0, max: 3, step: 0.1, value: 1.2 },
    { type: "group", label: "見た目 (8bit)" },
    { type: "range", key: "steps", label: "階調", min: 2, max: 16, step: 1, value: 6 },
    { type: "color", key: "bg", label: "背景", value: "#eef2f7" },
    { type: "color", key: "lo", label: "低", value: "#cdd9f5" },
    { type: "color", key: "hi", label: "高", value: "#1466ff" },
    { type: "range", key: "gain", label: "明るさ", min: 0.2, max: 4, step: 0.1, value: 1.4 },
    { type: "separator" },
    {
      type: "button",
      label: "リセット & 攪拌",
      onClick: (v) => {
        if (F) {
          F.density.fill(0);
          F.vx.fill(0);
          F.vy.fill(0);
        }
        makeEmitters(v.emitters);
      },
    },
  ],

  setup(ctx, p, env) {
    const nx = Math.max(16, Math.floor(env.width / p.cell));
    const ny = Math.max(16, Math.floor(env.height / p.cell));
    buildFluid(nx, ny);
    makeEmitters(p.emitters);
    rebuildPalette(p);
    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, env.width, env.height);
  },

  onParamChange(ctx, p, env, key) {
    if (key === "cell") {
      const nx = Math.max(16, Math.floor(env.width / p.cell));
      const ny = Math.max(16, Math.floor(env.height / p.cell));
      buildFluid(nx, ny);
    } else if (key === "emitters") {
      makeEmitters(p.emitters);
    } else if (key === "steps" || key === "lo" || key === "hi") {
      rebuildPalette(p);
    }
  },

  resize(ctx, p, env) {
    const nx = Math.max(16, Math.floor(env.width / p.cell));
    const ny = Math.max(16, Math.floor(env.height / p.cell));
    buildFluid(nx, ny);
  },

  draw(ctx, p, env) {
    if (!F) return;
    const { nx, ny } = F;
    const dt = Math.min(env.dt, 1 / 30) || 1 / 60;

    // --- 注入点を動かして染料と力を注ぐ ---
    for (const e of emitters) {
      // ノイズで滑らかに漂わせる。
      const na = noise3(e.seed, env.t * 0.15, 0) * Math.PI * 2 * 2;
      e.x += Math.cos(na) * 0.0016;
      e.y += Math.sin(na) * 0.0016;
      e.x = Math.min(0.95, Math.max(0.05, e.x));
      e.y = Math.min(0.95, Math.max(0.05, e.y));

      const gx = Math.floor(e.x * nx);
      const gy = Math.floor(e.y * ny);
      // 注入方向：ノイズ角 + 渦（emitter ごとに回転方向を変える）。
      const ang =
        noise3(e.seed + 10, env.t * 0.2, 0) * Math.PI * 2 +
        env.t * p.swirl * (e.seed > 500 ? 1 : -1);
      const fx = Math.cos(ang) * p.force;
      const fy = Math.sin(ang) * p.force;

      // 注入点の周囲 3x3 に注ぐ。
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const x = gx + ox;
          const y = gy + oy;
          if (x < 1 || x >= nx - 1 || y < 1 || y >= ny - 1) continue;
          const id = IX(x, y, nx);
          F.density[id] += p.dye * dt;
          F.vx[id] += fx * dt;
          F.vy[id] += fy * dt;
        }
      }
    }

    // --- ソルバ 1 ステップ ---
    step(F, p.visc, p.diff, dt, p.iter | 0);

    // --- 密度の散逸 ---
    const dis = p.dissipation;
    const dens = F.density;
    for (let i = 0; i < dens.length; i++) dens[i] *= dis;

    // --- 8bit マス目で描画 ---
    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, env.width, env.height);

    const cw = env.width / nx;
    const ch = env.height / ny;
    const steps = p.steps | 0;
    const gain = p.gain;
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const d = dens[IX(x, y, nx)];
        if (d <= 0.001) continue;
        // 0..1 に正規化して階調へ量子化。
        let t = d * gain;
        t = t > 1 ? 1 : t;
        const lvl = Math.min(steps - 1, Math.floor(t * steps));
        if (lvl <= 0) continue;
        ctx.fillStyle = palette[lvl];
        // ピクセル境界を埋めるため +1 して隙間をなくす。
        ctx.fillRect((x * cw) | 0, (y * ch) | 0, Math.ceil(cw) + 1, Math.ceil(ch) + 1);
      }
    }
  },
};

// --- 8bit パレット（lo→hi を steps 段に量子化） ---
function rebuildPalette(p) {
  const lo = hexToRgb(p.lo);
  const hi = hexToRgb(p.hi);
  const steps = p.steps | 0;
  palette = [];
  for (let i = 0; i < steps; i++) {
    const t = steps <= 1 ? 1 : i / (steps - 1);
    const r = Math.round(lo.r + (hi.r - lo.r) * t);
    const g = Math.round(lo.g + (hi.g - lo.g) * t);
    const b = Math.round(lo.b + (hi.b - lo.b) * t);
    palette.push(`rgb(${r},${g},${b})`);
  }
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

// ============================================================
// Stable Fluids ソルバ（NX×NY 一般化）
// ============================================================

function step(F, visc, diff, dt, iter) {
  const { nx, ny, vx, vy, vx0, vy0, s, density } = F;

  diffuse(1, vx0, vx, visc, dt, iter, nx, ny);
  diffuse(2, vy0, vy, visc, dt, iter, nx, ny);

  project(vx0, vy0, vx, vy, iter, nx, ny);

  advect(1, vx, vx0, vx0, vy0, dt, nx, ny);
  advect(2, vy, vy0, vx0, vy0, dt, nx, ny);

  project(vx, vy, vx0, vy0, iter, nx, ny);

  diffuse(0, s, density, diff, dt, iter, nx, ny);
  advect(0, density, s, vx, vy, dt, nx, ny);
}

function diffuse(b, x, x0, diff, dt, iter, nx, ny) {
  if (diff <= 0) {
    x.set(x0);
    set_bnd(b, x, nx, ny);
    return;
  }
  const a = dt * diff * (nx - 2) * (ny - 2);
  lin_solve(b, x, x0, a, 1 + 4 * a, iter, nx, ny);
}

function lin_solve(b, x, x0, a, c, iter, nx, ny) {
  const cRecip = 1 / c;
  for (let k = 0; k < iter; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const id = i + j * nx;
        x[id] =
          (x0[id] +
            a * (x[id + 1] + x[id - 1] + x[id + nx] + x[id - nx])) *
          cRecip;
      }
    }
    set_bnd(b, x, nx, ny);
  }
}

function project(velocX, velocY, p, div, iter, nx, ny) {
  for (let j = 1; j < ny - 1; j++) {
    for (let i = 1; i < nx - 1; i++) {
      const id = i + j * nx;
      div[id] =
        -0.5 *
        ((velocX[id + 1] - velocX[id - 1]) / nx +
          (velocY[id + nx] - velocY[id - nx]) / ny);
      p[id] = 0;
    }
  }
  set_bnd(0, div, nx, ny);
  set_bnd(0, p, nx, ny);
  lin_solve(0, p, div, 1, 4, iter, nx, ny);

  for (let j = 1; j < ny - 1; j++) {
    for (let i = 1; i < nx - 1; i++) {
      const id = i + j * nx;
      velocX[id] -= 0.5 * (p[id + 1] - p[id - 1]) * nx;
      velocY[id] -= 0.5 * (p[id + nx] - p[id - nx]) * ny;
    }
  }
  set_bnd(1, velocX, nx, ny);
  set_bnd(2, velocY, nx, ny);
}

function advect(b, d, d0, velocX, velocY, dt, nx, ny) {
  const dtx = dt * (nx - 2);
  const dty = dt * (ny - 2);
  for (let j = 1; j < ny - 1; j++) {
    for (let i = 1; i < nx - 1; i++) {
      const id = i + j * nx;
      let x = i - dtx * velocX[id];
      let y = j - dty * velocY[id];

      if (x < 0.5) x = 0.5;
      if (x > nx - 1.5) x = nx - 1.5;
      if (y < 0.5) y = 0.5;
      if (y > ny - 1.5) y = ny - 1.5;

      const i0 = Math.floor(x);
      const i1 = i0 + 1;
      const j0 = Math.floor(y);
      const j1 = j0 + 1;
      const s1 = x - i0;
      const s0 = 1 - s1;
      const t1 = y - j0;
      const t0 = 1 - t1;

      d[id] =
        s0 * (t0 * d0[i0 + j0 * nx] + t1 * d0[i0 + j1 * nx]) +
        s1 * (t0 * d0[i1 + j0 * nx] + t1 * d0[i1 + j1 * nx]);
    }
  }
  set_bnd(b, d, nx, ny);
}

// 境界条件：壁で速度を反射、密度はそのまま。
function set_bnd(b, x, nx, ny) {
  for (let i = 1; i < nx - 1; i++) {
    x[i + 0 * nx] = b === 2 ? -x[i + 1 * nx] : x[i + 1 * nx];
    x[i + (ny - 1) * nx] = b === 2 ? -x[i + (ny - 2) * nx] : x[i + (ny - 2) * nx];
  }
  for (let j = 1; j < ny - 1; j++) {
    x[0 + j * nx] = b === 1 ? -x[1 + j * nx] : x[1 + j * nx];
    x[nx - 1 + j * nx] = b === 1 ? -x[nx - 2 + j * nx] : x[nx - 2 + j * nx];
  }
  x[0] = 0.5 * (x[1] + x[nx]);
  x[nx - 1] = 0.5 * (x[nx - 2] + x[(nx - 1) + nx]);
  x[(ny - 1) * nx] = 0.5 * (x[1 + (ny - 1) * nx] + x[(ny - 2) * nx]);
  x[nx - 1 + (ny - 1) * nx] =
    0.5 * (x[nx - 2 + (ny - 1) * nx] + x[nx - 1 + (ny - 2) * nx]);
}
