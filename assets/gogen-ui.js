// 語根ドリルの画面(/gogen/drill/)。?root=<slug>&level=<basic|adv|top|exam>&q=<番号>
// 10問で1セット。入力も成績もブラウザの外に送信しない(成績は sessionStorage に置くだけ)。
(function () {
  "use strict";
  var data = window.GogenData, G = window.Gogen;
  if (!data || !G) return;
  var $ = function (id) { return document.getElementById(id); };
  var SET = 10; // 出題できる語が10語より少ないときは、その語数で1セット(同じ語をくり返さない)

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function seed() {
    try { var a = new Uint32Array(1); window.crypto.getRandomValues(a); return a[0] % 1000000 + 1; }
    catch (e) { return Math.floor(Math.random() * 1000000) + 1; }
  }
  function params() {
    var out = {};
    location.search.replace(/^\?/, "").split("&").forEach(function (kv) {
      var p = kv.split("=");
      if (p[0]) out[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || "");
    });
    return out;
  }
  var P = params();
  var opts = {
    root: G.rootByKey(data, P.root || "") ? G.rootByKey(data, P.root).slug : "",
    level: G.LEVELS[P.level] ? P.level : "all"
  };
  var state = { n: 0, ok: 0, seen: {}, q: null, answered: false };
  function resetSet() {
    state = { n: 0, ok: 0, seen: {}, q: null, answered: false };
    SET = Math.max(1, Math.min(10, G.pool(data, opts).length));
    $("setSize").textContent = SET;
  }

  function setUrl(q) {
    var parts = [];
    if (opts.root) parts.push("root=" + opts.root);
    if (opts.level !== "all") parts.push("level=" + opts.level);
    if (q) parts.push("q=" + q.seed);
    try { history.replaceState(null, "", location.pathname + (parts.length ? "?" + parts.join("&") : "")); } catch (e) { /* 無視 */ }
  }

  function scopeText() {
    var r = opts.root ? G.rootByKey(data, opts.root) : null;
    return (r ? "語根 " + r.key + "(" + r.meaning + ")" : "全" + data.roots.length + "語根") + " ・ " + G.LEVELS[opts.level].label;
  }

  function partsInto(node, word) {
    node.textContent = "";
    word.parts.forEach(function (p) { node.appendChild(el("span", "p-" + p[1], p[0])); });
  }

  function next(firstSeed) {
    var q = null;
    for (var i = 0; i < 30; i++) {
      q = G.generate(data, opts, i === 0 && firstSeed ? firstSeed : seed());
      if (!q || !state.seen[q.word.w]) break;
    }
    if (!q) { $("qArea").classList.add("hidden"); $("empty").classList.remove("hidden"); return; }
    state.q = q;
    state.answered = false;
    state.seen[q.word.w] = true;
    render();
    setUrl(q);
  }

  function render() {
    var q = state.q;
    $("scope").textContent = scopeText();
    $("count").textContent = (state.n + 1) + " / " + SET;
    $("bar").style.width = Math.round((state.n / SET) * 100) + "%";
    partsInto($("qWord"), q.word);
    var hints = $("hints");
    hints.textContent = "";
    q.hints.forEach(function (h) {
      var box = el("div", "hint hint-" + h.type);
      box.appendChild(el("div", "hint-label", { prefix: "接頭辞", root: "語根", suffix: "接尾辞" }[h.type]));
      var body = el("div", "hint-body");
      body.appendChild(el("span", "en", h.type === "prefix" ? h.text + "-" : h.type === "suffix" ? "-" + h.text : h.text));
      body.appendChild(document.createTextNode(" " + h.meaning));
      box.appendChild(body);
      hints.appendChild(box);
    });
    var choices = $("choices");
    choices.textContent = "";
    q.choices.forEach(function (c, i) {
      var b = el("button", "choice");
      b.type = "button";
      b.appendChild(el("span", "badge", "ABCD"[i]));
      b.appendChild(el("span", "label", c.label));
      b.appendChild(el("span", "mark", ""));
      b.addEventListener("click", function () { answer(i); });
      choices.appendChild(b);
    });
    $("prompt").classList.remove("hidden");
    $("after").classList.add("hidden");
  }

  var detailCache = {};
  function loadDetail(slug) {
    if (!detailCache[slug]) {
      detailCache[slug] = window.fetch("/assets/gogen/detail/" + slug + ".json")
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .catch(function () { delete detailCache[slug]; return null; });
    }
    return detailCache[slug];
  }

  function answer(i) {
    if (state.answered) return;
    state.answered = true;
    var q = state.q, right = i === q.answer;
    state.n++;
    if (right) state.ok++;
    $("bar").style.width = Math.round((state.n / SET) * 100) + "%";
    var buttons = $("choices").children;
    for (var k = 0; k < buttons.length; k++) {
      buttons[k].disabled = true;
      if (k === q.answer) { buttons[k].classList.add("is-right"); buttons[k].lastChild.textContent = "正解"; }
      else if (k === i) { buttons[k].classList.add("is-wrong"); buttons[k].lastChild.textContent = "ちがう"; }
    }
    $("prompt").classList.add("hidden");

    var v = $("verdict");
    v.className = "verdict " + (right ? "ok" : "ng");
    v.textContent = "";
    var vt = el("div");
    vt.appendChild(el("b", null, right ? "正解です" : "不正解です"));
    vt.appendChild(el("span", null, q.hints.map(function (h) { return h.meaning.split("、")[0] + "(" + h.text + ")"; }).join(" + ") + " → " + q.word.m));
    v.appendChild(vt);

    var ex = $("explain");
    ex.textContent = "";
    var head = el("div");
    var w = el("span", "q-word word-parts");
    w.style.fontSize = "30px";
    partsInto(w, q.word);
    head.appendChild(w);
    ex.appendChild(head);
    var m = el("div");
    m.appendChild(el("span", "pos", { noun: "名詞", verb: "動詞", adjective: "形容詞", adverb: "副詞" }[q.word.pos] || q.word.pos));
    m.appendChild(el("span", "meaning", q.word.m));
    ex.appendChild(m);
    // 解説と例文は語根ごとのファイルから読む(初回だけ通信。同じサイト内のファイルで、入力内容は送らない)
    var expP = el("p", "small muted", "解説を読み込んでいます…");
    ex.appendChild(expP);
    var exBox = el("div", "hidden");
    exBox.style.borderTop = "1px solid var(--line-soft)";
    exBox.style.paddingTop = "12px";
    exBox.appendChild(el("div", "small muted", "例文"));
    var exEn = el("p", "ex-en"), exJa = el("p", "ex-ja");
    exBox.appendChild(exEn);
    exBox.appendChild(exJa);
    ex.appendChild(exBox);
    loadDetail(q.root.slug).then(function (d) {
      if (state.q !== q) return;
      var item = d && d[q.word.w];
      if (!item) { expP.textContent = "解説を読み込めませんでした。"; return; }
      expP.className = "";
      expP.textContent = item.exp;
      if (item.ex) { exEn.textContent = item.ex.en; exJa.textContent = item.ex.ja; exBox.classList.remove("hidden"); }
    });

    var fam = $("family");
    fam.textContent = "";
    var title = el("div", "small");
    title.style.fontWeight = "700";
    title.style.marginBottom = "6px";
    title.appendChild(document.createTextNode("同じ語根 "));
    title.appendChild(el("span", "en", q.root.key));
    title.appendChild(document.createTextNode("(" + q.root.meaning + ")の単語"));
    fam.appendChild(title);
    q.family.slice(0, 5).forEach(function (f) {
      var row = el("div", "family-row");
      var en = el("span", "en word-parts");
      partsInto(en, f);
      row.appendChild(en);
      row.appendChild(el("span", "ja", f.m));
      fam.appendChild(row);
    });
    var link = el("a", "small", q.root.key + " の解説と単語の一覧");
    link.href = "/gogen/" + q.root.slug + "/";
    link.style.display = "inline-flex";
    link.style.minHeight = "44px";
    link.style.alignItems = "center";
    fam.appendChild(link);

    $("next").textContent = state.n >= SET ? "結果を見る" : "次の問題";
    $("after").classList.remove("hidden");
    try { sessionStorage.setItem("gogen-last", JSON.stringify({ n: state.n, ok: state.ok })); } catch (e) { /* 無視 */ }
  }

  function summary() {
    $("qArea").classList.add("hidden");
    $("bar").style.width = "100%";
    $("score").textContent = state.ok + " / " + SET;
    $("summaryText").textContent = state.ok >= 8 ? "よくできました。レベルを上げてみましょう。" : state.ok >= 5 ? "あと少し。同じ語根の単語をもう一度。" : "部品の意味を確かめてから、もう一度。";
    $("summary").classList.remove("hidden");
  }

  $("next").addEventListener("click", function () {
    if (state.n >= SET) summary();
    else { next(); window.scrollTo(0, 0); }
  });
  $("again").addEventListener("click", function () {
    resetSet();
    $("summary").classList.add("hidden");
    $("qArea").classList.remove("hidden");
    next();
  });
  var sel = $("level");
  sel.value = opts.level;
  sel.addEventListener("change", function () {
    opts.level = sel.value;
    resetSet();
    $("summary").classList.add("hidden");
    $("empty").classList.add("hidden");
    $("qArea").classList.remove("hidden");
    next();
  });

  var speak = $("speak");
  if ("speechSynthesis" in window) {
    speak.addEventListener("click", function () {
      try {
        window.speechSynthesis.cancel();
        var u = new SpeechSynthesisUtterance(state.q.word.w);
        u.lang = "en-US";
        u.rate = 0.9;
        window.speechSynthesis.speak(u);
      } catch (e) { /* 無視 */ }
    });
  } else {
    speak.classList.add("hidden");
  }

  resetSet();
  var first = /^\d{1,7}$/.test(P.q || "") ? Number(P.q) : 0;
  next(first);
})();
