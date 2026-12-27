/* 六级单词网页版：与桌面版一致的出题/错词权重规则（纯逻辑，可单独测试）。 */
(function (root) {
  "use strict";

  var DAILY = 10;

  function pad2(n) { return n < 10 ? "0" + n : String(n); }

  /** 用访问者电脑的本地日期，格式 YYYY-MM-DD。 */
  function dateKey(d) {
    d = d || new Date();
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  function newState(total) {
    return { version: 1, pointer: total, day: null, today: [], done: false, wrong: {} };
  }

  /** 读取 localStorage 后做一次温和的清洗，避免旧数据/损坏数据让页面白屏。 */
  function normalize(raw, total) {
    var s = newState(total);
    if (!raw || typeof raw !== "object") return s;
    if (typeof raw.pointer === "number" && isFinite(raw.pointer)) {
      s.pointer = Math.max(0, Math.min(total, Math.floor(raw.pointer)));
    }
    s.day = typeof raw.day === "string" ? raw.day : null;
    s.done = raw.done === true;
    if (Array.isArray(raw.today)) {
      s.today = raw.today.filter(function (i) {
        return typeof i === "number" && i % 1 === 0 && i >= 0 && i < total;
      });
    }
    if (raw.wrong && typeof raw.wrong === "object") {
      Object.keys(raw.wrong).forEach(function (key) {
        var i = Number(key), n = Math.floor(Number(raw.wrong[key]));
        if (i % 1 === 0 && i >= 0 && i < total && n > 0) s.wrong[i] = n;
      });
    }
    return s;
  }

  /**
   * 到新的一天就从词表“末尾”取 10 个（和桌面版 d1 的消耗顺序一致）。
   * 同一天再调用不会换批。返回 true 表示确实取了新的一批。
   */
  function ensureToday(state, total, today) {
    if (state.day === today) return false;
    var end = Math.min(state.pointer, total);
    var start = Math.max(0, end - DAILY);
    state.today = [];
    for (var i = start; i < end; i++) state.today.push(i);
    state.pointer = start;
    state.day = today;
    state.done = false;
    return true;
  }

  function wrongTotal(state) {
    return Object.keys(state.wrong).reduce(function (sum, k) { return sum + state.wrong[k]; }, 0);
  }

  /** 新词检测：答对写 2 份，答错写 10 份（同桌面版 part1）。 */
  function applyNewResult(state, index, correct) {
    state.wrong[index] = (state.wrong[index] || 0) + (correct ? 2 : 10);
  }

  /** 错词复习：答对删 2 份，答错加 1 份（同桌面版 part2）。 */
  function applyReviewResult(state, index, correct) {
    if (correct) {
      var left = (state.wrong[index] || 0) - 2;
      if (left > 0) state.wrong[index] = left; else delete state.wrong[index];
    } else {
      state.wrong[index] = (state.wrong[index] || 0) + 1;
    }
  }

  /** 按份数加权，随机抽最多 n 个不同的错词（同桌面版 d2：份数越多越容易被抽到）。 */
  function pickWrong(state, random, n) {
    random = random || Math.random;
    var pool = Object.keys(state.wrong).map(function (k) {
      return { index: Number(k), weight: state.wrong[k] };
    }).filter(function (x) { return x.weight > 0; });
    var out = [];
    var target = Math.min(n || DAILY, pool.length);
    while (out.length < target && pool.length) {
      var total = pool.reduce(function (sum, x) { return sum + x.weight; }, 0);
      var r = random() * total;
      var j = 0;
      while (j < pool.length - 1 && r >= pool[j].weight) { r -= pool[j].weight; j++; }
      out.push(pool[j].index);
      pool.splice(j, 1);
    }
    return out;
  }

  /** 四个选项：正确释义 + 3 个来自完整汉语库的干扰项，打乱顺序。 */
  function optionsFor(words, correctIndex, random) {
    random = random || Math.random;
    var correct = words[correctIndex][1];
    var options = [{ text: correct, correct: true }];
    var seen = {};
    seen[correct] = true;
    var guard = 0;
    while (options.length < 4 && guard < 100000) {
      guard++;
      var candidate = words[Math.floor(random() * words.length)][1];
      if (!seen[candidate]) {
        seen[candidate] = true;
        options.push({ text: candidate, correct: false });
      }
    }
    for (var i = options.length - 1; i > 0; i--) {
      var j = Math.floor(random() * (i + 1));
      var tmp = options[i]; options[i] = options[j]; options[j] = tmp;
    }
    return options;
  }

  root.Cet6Model = {
    DAILY: DAILY,
    dateKey: dateKey,
    newState: newState,
    normalize: normalize,
    ensureToday: ensureToday,
    wrongTotal: wrongTotal,
    applyNewResult: applyNewResult,
    applyReviewResult: applyReviewResult,
    pickWrong: pickWrong,
    optionsFor: optionsFor
  };
  if (typeof module !== "undefined" && module.exports) module.exports = root.Cet6Model;
})(typeof window !== "undefined" ? window : globalThis);
