/* 六级单词网页版：页面交互 + localStorage 进度保存。词库在 data.js，规则在 model.js。 */
(function () {
  "use strict";

  var WORDS = window.CET6_WORDS;
  var M = window.Cet6Model;
  var STORAGE_KEY = "cet6-wordbook-v1-2772";

  var $ = function (id) { return document.getElementById(id); };
  var dateEl = $("date"), coreEl = $("coreCount"), wrongEl = $("wrongCount");
  var titleEl = $("todayTitle"), listEl = $("studyList");
  var checkBtn = $("checkBtn"), reviewBtn = $("reviewBtn"), resetBtn = $("resetBtn");
  var statusEl = $("status"), storageWarn = $("storageWarn");
  var overlay = $("quizOverlay"), progressEl = $("quizProgress"), wordEl = $("quizWord");
  var optionsEl = $("quizOptions"), feedbackEl = $("quizFeedback"), nextBtn = $("nextBtn");

  var state;
  var session = null;
  var storageOk = true;

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return M.normalize(JSON.parse(raw), WORDS.length);
    } catch (err) {
      storageOk = false;
    }
    return M.newState(WORDS.length);
  }

  function saveState() {
    if (!storageOk) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      storageOk = false;
      storageWarn.hidden = false;
    }
  }

  function defaultStatus() {
    if (state.done) return "今日新词已学完，明天再来吧。";
    if (!state.today.length) return "核心词表里暂时没有新词了。";
    return "先背今日新词，准备好了再点“开始检测”。";
  }

  function setStatus(text, ok) {
    statusEl.textContent = text;
    statusEl.className = "status" + (ok ? " ok" : "");
  }

  function renderStats() {
    dateEl.textContent = state.day || M.dateKey();
    coreEl.textContent = String(state.pointer);
    wrongEl.textContent = String(M.wrongTotal(state));
  }

  function renderToday() {
    listEl.replaceChildren();
    if (state.done) {
      titleEl.textContent = "今日新词 · 已学完";
      checkBtn.textContent = "今日已学完";
      var done = document.createElement("div");
      done.className = "done-message";
      done.textContent = "✓ 今日新词已学完，明天再来吧。";
      listEl.appendChild(done);
    } else if (!state.today.length) {
      titleEl.textContent = "今日新词";
      checkBtn.textContent = "开始检测";
      var empty = document.createElement("div");
      empty.className = "done-message";
      empty.textContent = "核心词表里暂时没有新词了。";
      listEl.appendChild(empty);
    } else {
      titleEl.textContent = "今日新词 · " + state.today.length + " 个";
      checkBtn.textContent = "开始检测";
      var fragment = document.createDocumentFragment();
      state.today.forEach(function (idx) {
        var row = document.createElement("div");
        row.className = "word-row";
        var en = document.createElement("span");
        en.className = "word-en";
        en.textContent = WORDS[idx][0];
        var cn = document.createElement("span");
        cn.className = "word-meaning";
        cn.textContent = WORDS[idx][1];
        row.appendChild(en);
        row.appendChild(cn);
        fragment.appendChild(row);
      });
      listEl.appendChild(fragment);
    }
    renderStats();
  }

  /** 跨过零点后再次操作/回到页面时自动换新一天；同一天不换。 */
  function syncDay() {
    if (M.ensureToday(state, WORDS.length, M.dateKey())) {
      saveState();
      renderToday();
      return true;
    }
    renderStats();
    return false;
  }

  // ------------------------------ 答题 ------------------------------

  function openQuestion() {
    var idx = session.queue[session.pos];
    progressEl.textContent = "第 " + (session.pos + 1) + " / " + session.queue.length + " 题";
    wordEl.textContent = WORDS[idx][0];
    feedbackEl.textContent = " ";
    feedbackEl.className = "feedback";
    nextBtn.disabled = true;
    nextBtn.textContent = session.pos === session.queue.length - 1 ? "查看成绩" : "继续";
    optionsEl.replaceChildren();
    session.nodes = [];
    M.optionsFor(WORDS, idx, Math.random).forEach(function (opt) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "option";
      btn.textContent = opt.text;
      btn.addEventListener("click", function () { choose(opt, btn); });
      optionsEl.appendChild(btn);
      session.nodes.push({ btn: btn, opt: opt });
    });
    session.locked = false;
    overlay.hidden = false;
    document.body.classList.add("modal-open");
    if (session.nodes.length) session.nodes[0].btn.focus();
  }

  function choose(opt, btn) {
    if (!session || session.locked) return;
    session.locked = true;
    session.nodes.forEach(function (node) {
      node.btn.disabled = true;
      if (node.opt.correct) node.btn.classList.add("correct");
      else if (node.btn === btn) node.btn.classList.add("wrong");
      else node.btn.classList.add("muted");
    });
    session.results.push(opt.correct);
    if (opt.correct) {
      session.correct++;
      feedbackEl.textContent = "✓ 回答正确";
      feedbackEl.className = "feedback ok";
    } else {
      var right = session.nodes.filter(function (node) { return node.opt.correct; })[0];
      feedbackEl.textContent = "✗ 回答错误，正确答案：" + (right ? right.opt.text : "");
      feedbackEl.className = "feedback bad";
    }
    nextBtn.disabled = false;
    nextBtn.focus();
  }

  function startQuiz(kind, queue) {
    if (!queue.length) return;
    session = { kind: kind, queue: queue, pos: 0, correct: 0, results: [], locked: true, nodes: [] };
    openQuestion();
  }

  function finishQuiz() {
    var done = session;
    session = null;
    if (done.kind === "new") {
      done.queue.forEach(function (idx, i) { M.applyNewResult(state, idx, done.results[i]); });
      state.done = true;
    } else {
      done.queue.forEach(function (idx, i) { M.applyReviewResult(state, idx, done.results[i]); });
    }
    saveState();
    overlay.hidden = true;
    document.body.classList.remove("modal-open");
    renderToday();
    if (done.kind === "new") {
      setStatus("检测完成：答对 " + done.correct + " / " + done.queue.length + " 题，今日新词已学完。", true);
    } else {
      setStatus("复习完成：答对 " + done.correct + " / " + done.queue.length + " 题", true);
    }
  }

  nextBtn.addEventListener("click", function () {
    if (!session || !session.locked) return;
    if (session.pos < session.queue.length - 1) {
      session.pos++;
      openQuestion();
    } else {
      finishQuiz();
    }
  });

  checkBtn.addEventListener("click", function () {
    syncDay();
    if (state.done) {
      setStatus("今日新词已学完，明天再来吧。");
      return;
    }
    if (!state.today.length) {
      setStatus("今天没有新词可检测。");
      return;
    }
    startQuiz("new", state.today.slice());
  });

  reviewBtn.addEventListener("click", function () {
    syncDay();
    if (M.wrongTotal(state) === 0) {
      setStatus("错误词库是空的，先学新词吧。");
      return;
    }
    startQuiz("review", M.pickWrong(state, Math.random, 10));
  });

  resetBtn.addEventListener("click", function () {
    if (!window.confirm("确定清空本机上的学习进度吗？\n今日新词、错词记录都会重置，明天从第一天重新开始。")) return;
    state = M.newState(WORDS.length);
    M.ensureToday(state, WORDS.length, M.dateKey());
    saveState();
    renderToday();
    setStatus(defaultStatus());
  });

  // 页面一直开着跨过零点时，回到页面会自动换到新一天。
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && syncDay()) setStatus(defaultStatus());
  });
  window.setInterval(function () { if (syncDay()) setStatus(defaultStatus()); }, 30000);

  // ------------------------------ 启动 ------------------------------
  state = loadState();
  M.ensureToday(state, WORDS.length, M.dateKey());
  saveState();
  if (!storageOk) storageWarn.hidden = false;
  renderToday();
  setStatus(defaultStatus());
})();
