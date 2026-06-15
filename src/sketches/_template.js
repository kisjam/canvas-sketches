// スケッチのテンプレート。これをコピーして新しいスケッチを作る。
// 各スケッチは下記の形を持つオブジェクトを default export する。
//
//   id      : 一意なID（localStorage キーや切替に使う）
//   name    : セレクトに表示される名前
//   params  : 汎用パラメータ UI のスキーマ（src/ui/controls.js 参照）
//   setup   : 初期化（リスタート時にも呼ばれる）
//   draw    : 毎フレーム描画
//   resize  : リサイズ時（任意）
//   onParamChange : パラメータ変更時（任意。再構築が必要なときに使う）
//   dispose : 破棄時のクリーンアップ（任意）
//
// 引数:
//   ctx    : CanvasRenderingContext2D
//   p      : パラメータ値オブジェクト（params の key がそのまま入る）
//   env    : { width, height, dpr, t, dt, frame } 共有状態

export default {
  id: "template",
  name: "テンプレート",

  params: [
    { type: "group", label: "基本" },
    { type: "color", key: "bg", label: "背景", value: "#0d1014" },
    { type: "color", key: "fg", label: "前景", value: "#56b6c2" },
    { type: "range", key: "size", label: "サイズ", min: 4, max: 200, step: 1, value: 60 },
    { type: "range", key: "speed", label: "速度", min: 0, max: 5, step: 0.1, value: 1 },
  ],

  setup(ctx, p, env) {
    // 必要な状態をここで初期化する。
  },

  draw(ctx, p, env) {
    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, env.width, env.height);

    const cx = env.width / 2;
    const cy = env.height / 2;
    const r = p.size * (1 + 0.3 * Math.sin(env.t * p.speed));

    ctx.fillStyle = p.fg;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  },
};
