// ネオン等高線（束）。
// ドメインワープした Perlin ノイズ場の等高線を「多数の近接レベル」で密に描くと、
// 平行線が束になって流れる＝参考映像（supercell「Ex-Otogibanashi」MV）の質感になる。
// マーチングスクエア → 端点をつないでポリライン化 → Catmull-Rom で滑らかに描く。
// 既定は「明地・単色」（冷たい白地にビビッドな青）。暗地ネオン配色にも切り替え可能。

import { fbm } from "../engine/noise.js";

const TAU = Math.PI * 2;
let field = new Float32Array(0);
let cols = 0;
let rows = 0;

export default {
  id: "neon",
  name: "ネオン等高線",

  params: [
    { type: "group", label: "等高線（束）" },
    { type: "range", key: "groups", label: "束の数", min: 3, max: 28, step: 1, value: 5 },
    { type: "range", key: "perGroup", label: "束の本数", min: 1, max: 10, step: 1, value: 4 },
    { type: "range", key: "tight", label: "束内の間隔", min: 0.002, max: 0.04, step: 0.001, value: 0.01 },
    { type: "range", key: "size", label: "形の大きさ", min: 0.4, max: 6, step: 0.1, value: 0.8 },
    { type: "range", key: "octaves", label: "ディテール", min: 1, max: 4, step: 1, value: 2 },
    { type: "range", key: "stretch", label: "横の伸び", min: 1, max: 4, step: 0.1, value: 1.8 },
    { type: "range", key: "warp", label: "歪み", min: 0, max: 3, step: 0.05, value: 0 },
    { type: "range", key: "evolve", label: "時間変化", min: 0, max: 0.4, step: 0.01, value: 0.1 },
    { type: "range", key: "detail", label: "細かさ(px)", min: 6, max: 20, step: 1, value: 6 },
    { type: "group", label: "配色" },
    {
      type: "select",
      key: "mode",
      label: "配色モード",
      options: [
        { value: "ink", label: "明地・単色" },
        { value: "neon", label: "暗地ネオン" },
      ],
      value: "ink",
    },
    { type: "color", key: "bg", label: "背景", value: "#eef2f7" },
    { type: "color", key: "lineColor", label: "線の色(明地)", value: "#1466ff" },
    { type: "range", key: "colorBands", label: "色の周期(暗地)", min: 1, max: 6, step: 1, value: 2 },
    { type: "range", key: "hueShift", label: "色相シフト(暗地)", min: 0, max: 6.28, step: 0.1, value: 4 },
    { type: "range", key: "magenta", label: "マゼンタ間隔(暗地)", min: 0, max: 16, step: 1, value: 6 },
    { type: "range", key: "lineW", label: "線の太さ", min: 0.5, max: 3, step: 0.5, value: 1.5 },
    { type: "range", key: "glow", label: "グロー", min: 0, max: 1, step: 0.05, value: 0 },
    { type: "group", label: "デバッグ" },
    { type: "checkbox", key: "showVerts", label: "頂点を表示", value: false },
    { type: "checkbox", key: "showHeat", label: "スカラー場ヒートマップ", value: false },
    { type: "checkbox", key: "showBands", label: "レベル塗り分け", value: false },
    { type: "checkbox", key: "showGrid", label: "格子を表示", value: false },
    { type: "checkbox", key: "showPoly", label: "ポリライン色分け", value: false },
  ],

  draw(ctx, p, env) {
    const W = env.width;
    const H = env.height;

    // --- 背景 ---
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, W, H);

    // --- ノイズ場（ドメインワープ＋横方向に引き伸ばし） ---
    const cell = p.detail;
    cols = Math.ceil(W / cell) + 1;
    rows = Math.ceil(H / cell) + 1;
    if (field.length < cols * rows) field = new Float32Array(cols * rows);

    const base = 0.0016 / p.size; // 大きさが上がるほど低周波＝大きな形に
    const sx = base / p.stretch; // x 方向を低周波にして横長に
    const sy = base;
    const z = env.t * p.evolve;
    const w = p.warp;
    const oct = p.octaves | 0; // fbm のオクターブ（少ないほど滑らか）
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const x = i * cell;
        const y = j * cell;
        const qx = fbm(x * sx, y * sy, z, oct);
        const qy = fbm(x * sx + 5.2, y * sy + 1.3, z, oct);
        field[j * cols + i] = fbm(x * sx + w * qx, y * sy + w * qy, z * 0.5 + 10, oct);
      }
    }

    // --- デバッグ背景（等高線の下に敷く。通常合成） ---
    if (p.showHeat) drawHeat(ctx, cell);
    if (p.showBands) drawBands(ctx, cell, p);
    if (p.showGrid) drawGrid(ctx, cell);

    // 明地・単色＝通常合成、暗地ネオン＝加算合成。
    const ink = p.mode === "ink";
    ctx.globalCompositeOperation = ink ? "source-over" : "lighter";

    // 等高線：レベルを束（クラスタ）に配置して、近接した平行線の帯にする。
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const groups = p.groups;
    const per = p.perGroup;
    const half = (per - 1) / 2;
    const mainA = ink ? 0.95 : 0.85;
    const verts = p.showVerts ? [] : null; // 頂点表示用に座標を集める
    let polyIdx = 0; // ポリライン色分け用カウンタ
    for (let g = 0; g < groups; g++) {
      const center = 0.16 + (0.68 * (g + 0.5)) / groups;
      const { h, s, li } = ink ? inkColor(p, g, groups) : groupColor(g, groups, p);

      for (let k = 0; k < per; k++) {
        const thr = center + (k - half) * p.tight;
        if (thr <= 0.02 || thr >= 0.98) continue;
        const lines = traceContours(thr, cell); // 平滑化前のポリライン

        if (p.showPoly) {
          // つながった線ごとに別色で描く（stitch の結果が見える）。
          ctx.lineWidth = p.lineW;
          for (const pts of lines) {
            const pp = new Path2D();
            addSmooth(pp, pts);
            ctx.strokeStyle = `hsl(${(polyIdx * 47) % 360},90%,58%)`;
            ctx.stroke(pp);
            polyIdx++;
          }
        } else {
          const path = new Path2D();
          for (const pts of lines) addSmooth(path, pts);

          if (p.glow > 0) {
            ctx.strokeStyle = `hsla(${h},${s}%,${li}%,${0.1 * p.glow})`;
            ctx.lineWidth = p.lineW + 5 * p.glow;
            ctx.stroke(path);
          }
          ctx.strokeStyle = `hsla(${h},${s}%,${li}%,${mainA})`;
          ctx.lineWidth = p.lineW;
          ctx.stroke(path);
        }

        if (verts) for (const pts of lines) for (const pt of pts) verts.push(pt);
      }
    }

    // --- デバッグ表示（常に通常合成で上描き） ---
    if (verts) {
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "rgba(255,70,70,0.95)";
      for (const pt of verts) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 1.6, 0, TAU);
        ctx.fill();
      }
    }

    ctx.globalCompositeOperation = "source-over";
  },
};

// スカラー場ヒートマップ：場の値(0..1)をセルごとに濃淡で塗る。等高線が切っている「高さ」が見える。
function drawHeat(ctx, cell) {
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      let v = field[j * cols + i];
      v = v < 0 ? 0 : v > 1 ? 1 : v;
      const g = Math.round(v * 255);
      ctx.fillStyle = `rgb(${g},${g},${g})`;
      ctx.fillRect(i * cell, j * cell, cell + 1, cell + 1);
    }
  }
}

// レベル塗り分け（地形図風）：場の値を段に量子化してセルを塗る。「しきい値の帯」が見える。
function drawBands(ctx, cell, p) {
  const g = Math.max(2, p.groups);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const v = field[j * cols + i];
      const f = Math.max(0, Math.min(0.999, (v - 0.16) / 0.68));
      const band = Math.floor(f * g);
      const t = band / (g - 1);
      ctx.fillStyle = `hsl(205,45%,${Math.round(16 + t * 52)}%)`;
      ctx.fillRect(i * cell, j * cell, cell + 1, cell + 1);
    }
  }
}

// 格子：マーチングスクエアの計算セルを薄く描く。解像度と生成単位が見える。
function drawGrid(ctx, cell) {
  ctx.strokeStyle = "rgba(128,140,150,0.22)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  const w = (cols - 1) * cell;
  const h = (rows - 1) * cell;
  for (let i = 0; i < cols; i++) {
    const x = i * cell;
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let j = 0; j < rows; j++) {
    const y = j * cell;
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();
}

// 明地・単色モードの色：指定した青を基準に、束ごとに明度を少し揺らして奥行きを出す。
function inkColor(p, g, groups) {
  const base = hexToHsl(p.lineColor);
  const f = groups <= 1 ? 0 : g / (groups - 1);
  const li = Math.max(22, Math.min(72, base.l + Math.sin(f * Math.PI * 3) * 7));
  return { h: Math.round(base.h), s: Math.round(base.s), li: Math.round(li) };
}

function hexToHsl(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const gg = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, gg, b);
  const min = Math.min(r, gg, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let s = 0;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === r) h = ((gg - b) / d) % 6;
    else if (max === gg) h = (b - r) / d + 2;
    else h = (r - gg) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: s * 100, l: l * 100 };
}

// 束ごとの色：シアン〜青〜緑を周期的に、まばらにマゼンタ。
function groupColor(g, groups, p) {
  if (p.magenta > 0 && g % p.magenta === Math.floor(p.magenta / 2)) {
    return { h: 322, s: 95, li: 64 };
  }
  const f = groups <= 1 ? 0 : g / (groups - 1);
  // 150(緑)〜220(シアン/青) を行き来。
  const h = 150 + 70 * (0.5 + 0.5 * Math.sin(f * TAU * p.colorBands + p.hueShift));
  return { h: Math.round(h), s: 92, li: 62 };
}

// ============================================================
// 等高線（マーチングスクエア → 端点接続 → Catmull-Rom 平滑化）
// ============================================================

function traceContours(thr, cell) {
  const nodes = new Map();
  const keyOf = (x, y) => x + "_" + y;
  const addNode = (x, y) => {
    const k = keyOf(x, y);
    if (!nodes.has(k)) nodes.set(k, { x, y, links: [] });
    return k;
  };
  const addSeg = (ax, ay, bx, by) => {
    const ka = addNode(ax, ay);
    const kb = addNode(bx, by);
    if (ka === kb) return;
    nodes.get(ka).links.push(kb);
    nodes.get(kb).links.push(ka);
  };

  for (let j = 0; j < rows - 1; j++) {
    for (let i = 0; i < cols - 1; i++) {
      const tl = field[j * cols + i];
      const tr = field[j * cols + i + 1];
      const br = field[(j + 1) * cols + i + 1];
      const bl = field[(j + 1) * cols + i];

      const c = [];
      if (tl >= thr !== tr >= thr) c.push((i + (thr - tl) / (tr - tl)) * cell, j * cell);
      if (tr >= thr !== br >= thr) c.push((i + 1) * cell, (j + (thr - tr) / (br - tr)) * cell);
      if (bl >= thr !== br >= thr) c.push((i + (thr - bl) / (br - bl)) * cell, (j + 1) * cell);
      if (tl >= thr !== bl >= thr) c.push(i * cell, (j + (thr - tl) / (bl - tl)) * cell);

      if (c.length === 4) addSeg(c[0], c[1], c[2], c[3]);
      else if (c.length === 8) {
        addSeg(c[0], c[1], c[2], c[3]);
        addSeg(c[4], c[5], c[6], c[7]);
      }
    }
  }

  const usedEdge = new Set();
  const edgeId = (a, b) => (a < b ? a + "|" + b : b + "|" + a);
  const lines = [];
  const starts = [...nodes.keys()].sort(
    (a, b) => nodes.get(a).links.length - nodes.get(b).links.length
  );

  for (const start of starts) {
    for (const first of nodes.get(start).links) {
      if (usedEdge.has(edgeId(start, first))) continue;
      const line = [nodes.get(start)];
      let cur = start;
      let next = first;
      while (next !== null && !usedEdge.has(edgeId(cur, next))) {
        usedEdge.add(edgeId(cur, next));
        line.push(nodes.get(next));
        const links = nodes.get(next).links;
        cur = next;
        next = null;
        for (const l of links) {
          if (!usedEdge.has(edgeId(cur, l))) {
            next = l;
            break;
          }
        }
      }
      if (line.length >= 2) lines.push(line);
    }
  }
  return lines;
}

function addSmooth(path, pts) {
  const n = pts.length;
  if (n < 2) return;
  if (n === 2) {
    path.moveTo(pts[0].x, pts[0].y);
    path.lineTo(pts[1].x, pts[1].y);
    return;
  }
  path.moveTo(pts[0].x, pts[0].y);
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    path.bezierCurveTo(c1x, c1y, c2x, c2y, p2.x, p2.y);
  }
}
