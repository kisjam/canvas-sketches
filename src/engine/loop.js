// requestAnimationFrame ベースの描画ループ。
// env に t（経過秒）, dt（フレーム差分秒）, frame（通算フレーム数）を書き込み、
// 毎フレーム onFrame(env) を呼ぶ。再生/停止/リセットを制御できる。

export function createLoop(env, onFrame) {
  let raf = 0;
  let last = 0;

  function tick(now) {
    raf = requestAnimationFrame(tick);
    if (!last) last = now;
    // タブ復帰時などの巨大な dt を防ぐためクランプする。
    env.dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    env.t += env.dt;
    env.frame++;
    onFrame(env);
  }

  return {
    start() {
      if (raf) return;
      last = 0;
      raf = requestAnimationFrame(tick);
    },
    stop() {
      cancelAnimationFrame(raf);
      raf = 0;
    },
    get running() {
      return !!raf;
    },
    // 時間を 0 に戻す（スケッチの再初期化と組み合わせて使う）。
    reset() {
      env.t = 0;
      env.frame = 0;
      last = 0;
    },
  };
}
