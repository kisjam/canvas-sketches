// 汎用パラメータ調整 UI。
// スキーマ（コントロール定義の配列）から DOM を組み立て、値オブジェクトを管理する。
// localStorage への永続化、値変更時の onChange 通知、プログラムからの値更新に対応。
//
// スキーマ例:
//   [
//     { type: "group", label: "動き" },
//     { type: "range", key: "speed", label: "速度", min: 0, max: 5, step: 0.1, value: 1 },
//     { type: "number", key: "count", label: "数", min: 1, max: 999, step: 1, value: 100 },
//     { type: "color", key: "fg", label: "色", value: "#56b6c2" },
//     { type: "checkbox", key: "trail", label: "残像", value: true },
//     { type: "select", key: "mode", label: "モード", options: ["a", "b"], value: "a" },
//     { type: "button", label: "シャッフル", onClick: (values) => {} },
//     { type: "separator" },
//   ]

// スキーマから既定値だけを取り出す（UI を作らずに値が欲しいギャラリー用）。
export function schemaDefaults(schema = []) {
  const values = {};
  for (const def of schema) {
    if (def.key !== undefined) values[def.key] = def.value;
  }
  return values;
}

export function createGUI(container, schema = [], { storageKey, onChange } = {}) {
  container.innerHTML = "";

  const values = {};
  const setters = {}; // key -> DOM を値に追従させる関数

  // 永続化された値を読み込む。
  let saved = {};
  if (storageKey) {
    try {
      saved = JSON.parse(localStorage.getItem(storageKey) || "{}");
    } catch {
      saved = {};
    }
  }

  const persist = () => {
    if (!storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(values));
    } catch {
      /* quota などは無視 */
    }
  };

  // 値を確定し、永続化＋通知する。
  const commit = (key, val) => {
    values[key] = val;
    persist();
    onChange?.(key, val, values);
  };

  const initial = (def) => (def.key in saved ? saved[def.key] : def.value);

  for (const def of schema) {
    const el = buildControl(def, { initial, commit, values, setters });
    if (el) container.appendChild(el);
  }

  return {
    values,
    // プログラムから値を更新（DOM にも反映）。
    set(key, val, { silent = false } = {}) {
      values[key] = val;
      setters[key]?.(val);
      persist();
      if (!silent) onChange?.(key, val, values);
    },
    // 全コントロールを初期値へ戻し、永続データを破棄する。
    reset() {
      if (storageKey) localStorage.removeItem(storageKey);
      for (const def of schema) {
        if (!def.key) continue;
        values[def.key] = def.value;
        setters[def.key]?.(def.value);
      }
      onChange?.(null, null, values);
    },
    destroy() {
      container.innerHTML = "";
    },
  };
}

function buildControl(def, ctx) {
  switch (def.type) {
    case "group":
      return row("ctrl--group", def.label || "");
    case "separator":
      return row("ctrl--separator", "");
    case "range":
      return rangeControl(def, ctx);
    case "number":
      return numberControl(def, ctx);
    case "color":
      return colorControl(def, ctx);
    case "checkbox":
      return checkboxControl(def, ctx);
    case "select":
      return selectControl(def, ctx);
    case "text":
      return textControl(def, ctx);
    case "button":
      return buttonControl(def, ctx);
    default:
      console.warn("unknown control type:", def.type);
      return null;
  }
}

function row(cls, text) {
  const el = document.createElement("div");
  el.className = "ctrl " + cls;
  if (text) el.textContent = text;
  return el;
}

function labelEl(text) {
  const l = document.createElement("span");
  l.className = "ctrl__label";
  l.textContent = text;
  return l;
}

function rangeControl(def, { initial, commit, values, setters }) {
  const wrap = row("ctrl--range");
  const val0 = initial(def);
  values[def.key] = val0;

  const label = labelEl(def.label || def.key);
  const valOut = document.createElement("span");
  valOut.className = "ctrl__val";

  const input = document.createElement("input");
  input.type = "range";
  input.min = def.min ?? 0;
  input.max = def.max ?? 1;
  input.step = def.step ?? 0.01;
  input.value = val0;

  const fmt = (v) => (Number.isInteger(+input.step) ? `${v}` : (+v).toFixed(2));
  valOut.textContent = fmt(val0);

  input.addEventListener("input", () => {
    const v = parseFloat(input.value);
    valOut.textContent = fmt(v);
    commit(def.key, v);
  });

  setters[def.key] = (v) => {
    input.value = v;
    valOut.textContent = fmt(v);
  };

  wrap.append(label, valOut, input);
  return wrap;
}

function numberControl(def, { initial, commit, values, setters }) {
  const wrap = row("ctrl--number");
  const val0 = initial(def);
  values[def.key] = val0;

  const input = document.createElement("input");
  input.type = "number";
  if (def.min != null) input.min = def.min;
  if (def.max != null) input.max = def.max;
  input.step = def.step ?? 1;
  input.value = val0;

  input.addEventListener("input", () => {
    const v = input.value === "" ? "" : parseFloat(input.value);
    commit(def.key, v);
  });

  setters[def.key] = (v) => (input.value = v);
  wrap.append(labelEl(def.label || def.key), input);
  return wrap;
}

function colorControl(def, { initial, commit, values, setters }) {
  const wrap = row("ctrl--color");
  const val0 = initial(def);
  values[def.key] = val0;

  const input = document.createElement("input");
  input.type = "color";
  input.value = val0;
  input.addEventListener("input", () => commit(def.key, input.value));

  setters[def.key] = (v) => (input.value = v);
  wrap.append(labelEl(def.label || def.key), input);
  return wrap;
}

function checkboxControl(def, { initial, commit, values, setters }) {
  const wrap = row("ctrl--checkbox");
  const val0 = initial(def);
  values[def.key] = val0;

  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = !!val0;
  input.addEventListener("change", () => commit(def.key, input.checked));

  setters[def.key] = (v) => (input.checked = !!v);
  wrap.append(labelEl(def.label || def.key), input);
  return wrap;
}

function selectControl(def, { initial, commit, values, setters }) {
  const wrap = row("ctrl--select");
  const val0 = initial(def);
  values[def.key] = val0;

  const input = document.createElement("select");
  input.className = "ctrl__input";
  for (const opt of def.options || []) {
    const o = document.createElement("option");
    // options は ["a","b"] でも [{value,label}] でも可。
    const value = typeof opt === "object" ? opt.value : opt;
    const text = typeof opt === "object" ? opt.label ?? opt.value : opt;
    o.value = value;
    o.textContent = text;
    input.appendChild(o);
  }
  input.value = val0;
  input.addEventListener("change", () => commit(def.key, input.value));

  setters[def.key] = (v) => (input.value = v);
  wrap.append(labelEl(def.label || def.key), input);
  return wrap;
}

function textControl(def, { initial, commit, values, setters }) {
  const wrap = row("ctrl--text");
  const val0 = initial(def);
  values[def.key] = val0;

  const input = document.createElement("input");
  input.type = "text";
  input.value = val0 ?? "";
  if (def.placeholder) input.placeholder = def.placeholder;
  input.addEventListener("input", () => commit(def.key, input.value));

  setters[def.key] = (v) => (input.value = v ?? "");
  wrap.append(labelEl(def.label || def.key), input);
  return wrap;
}

function buttonControl(def, { values }) {
  const wrap = row("ctrl--button");
  const btn = document.createElement("button");
  btn.textContent = def.label || "実行";
  btn.addEventListener("click", () => def.onClick?.(values));
  wrap.appendChild(btn);
  return wrap;
}
