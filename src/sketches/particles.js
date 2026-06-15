// パーティクル。残像（trail）と粒子同士のリンク描画つき。

import { rand } from "../engine/rng.js";

let particles = [];

function spawn(env, count) {
  particles = [];
  for (let i = 0; i < count; i++) {
    particles.push({
      x: rand() * env.width,
      y: rand() * env.height,
      vx: (rand() - 0.5) * 2,
      vy: (rand() - 0.5) * 2,
    });
  }
}

export default {
  id: "particles",
  name: "パーティクル",

  params: [
    { type: "group", label: "粒子" },
    { type: "range", key: "count", label: "数", min: 10, max: 400, step: 1, value: 120 },
    { type: "range", key: "speed", label: "速度", min: 0.1, max: 6, step: 0.1, value: 1.4 },
    { type: "range", key: "size", label: "粒径", min: 0.5, max: 6, step: 0.5, value: 2 },
    { type: "group", label: "見た目" },
    { type: "color", key: "bg", label: "背景", value: "#eef2f7" },
    { type: "color", key: "fg", label: "粒子色", value: "#1466ff" },
    { type: "range", key: "trail", label: "残像", min: 0, max: 1, step: 0.01, value: 0.12 },
    { type: "checkbox", key: "link", label: "リンク線", value: true },
    { type: "range", key: "linkDist", label: "リンク距離", min: 20, max: 200, step: 1, value: 90 },
    { type: "separator" },
    { type: "button", label: "再配置", onClick: () => spawn(_env, _env.params.count) },
  ],

  setup(ctx, p, env) {
    _env = env;
    spawn(env, p.count);
    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, env.width, env.height);
  },

  // 数が変わったら粒子を作り直す。
  onParamChange(ctx, p, env, key) {
    if (key === "count") spawn(env, p.count);
  },

  draw(ctx, p, env) {
    // 残像: 背景色を薄く重ねて前フレームを徐々に消す。
    ctx.fillStyle = hexToRgba(p.bg, p.trail);
    ctx.fillRect(0, 0, env.width, env.height);

    for (const pt of particles) {
      pt.x += pt.vx * p.speed;
      pt.y += pt.vy * p.speed;
      if (pt.x < 0 || pt.x > env.width) pt.vx *= -1;
      if (pt.y < 0 || pt.y > env.height) pt.vy *= -1;
      pt.x = Math.max(0, Math.min(env.width, pt.x));
      pt.y = Math.max(0, Math.min(env.height, pt.y));
    }

    if (p.link) {
      ctx.lineWidth = 1;
      const d2 = p.linkDist * p.linkDist;
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const a = particles[i];
          const b = particles[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dist2 = dx * dx + dy * dy;
          if (dist2 < d2) {
            const alpha = 1 - dist2 / d2;
            ctx.strokeStyle = hexToRgba(p.fg, alpha * 0.5);
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }
    }

    ctx.fillStyle = p.fg;
    for (const pt of particles) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  },
};

// 「再配置」ボタンから現在の env を参照するための保持変数。
let _env = { width: 0, height: 0, params: { count: 0 } };

function hexToRgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${a})`;
}
