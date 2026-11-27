// FP 計算ドリルの画面。ページに <div id="drill" data-topic="taishoku"> の枠を置いて読み込む。
// data-topic="mix" なら全分野からランダムに出す。?q=<分野>-<番号> で同じ問題を再現できる(X で共有する用)。
// 入力はブラウザの外に送信しない。正解数は sessionStorage にだけ置く(読めなくても動く)。
(function () {
  "use strict";
  var D = window.FpDrill;
  var box = document.getElementById("drill");
  if (!D || !box) return;
  var pageTopic = box.getAttribute("data-topic");
  var topics = Object.keys(D.TOPICS);

  var $ = function (id) { return document.getElementById(id); };
  var yen = function (n) { return n.toLocaleString("ja-JP") + "円"; };
  function el(tag, text, cls) {
    var e = document.createElement(tag);
    if (text != null) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  }
  function randomSeed() {
    try {
      var a = new Uint32Array(1);
      window.crypto.getRandomValues(a);
      return a[0] % 1000000 + 1;
    } catch (e) {
      return Math.floor(Math.random() * 1000000) + 1;
    }
  }

  var score = { done: 0, ok: 0 };
  try {
    var saved = JSON.parse(sessionStorage.getItem("fpdrill-score-" + pageTopic) || "null");
    if (saved && typeof saved.done === "number") score = saved;
  } catch (e) { /* 使えなくても動く */ }
  function saveScore() {
    try { sessionStorage.setItem("fpdrill-score-" + pageTopic, JSON.stringify(score)); } catch (e) { /* 無視 */ }
    $("score").textContent = score.done ? "このページでの成績: " + score.done + "問中 " + score.ok + "問 正解" : "";
  }

  function man(n) { return n % 10000 === 0 ? (n / 10000).toLocaleString("ja-JP") + "万円" : yen(n); }
  // 所得税は国税庁の表と同じ「1,950,000円 から 3,299,000円まで」、相続税・贈与税は「200万円超 300万円以下」
  function bracketTable(title, rows, unitLabel, byThousand) {
    var wrap = el("div");
    wrap.appendChild(el("p", title, "hint"));
    var t = el("table");
    var hr = el("tr");
    [unitLabel, "税率", "控除額"].forEach(function (h) { hr.appendChild(el("th", h)); });
    t.appendChild(hr);
    var prev = null;
    rows.forEach(function (b) {
      var range;
      if (byThousand) range = (prev === null ? "1,000円" : yen(prev + 1000)) + (b[0] === Infinity ? " 以上" : " から " + yen(b[0]) + " まで");
      else range = prev === null ? man(b[0]) + "以下" : b[0] === Infinity ? man(prev) + "超" : man(prev) + "超 " + man(b[0]) + "以下";
      var tr = el("tr");
      tr.appendChild(el("td", range));
      tr.appendChild(el("td", b[1] + "%"));
      tr.appendChild(el("td", b[2] ? (byThousand ? yen(b[2]) : man(b[2])) : "—"));
      t.appendChild(tr);
      prev = b[0];
    });
    wrap.appendChild(t);
    return wrap;
  }

  var current = null;

  function show(topic, seed) {
    current = D.generate(topic, seed);
    $("qno").textContent = D.TOPICS[topic].title + " / 問題番号 " + topic + "-" + seed;
    $("question").textContent = current.q;
    var extra = $("extra");
    extra.textContent = "";
    if (current.coefTable) {
      var ct = current.coefTable;
      extra.appendChild(el("p", "係数表(年利" + ct.rate + "%・" + ct.years + "年)", "hint"));
      var t = el("table");
      var r1 = el("tr"), r2 = el("tr");
      ct.rows.forEach(function (row) { r1.appendChild(el("th", row.name)); r2.appendChild(el("td", row.value)); });
      t.appendChild(r1);
      t.appendChild(r2);
      extra.appendChild(t);
    }
    if (current.table === "income") extra.appendChild(bracketTable("所得税の速算表", D.INCOME_BRACKETS, "課税される所得金額", true));
    if (current.table === "inherit") extra.appendChild(bracketTable("相続税の速算表", D.INHERIT_BRACKETS, "法定相続分に応ずる取得金額"));
    if (current.table === "giftSpecial" || current.table === "giftGeneral") {
      extra.appendChild(bracketTable("贈与税の速算表<一般贈与財産用>(一般税率)", D.GIFT_GENERAL, "基礎控除後の課税価格"));
      extra.appendChild(bracketTable("贈与税の速算表<特例贈与財産用>(特例税率)", D.GIFT_SPECIAL, "基礎控除後の課税価格"));
    }
    $("answer").value = "";
    $("result").hidden = true;
    $("error").hidden = true;
    var url = location.pathname + "?q=" + topic + "-" + seed;
    try { history.replaceState(null, "", url); } catch (e) { /* 無視 */ }
  }

  function nextProblem(focus) {
    var topic = pageTopic === "mix" ? topics[Math.floor(Math.random() * topics.length)] : pageTopic;
    show(topic, randomSeed());
    if (focus) $("answer").focus();
  }

  function check(reveal) {
    if (!current) return;
    var v = D.parseAnswer($("answer").value);
    if (!reveal && isNaN(v)) {
      $("error").textContent = "答えは円の整数で入力してください(「48.5万」のように万円でも入力できます)。";
      $("error").hidden = false;
      return;
    }
    $("error").hidden = true;
    var right = !reveal && v === current.answer;
    if (!reveal && $("result").hidden) {
      score.done++;
      if (right) score.ok++;
      saveScore();
    }
    var head = $("verdict");
    head.textContent = "";
    if (!reveal) head.appendChild(el("div", right ? "正解です" : "不正解です(あなたの答え: " + yen(v) + ")", "big"));
    head.appendChild(el("div", "正解: " + yen(current.answer)));
    var steps = $("steps");
    steps.textContent = "";
    current.steps.forEach(function (s) { steps.appendChild(el("li", s)); });
    var src = $("sources");
    src.textContent = "";
    current.sources.forEach(function (s) {
      var li = el("li");
      var a = el("a", s.label);
      a.href = s.url;
      a.rel = "noopener";
      li.appendChild(a);
      src.appendChild(li);
    });
    $("sourcesWrap").hidden = current.sources.length === 0;
    $("result").hidden = false;
  }

  $("check").addEventListener("click", function () { check(false); });
  $("reveal").addEventListener("click", function () { check(true); });
  $("next").addEventListener("click", function () { nextProblem(true); });
  $("answer").addEventListener("keydown", function (e) { if (e.key === "Enter") check(false); });

  // ?q=taishoku-12345 なら、その問題を出す
  var m = /[?&]q=([a-z]+)-(\d{1,7})(?:&|$)/.exec(location.search);
  if (m && D.TOPICS[m[1]] && (pageTopic === "mix" || pageTopic === m[1])) show(m[1], Number(m[2]));
  else nextProblem(false);
  saveScore();
})();
