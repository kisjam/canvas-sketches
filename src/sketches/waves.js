// 重ね合わせた正弦波。レイヤー数・振幅・周波数を調整できる。

export default {
  id: "waves",
  name: "ウェーブ",

  params: [
    { type: "group", label: "波" },
    { type: "range", key: "layers", label: "レイヤー数", min: 1, max: 12, step: 1, value: 5 },
    { type: "range", key: "amp", label: "振幅", min: 5, max: 200, step: 1, value: 60 },
    { type: "range", key: "freq", label: "周波数", min: 0.5, max: 8, step: 0.1, value: 2 },
    { type: "range", key: "speed", label: "速度", min: 0, max: 4, step: 0.1, value: 1 },
    { type: "range", key: "spread", label: "縦の広がり", min: 0, max: 1, step: 0.01, value: 0.6 },
    { type: "group", label: "見た目" },
    { type: "color", key: "bg", label: "背景", value: "#eef2f7" },
    { type: "color", key: "fg", label: "波色", value: "#1466ff" },
    { type: "range", key: "lineW", label: "線の太さ", min: 0.5, max: 5, step: 0.5, value: 1.5 },
    { type: "checkbox", key: "fill", label: "塗り", value: false },
  ],

  draw(ctx, p, env) {
    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, env.width, env.height);

    const midY = env.height / 2;
    const step = 4;

    for (let layer = 0; layer < p.layers; layer++) {
      const phase = env.t * p.speed + layer * 0.6;
      // レイヤーごとに振幅・基準位置を少しずらす。
      const amp = p.amp * (1 - (layer / p.layers) * 0.5);
      const offset = (layer - (p.layers - 1) / 2) * (env.height * 0.12 * p.spread);
      const t = layer / Math.max(1, p.layers - 1);
      const alpha = 0.25 + 0.55 * (1 - t);

      ctx.beginPath();
      for (let x = 0; x <= env.width; x += step) {
        const k = (x / env.width) * Math.PI * 2 * p.freq;
        const y =
          midY +
          offset +
          Math.sin(k + phase) * amp +
          Math.sin(k * 0.5 - phase * 1.3) * amp * 0.3;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }

      if (p.fill) {
        ctx.lineTo(env.width, env.height);
        ctx.lineTo(0, env.height);
        ctx.closePath();
        ctx.fillStyle = hexToRgba(p.fg, alpha * 0.25);
        ctx.fill();
      } else {
        ctx.strokeStyle = hexToRgba(p.fg, alpha);
        ctx.lineWidth = p.lineW;
        ctx.stroke();
      }
    }
  },
};

function hexToRgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
