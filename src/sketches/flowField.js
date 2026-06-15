// フローフィールド。Perlin ノイズで向きを決めた粒子が軌跡を描く。

import { noise3 } from "../engine/noise.js";
import { rand } from "../engine/rng.js";

let agents = [];

function spawn(env, count) {
  agents = [];
  for (let i = 0; i < count; i++) {
    agents.push({
      x: rand() * env.width,
      y: rand() * env.height,
    });
  }
}

export default {
  id: "flow-field",
  name: "フローフィールド",

  params: [
    { type: "group", label: "場" },
    { type: "range", key: "count", label: "粒子数", min: 50, max: 2000, step: 10, value: 600 },
    { type: "range", key: "scale", label: "ノイズ粒度", min: 0.0005, max: 0.01, step: 0.0005, value: 0.002 },
    { type: "range", key: "speed", label: "速度", min: 0.2, max: 6, step: 0.1, value: 1.6 },
    { type: "range", key: "evolve", label: "時間変化", min: 0, max: 1, step: 0.01, value: 0.15 },
    { type: "group", label: "見た目" },
    { type: "color", key: "bg", label: "背景", value: "#eef2f7" },
    { type: "color", key: "fg", label: "線色", value: "#1466ff" },
    { type: "range", key: "alpha", label: "線の濃さ", min: 0.01, max: 0.5, step: 0.01, value: 0.06 },
    { type: "range", key: "fade", label: "フェード", min: 0, max: 0.1, step: 0.002, value: 0 },
    { type: "separator" },
    { type: "button", label: "クリア & 再配置", onClick: () => spawn(_env, _env.params.count) },
  ],

  setup(ctx, p, env) {
    _env = env;
    spawn(env, p.count);
    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, env.width, env.height);
  },

  onParamChange(ctx, p, env, key) {
    if (key === "count") spawn(env, p.count);
  },

  draw(ctx, p, env) {
    // fade > 0 のときだけ背景を薄く重ねて軌跡を消す（0 なら描き重ねて蓄積）。
    if (p.fade > 0) {
      ctx.fillStyle = hexToRgba(p.bg, p.fade);
      ctx.fillRect(0, 0, env.width, env.height);
    }

    ctx.strokeStyle = hexToRgba(p.fg, p.alpha);
    ctx.lineWidth = 1;
    const z = env.t * p.evolve;

    for (const a of agents) {
      const angle = noise3(a.x * p.scale, a.y * p.scale, z) * Math.PI * 2;
      const nx = a.x + Math.cos(angle) * p.speed;
      const ny = a.y + Math.sin(angle) * p.speed;

      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(nx, ny);
      ctx.stroke();

      a.x = nx;
      a.y = ny;

      // 画面外に出たらランダムな位置へ戻す。
      if (a.x < 0 || a.x > env.width || a.y < 0 || a.y > env.height) {
        a.x = rand() * env.width;
        a.y = rand() * env.height;
      }
    }
  },
};

let _env = { width: 0, height: 0, params: { count: 0 } };

function hexToRgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
