// スケッチの登録。新しいスケッチを作ったらここに import して配列へ追加する。
// 配列の先頭が初期表示になる。

import particles from "./particles.js";
import flowField from "./flowField.js";
import waves from "./waves.js";
import contourBands from "./contourBands.js";
import neonContours from "./neonContours.js";
import fluid from "./fluid.js";

export const sketches = [neonContours, fluid, contourBands, particles, flowField, waves];
