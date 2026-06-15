// スケッチ一覧（ギャラリー）。
// 登録された全スケッチを小さなキャンバスでライブ描画し、クリックで本体を開く。

import { setupCanvas } from "./engine/canvas.js";
import { createLoop } from "./engine/loop.js";
import { schemaDefaults } from "./ui/controls.js";
import { sketches } from "./sketches/index.js";

const grid = document.getElementById("gallery");
const cards = [];

// 一部のスケッチはフルスクリーン前提の密度なので、サムネ（小さいコンテナ）では
// 窮屈に見える。コンテナ幅に応じて密度系パラメータを縮小して見た目を合わせる。
function fitToContainer(sketch, p, env) {
  const k = Math.max(0.15, Math.min(1, env.width / 1280)); // 基準幅1280に対する比
  if (sketch.id === "particles") {
    p.linkDist = Math.round(p.linkDist * k); // リンク距離は幅に比例
    p.count = Math.max(26, Math.round(p.count * Math.sqrt(k))); // 数は面積寄りで間引く
  } else if (sketch.id === "fluid") {
    // 小さいコンテナでは溜まってベタ塗りになるので、消え方を速めて余白を残す。
    p.dissipation = 0.95;
    p.dye = 90;
    p.force = 60;
    p.emitters = 2;
    p.gain = 1;
  }
}

// まずカード DOM を全部作る（レイアウト確定のため描画初期化は後で行う）。
for (const sketch of sketches) {
  const card = document.createElement("a");
  card.className = "card";
  card.href = `./index.html?sketch=${encodeURIComponent(sketch.id)}`;

  const canvas = document.createElement("canvas");
  canvas.className = "card__canvas";

  const title = document.createElement("span");
  title.className = "card__title";
  title.textContent = sketch.name;

  card.append(canvas, title);
  grid.appendChild(card);
  cards.push({ sketch, canvas });
}

// レイアウト確定後（clientWidth が取れる状態）に各カードを初期化する。
requestAnimationFrame(() => {
  for (const card of cards) {
    const { ctx, env, resize } = setupCanvas(card.canvas);
    const params = schemaDefaults(card.sketch.params);
    fitToContainer(card.sketch, params, env);
    env.params = params;
    card.resize = resize;
    card.ctx = ctx;
    card.env = env;
    card.params = params;

    card.sketch.setup?.(ctx, params, env);
    const loop = createLoop(env, (env) => card.sketch.draw?.(ctx, params, env));
    card.loop = loop;
    loop.start();
  }

  // サムネイルを10秒ごとにリセット（溜まり過ぎ・静止を防ぎ、常に動きを保つ）。
  setInterval(() => {
    for (const card of cards) {
      if (!card.loop) continue;
      card.loop.reset();
      card.ctx.clearRect(0, 0, card.env.width, card.env.height);
      card.sketch.setup?.(card.ctx, card.params, card.env);
    }
  }, 10000);
});

// ウィンドウリサイズで各カードを追従させる。
let timer = 0;
window.addEventListener("resize", () => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    for (const card of cards) {
      card.resize?.();
      // ノイズ系などサイズ依存の初期化が必要なものは再 setup。
      card.sketch.setup?.(card.ctx, card.params, card.env);
    }
  }, 150);
});
