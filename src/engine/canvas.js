// Canvas のセットアップと devicePixelRatio 対応のリサイズを担う。
// env オブジェクトは描画ループからも共有され、サイズ・時間情報を持つ。

export function setupCanvas(canvas) {
  const ctx = canvas.getContext("2d");

  // ループ側で時間（t/dt/frame）を書き込むので、ここではサイズだけ初期化する。
  const env = {
    canvas,
    ctx,
    width: 0,
    height: 0,
    dpr: 1,
    t: 0,
    dt: 0,
    frame: 0,
    params: {},
  };

  // CSS ピクセルで描けるように DPR 分だけ内部解像度を上げ、transform で吸収する。
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    env.width = w;
    env.height = h;
    env.dpr = dpr;
  }

  resize();
  return { ctx, env, resize };
}
