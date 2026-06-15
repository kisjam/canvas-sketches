// アプリ本体。エンジン（canvas/loop）・UI（controls）・スケッチ登録を結線する。

import { setupCanvas } from "./engine/canvas.js";
import { createLoop } from "./engine/loop.js";
import { createGUI } from "./ui/controls.js";
import { sketches } from "./sketches/index.js";
import { setSeed, getSeed } from "./engine/rng.js";

const canvas = document.getElementById("c");
const { ctx, env, resize: resizeCanvas } = setupCanvas(canvas);

// DOM 参照
const selectEl = document.getElementById("sketch-select");
const controlsEl = document.getElementById("controls");
const fpsEl = document.getElementById("fps");
const panelEl = document.getElementById("panel");
const seedInput = document.getElementById("seed-input");

let current = null; // 現在のスケッチモジュール
let gui = null; // 現在の GUI インスタンス

// --- スケッチ選択肢を構築 ---
for (const s of sketches) {
  const opt = document.createElement("option");
  opt.value = s.id;
  opt.textContent = s.name;
  selectEl.appendChild(opt);
}

// --- スケッチ読み込み ---
function loadSketch(id, { restart = false } = {}) {
  const next = sketches.find((s) => s.id === id) || sketches[0];

  if (current?.dispose) current.dispose(ctx, gui?.values ?? {}, env);
  gui?.destroy();

  current = next;
  selectEl.value = current.id;

  gui = createGUI(controlsEl, current.params || [], {
    storageKey: `sketch:${current.id}`,
    onChange: (key) => {
      current.onParamChange?.(ctx, gui.values, env, key);
    },
  });

  // env.params を通じてスケッチ・ボタンから値を参照できるようにする。
  env.params = gui.values;

  loop.reset();
  resizeCanvas();
  clear();
  current.setup?.(ctx, gui.values, env);

  if (!restart) localStorage.setItem("lastSketch", current.id);
}

function clear() {
  ctx.clearRect(0, 0, env.width, env.height);
}

// --- 描画ループ ---
let fpsAccum = 0;
let fpsCount = 0;

const loop = createLoop(env, (env) => {
  current?.draw?.(ctx, gui.values, env);

  // FPS をおよそ 0.5 秒ごとに更新。
  fpsAccum += env.dt;
  fpsCount++;
  if (fpsAccum >= 0.5) {
    const fps = Math.round(fpsCount / fpsAccum);
    fpsEl.textContent = `${fps} fps`;
    fpsAccum = 0;
    fpsCount = 0;
  }
});

// --- トランスポート操作 ---
function toggle() {
  if (loop.running) {
    loop.stop();
    setToggleLabel(false);
  } else {
    loop.start();
    setToggleLabel(true);
  }
}

function setToggleLabel(running) {
  document.getElementById("btn-toggle").textContent = running ? "⏸" : "▶";
}

function restart() {
  loadSketch(current.id, { restart: true });
  if (!loop.running) loop.start();
  setToggleLabel(true);
}

function savePNG() {
  const link = document.createElement("a");
  link.download = `${current.id}-seed${getSeed()}-${Date.now()}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

// シードを適用し、乱数・ノイズを作り直してスケッチを再生成する。
function applySeed(value, { restartNow = true } = {}) {
  setSeed(value);
  seedInput.value = getSeed();
  localStorage.setItem("seed", getSeed());
  if (restartNow) restart();
}

function resetParams() {
  gui.reset();
  restart();
}

function togglePanel() {
  panelEl.classList.toggle("is-hidden");
}

// --- イベント結線 ---
selectEl.addEventListener("change", () => loadSketch(selectEl.value));

document.querySelector(".panel__transport").addEventListener("click", (e) => {
  const act = e.target.closest("button")?.dataset.act;
  if (act === "toggle") toggle();
  else if (act === "restart") restart();
  else if (act === "save") savePNG();
  else if (act === "reset") resetParams();
});

document.getElementById("panel-handle").addEventListener("click", togglePanel);

seedInput.addEventListener("change", () => applySeed(seedInput.value));
document
  .getElementById("seed-random")
  .addEventListener("click", () =>
    applySeed(Math.floor(Math.random() * 1e9).toString())
  );

window.addEventListener("keydown", (e) => {
  // 入力中はショートカットを無効化。
  if (e.target.matches("input, select, textarea")) return;
  switch (e.key.toLowerCase()) {
    case " ":
      e.preventDefault();
      toggle();
      break;
    case "r":
      restart();
      break;
    case "s":
      savePNG();
      break;
    case "h":
      togglePanel();
      break;
  }
});

// リサイズ対応（デバウンス）。
let resizeTimer = 0;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    resizeCanvas();
    current?.resize?.(ctx, gui.values, env);
  }, 120);
});

// --- 起動 ---
const query = new URLSearchParams(location.search);

// シードを最初に確定させる（setup より前に乱数・ノイズを揃える）。
// 優先順: URL の ?seed= → localStorage → 既定 "1"。
applySeed(query.get("seed") ?? localStorage.getItem("seed") ?? "1", {
  restartNow: false,
});

// URL の ?sketch=<id> が最優先（ギャラリーからの遷移）。次に前回のスケッチ。
const urlSketch = query.get("sketch");
const last = localStorage.getItem("lastSketch");
const startId =
  urlSketch && sketches.some((s) => s.id === urlSketch)
    ? urlSketch
    : last && sketches.some((s) => s.id === last)
      ? last
      : sketches[0].id;
loadSketch(startId);
loop.start();
setToggleLabel(true);
