// シード可能な擬似乱数（共有シングルトン）。
// setSeed() で乱数列とノイズの置換表を同時に作り直すので、
// 同じシードなら粒子配置もノイズ模様も再現できる。
//
// スケッチ内では Math.random() の代わりに rand() / randRange() などを使うこと。
// （Math.random() を使うとシードを変えても結果が変わらない＝再現できない）

import { seedNoise } from "./noise.js";

let _seed = "1";
let _rand = mulberry32(hashSeed(_seed));

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 文字列/数値シード → uint32（FNV-1a）。
function hashSeed(s) {
  s = String(s);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function setSeed(s) {
  _seed = String(s);
  const h = hashSeed(_seed);
  _rand = mulberry32(h);
  seedNoise(h); // ノイズの置換表も同じシードで作り直す
}

export const getSeed = () => _seed;

export const rand = () => _rand();
export const randRange = (min, max) => min + _rand() * (max - min);
export const randInt = (min, max) => Math.floor(randRange(min, max + 1));
export const pick = (arr) => arr[Math.floor(_rand() * arr.length)];

export default { setSeed, getSeed, rand, randRange, randInt, pick };
