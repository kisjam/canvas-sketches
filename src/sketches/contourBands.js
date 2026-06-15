// 等高線バンド（波紋アート）。
// ドメインワープした Perlin ノイズ場の「等高線」をマーチングスクエア法で抽出し、
// しきい値ごとに色を変えてネオン加算合成で描く。
// → 入れ子のループ・うねる平行線という「トポグラフィック / 墨流し」的な模様になる。

import { fbm } from "../engine/noise.js";
import { rand } from "../engine/rng.js";

let stars = [];
let field = new Float32Array(0);
let cols = 0;
let rows = 0;

function makeStars(count) {
  stars = [];
  for (let i = 0; i < count; i++) {
    stars.push({
      x: rand(), // 正規化座標（リサイズに追従）
      y: rand(),
      r: rand() * 1.4 + 0.3,
      ph: rand() * Math.PI * 2,
    });
  }
}

export default {
  id: "contour-bands",
  name: "等高線バンド",

  params: [
    { type: "group", label: "等高線" },
    { type: "range", key: "levels", label: "線の本数", min: 5, max: 60, step: 1, value: 28 },
    { type: "range", key: "scale", label: "うねりの大きさ", min: 0.5, max: 4, step: 0.1, value: 1.6 },
    { type: "range", key: "warp", label: "歪み", min: 0, max: 3, step: 0.05, value: 1.2 },
    { type: "range", key: "detail", label: "細かさ(px)", min: 8, max: 24, step: 1, value: 14 },
    { type: "range", key: "evolve", label: "時間変化", min: 0, max: 0.5, step: 0.01, value: 0.08 },
    { type: "group", label: "見た目" },
    { type: "color", key: "bg", label: "背景", value: "#eef2f7" },
    {
      type: "select",
      key: "palette",
      label: "配色",
      options: [
        { value: "mono", label: "単色" },
        { value: "rainbow", label: "虹" },
        { value: "ocean", label: "青緑" },
      ],
      value: "mono",
    },
    { type: "color", key: "mono", label: "単色の色", value: "#1466ff" },
    { type: "range", key: "hue", label: "色相シフト", min: 0, max: 360, step: 1, value: 190 },
    { type: "range", key: "lineW", label: "線の太さ", min: 0.5, max: 3, step: 0.5, value: 1.5 },
    { type: "range", key: "glow", label: "グロー", min: 0, max: 1, step: 0.05, value: 0 },
    { type: "group", label: "星" },
    { type: "range", key: "stars", label: "星の数", min: 0, max: 400, step: 10, value: 0 },
  ],

  setup(ctx, p) {
    makeStars(p.stars);
  },

  onParamChange(ctx, p, env, key) {
    if (key === "stars") makeStars(p.stars);
  },

  draw(ctx, p, env) {
    // --- 背景 ---
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, env.width, env.height);

    // --- ノイズ場をグリッドで計算（ドメインワープ） ---
    const cell = p.detail;
    cols = Math.ceil(env.width / cell) + 1;
    rows = Math.ceil(env.height / cell) + 1;
    if (field.length < cols * rows) field = new Float32Array(cols * rows);

    const s = p.scale * 0.0016; // ピクセル → ノイズ空間
    const z = env.t * p.evolve;
    const w = p.warp;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const x = i * cell;
        const y = j * cell;
        const qx = fbm(x * s, y * s, z);
        const qy = fbm(x * s + 5.2, y * s + 1.3, z);
        field[j * cols + i] = fbm(x * s + w * qx, y * s + w * qy, z * 0.5 + 10);
      }
    }

    // --- 以降は通常合成（白地に単色で乗せる） ---
    ctx.globalCompositeOperation = "source-over";
    for (const st of stars) {
      const tw = 0.5 + 0.5 * Math.sin(env.t * 2 + st.ph);
      ctx.fillStyle = `rgba(255,255,255,${0.15 + 0.5 * tw})`;
      ctx.beginPath();
      ctx.arc(st.x * env.width, st.y * env.height, st.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // --- 等高線 ---
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const levels = p.levels;
    for (let l = 0; l < levels; l++) {
      // しきい値を 0.2..0.8 に均等配置。
      const thr = 0.2 + (0.6 * (l + 0.5)) / levels;
      const { h, sat, li } = bandColor(p, l, levels);
      const path = contourPath(thr, cell);

      if (p.glow > 0) {
        ctx.strokeStyle = `hsla(${h},${sat}%,${li}%,${0.1 * p.glow})`;
        ctx.lineWidth = p.lineW + 6 * p.glow;
        ctx.stroke(path);
      }
      ctx.strokeStyle = `hsla(${h},${sat}%,${li}%,0.9)`;
      ctx.lineWidth = p.lineW;
      ctx.stroke(path);
    }

    ctx.globalCompositeOperation = "source-over";
  },
};

// 1 つのしきい値について、マーチングスクエア法で等高線を Path2D に組み立てる。
function contourPath(thr, cell) {
  const path = new Path2D();
  for (let j = 0; j < rows - 1; j++) {
    for (let i = 0; i < cols - 1; i++) {
      const tl = field[j * cols + i];
      const tr = field[j * cols + i + 1];
      const br = field[(j + 1) * cols + i + 1];
      const bl = field[(j + 1) * cols + i];

      // 各辺で threshold を跨ぐ箇所を線形補間で求める。
      const pts = [];
      if (tl >= thr !== tr >= thr) {
        const t = (thr - tl) / (tr - tl);
        pts.push((i + t) * cell, j * cell);
      }
      if (tr >= thr !== br >= thr) {
        const t = (thr - tr) / (br - tr);
        pts.push((i + 1) * cell, (j + t) * cell);
      }
      if (bl >= thr !== br >= thr) {
        const t = (thr - bl) / (br - bl);
        pts.push((i + t) * cell, (j + 1) * cell);
      }
      if (tl >= thr !== bl >= thr) {
        const t = (thr - tl) / (bl - tl);
        pts.push(i * cell, (j + t) * cell);
      }

      // 通常は 2 交点で 1 本。サドル（4 交点）は 2 本に分けて引く。
      if (pts.length === 4) {
        path.moveTo(pts[0], pts[1]);
        path.lineTo(pts[2], pts[3]);
      } else if (pts.length === 8) {
        path.moveTo(pts[0], pts[1]);
        path.lineTo(pts[2], pts[3]);
        path.moveTo(pts[4], pts[5]);
        path.lineTo(pts[6], pts[7]);
      }
    }
  }
  return path;
}

function bandColor(p, l, levels) {
  const f = levels <= 1 ? 0 : l / (levels - 1);
  if (p.palette === "mono") {
    const c = hexToHsl(p.mono);
    return { h: c.h, sat: c.s, li: c.l };
  }
  if (p.palette === "ocean") {
    return { h: (p.hue + 160 + f * 80) % 360, sat: 80, li: 55 };
  }
  // rainbow
  return { h: (p.hue + f * 300) % 360, sat: 90, li: 58 };
}

function hexToHsl(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let s = 0;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: s * 100, l: l * 100 };
}
