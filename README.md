# Canvas Sketches

Canvas でスケッチを量産するための、ビルド不要・依存ゼロ（バニラ JS + ES Modules）の試作環境。
スケッチの切り替え、汎用パラメータ調整 UI、PNG 保存、パラメータの自動保存を備える。

## 起動

ES Modules を使うため `file://` 直開きでは動かない。任意の静的サーバで配信する。

```bash
cd canvas-sketches

# どれか一つ
python3 -m http.server 8000      # → http://localhost:8000
npx -y serve .                   # → 表示された URL
# VS Code なら Live Server 拡張でも可
```

`npm run dev` でも起動できる（内部で `npx serve` を呼ぶだけ）。

## 操作

| キー / UI | 動作 |
|---|---|
| 右上セレクト | スケッチ切り替え |
| `Space` / ⏸▶ | 再生 / 一時停止 |
| `R` / ⟲ | リスタート（時間と状態を初期化） |
| `S` / ⤓ PNG | 現在のキャンバスを PNG 保存 |
| 初期化ボタン | パラメータを既定値へ戻す |
| `H` / ≡ | パネル開閉 |

パラメータはスケッチごとに `localStorage` へ自動保存され、次回も復元される。

### シード

パネルの `seed` 欄で乱数シードを指定できる。**同じシードなら粒子配置もノイズ模様も同じ結果**になり、再現・共有できる。🎲 ボタンでランダムなシードに切り替わる。シードは `localStorage` に保存され、`index.html?seed=42` のように URL でも指定できる（PNG のファイル名にもシードが入る）。

スケッチ内でランダムを使うときは `Math.random()` ではなく `src/engine/rng.js` の `rand()` / `randRange()` / `randInt()` / `pick()` を使うこと。これらはシードに従う（`Math.random()` を使うとシードを変えても結果が変わらない）。ノイズ（`noise.js`）もシードに連動する。

### 一覧（ギャラリー）

`gallery.html` を開くと全スケッチをサムネイルでライブ表示できる。カードをクリックすると
`index.html?sketch=<id>` でそのスケッチが開く。パネル右上の `⊞` からも一覧へ移動できる。

## 新しいスケッチを作る

1. `src/sketches/_template.js` をコピーして `src/sketches/mySketch.js` を作る。
2. `id` / `name` を変更し、`params` と `draw` を実装する。
3. `src/sketches/index.js` に import を追加する。

```js
import mySketch from "./mySketch.js";
export const sketches = [mySketch, /* ... */];
```

### スケッチの形

```js
export default {
  id: "my-sketch",          // 一意なID
  name: "マイスケッチ",       // セレクト表示名
  params: [ /* UI スキーマ */ ],
  setup(ctx, p, env) {},     // 初期化（リスタート時も呼ばれる）
  draw(ctx, p, env) {},      // 毎フレーム描画
  resize(ctx, p, env) {},    // 任意: リサイズ時
  onParamChange(ctx, p, env, key) {}, // 任意: パラメータ変更時
  dispose(ctx, p, env) {},   // 任意: 破棄時
};
```

- `ctx` … `CanvasRenderingContext2D`
- `p` … パラメータ値オブジェクト（`params` の `key` がそのまま入る）
- `env` … `{ width, height, dpr, t, dt, frame, params }`
  - `t` 経過秒 / `dt` フレーム差分秒 / `frame` 通算フレーム数
  - 座標は CSS ピクセル（DPR は内部で吸収済み）

## パラメータ UI スキーマ

`params` はコントロール定義の配列。`key` の値が `p` に入る。

| type | 主なオプション | 用途 |
|---|---|---|
| `range` | `min` `max` `step` `value` | スライダー（数値） |
| `number` | `min` `max` `step` `value` | 数値入力 |
| `color` | `value`（`#rrggbb`） | カラーピッカー |
| `checkbox` | `value`（bool） | ON/OFF |
| `select` | `options` `value` | 選択（`["a","b"]` か `[{value,label}]`） |
| `text` | `value` `placeholder` | 文字列入力 |
| `button` | `label` `onClick(values)` | アクション実行 |
| `group` | `label` | 見出し（区切り） |
| `separator` | — | 罫線 |

例:

```js
params: [
  { type: "group", label: "動き" },
  { type: "range", key: "speed", label: "速度", min: 0, max: 5, step: 0.1, value: 1 },
  { type: "color", key: "fg", label: "色", value: "#56b6c2" },
  { type: "checkbox", key: "trail", label: "残像", value: true },
  { type: "button", label: "再配置", onClick: (v) => { /* v は現在値 */ } },
],
```

## 構成

```
canvas-sketches/
├── index.html               スケッチ本体（1つを全画面表示）
├── gallery.html             一覧ページ
├── src/
│   ├── main.js              アプリ結線・トランスポート・ショートカット
│   ├── gallery.js           一覧（全スケッチのライブサムネイル）
│   ├── engine/
│   │   ├── canvas.js        DPR 対応セットアップ／リサイズ
│   │   ├── loop.js          rAF ループ（t/dt/frame）
│   │   └── noise.js         Perlin ノイズ（fbm つき）
│   ├── ui/
│   │   ├── controls.js      汎用パラメータ UI
│   │   └── style.css
│   └── sketches/
│       ├── index.js         スケッチ登録
│       ├── _template.js     コピー元テンプレート
│       ├── neonContours.js  ネオン等高線（ノイズ場の等高線を束で描く / 明地・暗地）
│       ├── fluid.js         流体 8bit（Stable Fluids をマス目レンダー）
│       ├── contourBands.js  等高線バンド（トポグラフィック）
│       ├── particles.js
│       ├── flowField.js
│       └── waves.js
└── README.md
```
