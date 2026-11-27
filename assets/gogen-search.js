// 語根ドリルの単語検索(/gogen/search/)。全単語の一覧(assets/gogen/search.json)をブラウザで検索する。
// 入力した文字はどこにも送信しない(一覧と解説は同じサイトの静的ファイル)。?q=<語> で検索した状態で開ける。
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var LV = function (lv) { return lv <= 2 ? "基礎" : lv === 3 ? "上級" : "最上級"; };
  var MAX = 60;
  var list = null, roots = {}, letters = {};

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function letterOf(w) { return /^[a-z]/i.test(w) ? w[0].toLowerCase() : "0"; }
  function loadLetter(l) {
    if (!letters[l]) {
      letters[l] = window.fetch("/assets/gogen/words/" + l + ".json")
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .catch(function () { delete letters[l]; return null; });
    }
    return letters[l];
  }

  function find(q) {
    q = q.trim();
    if (!q) return [];
    var lower = q.toLowerCase();
    var isEn = /^[a-z][a-z\s'-]*$/i.test(q);
    var head = [], inner = [];
    for (var i = 0; i < list.length; i++) {
      var w = list[i][0], m = list[i][1];
      if (isEn) {
        var wl = w.toLowerCase();
        if (wl.indexOf(lower) === 0) head.push(list[i]);
        else if (lower.length >= 3 && wl.indexOf(lower) > 0) inner.push(list[i]);
      } else if (m.indexOf(q) >= 0) {
        head.push(list[i]);
      }
    }
    head.sort(function (a, b) { return a[0].length - b[0].length || (a[0] < b[0] ? -1 : 1); });
    return head.concat(inner);
  }

  function render() {
    var q = $("q").value;
    var out = $("results");
    out.textContent = "";
    var hits = find(q);
    $("count").textContent = q.trim() ? hits.length + "件" + (hits.length > MAX ? "(先頭の" + MAX + "件を表示)" : "") : "";
    hits.slice(0, MAX).forEach(function (h) {
      var li = el("li", "card search-hit");
      var head = el("div", "search-head");
      var btn = el("button", "search-word en", h[0]);
      btn.type = "button";
      btn.setAttribute("aria-expanded", "false");
      head.appendChild(btn);
      head.appendChild(el("span", "search-meaning", h[1]));
      head.appendChild(el("span", "small muted", LV(h[2])));
      li.appendChild(head);
      if (h[3].length) {
        var rs = el("div", "small");
        rs.appendChild(document.createTextNode("語根: "));
        h[3].forEach(function (slug, i) {
          if (i) rs.appendChild(document.createTextNode(" ・ "));
          var a = el("a", "en", roots[slug] ? roots[slug].key + "(" + roots[slug].meaning + ")" : slug);
          a.href = "/gogen/" + slug + "/";
          rs.appendChild(a);
        });
        li.appendChild(rs);
      }
      var more = el("div", "search-more hidden");
      li.appendChild(more);
      btn.addEventListener("click", function () {
        var open = more.classList.contains("hidden");
        more.classList.toggle("hidden");
        btn.setAttribute("aria-expanded", open ? "true" : "false");
        if (!open || more.childNodes.length) return;
        more.appendChild(el("p", "small muted", "読み込んでいます…"));
        loadLetter(letterOf(h[0])).then(function (d) {
          more.textContent = "";
          var item = d && d[h[0]];
          if (!item) { more.appendChild(el("p", "small muted", "解説を読み込めませんでした。")); return; }
          if (item.exp) more.appendChild(el("p", null, item.exp));
          if (item.ex) {
            more.appendChild(el("p", "ex-en", item.ex.en));
            more.appendChild(el("p", "ex-ja", item.ex.ja));
          }
          if ("speechSynthesis" in window) {
            var s = el("button", "chip", "発音を聞く");
            s.type = "button";
            s.addEventListener("click", function () {
              try { window.speechSynthesis.cancel(); var u = new SpeechSynthesisUtterance(h[0]); u.lang = "en-US"; u.rate = 0.9; window.speechSynthesis.speak(u); } catch (e) { /* 無視 */ }
            });
            more.appendChild(s);
          }
        });
      });
      out.appendChild(li);
    });
    try { history.replaceState(null, "", location.pathname + (q.trim() ? "?q=" + encodeURIComponent(q.trim()) : "")); } catch (e) { /* 無視 */ }
  }

  var timer = null;
  $("q").addEventListener("input", function () {
    clearTimeout(timer);
    timer = setTimeout(render, 120);
  });

  (window.GogenData ? window.GogenData.roots : []).forEach(function (r) { roots[r.slug] = r; });
  window.fetch("/assets/gogen/search.json")
    .then(function (r) { return r.json(); })
    .then(function (d) {
      list = d;
      $("total").textContent = d.length.toLocaleString("ja-JP");
      $("q").disabled = false;
      var m = /[?&]q=([^&]*)/.exec(location.search);
      if (m) $("q").value = decodeURIComponent(m[1]);
      render();
    })
    .catch(function () { $("count").textContent = "単語の一覧を読み込めませんでした。ページを再読み込みしてください。"; });
})();
