// 語根ドリルの出題(DOM には触らない)。データは assets/gogen-data.js(GogenData)。
// 出題: 単語を接頭辞・語根・接尾辞に分けて見せ、意味を4択で選ぶ。
// 選択肢は、できるだけ同じ語根の別の語の意味にする(接頭辞の違いで解く)。足りなければ同じレベル帯の他の語根から。
(function (root) {
  "use strict";

  // レベル帯(元データの区分 1〜5 による目安。公式の級別語彙ではない)
  var LEVELS = {
    all: { label: "すべて", test: function () { return true; } },
    basic: { label: "基礎", test: function (lv) { return lv <= 2; } },
    adv: { label: "上級", test: function (lv) { return lv === 3; } },
    top: { label: "最上級", test: function (lv) { return lv >= 4; } },
    exam: { label: "大学受験(目安)", test: function (lv) { return lv >= 2 && lv <= 4; } }
  };
  function levelLabel(lv) {
    return lv <= 2 ? "基礎" : lv === 3 ? "上級" : "最上級";
  }

  function rng(seed) {
    var a = seed >>> 0;
    function next() {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    return {
      int: function (n) { return Math.floor(next() * n); },
      shuffle: function (arr) {
        var a2 = arr.slice();
        for (var i = a2.length - 1; i > 0; i--) {
          var j = Math.floor(next() * (i + 1));
          var t2 = a2[i]; a2[i] = a2[j]; a2[j] = t2;
        }
        return a2;
      }
    };
  }

  function firstSense(m) { return String(m).split("・")[0]; }

  function pool(data, opts) {
    opts = opts || {};
    var lv = LEVELS[opts.level] || LEVELS.all;
    return data.words.filter(function (w) {
      return (!opts.root || w.root === opts.root || rootSlug(data, w.root) === opts.root) && lv.test(w.lv);
    });
  }
  function rootByKey(data, key) {
    for (var i = 0; i < data.roots.length; i++) if (data.roots[i].key === key || data.roots[i].slug === key) return data.roots[i];
    return null;
  }
  function rootSlug(data, key) {
    var r = rootByKey(data, key);
    return r ? r.slug : key;
  }

  // 部品ごとのヒント: [{text, type: "prefix"|"root"|"suffix", key, meaning}]
  function hints(data, word) {
    return word.parts.map(function (p) {
      var meaning = "";
      if (p[1] === "prefix" && data.prefixes[p[2]]) meaning = data.prefixes[p[2]].meaning;
      if (p[1] === "suffix" && data.suffixes[p[2]]) meaning = data.suffixes[p[2]].meaning;
      if (p[1] === "root") { var r = rootByKey(data, p[2]); meaning = r ? r.meaning : ""; }
      return { text: p[0], type: p[1], key: p[2], meaning: meaning };
    });
  }

  // 1問つくる。opts: { root: 語根の slug か key, level: LEVELS のキー }。出題できなければ null
  function generate(data, opts, seed) {
    var r = rng(seed);
    var candidates = pool(data, opts);
    if (!candidates.length) return null;
    var word = candidates[r.int(candidates.length)];
    var used = {};
    used[firstSense(word.m)] = true;
    used[word.m] = true;
    var distractors = [];
    function take(list) {
      var shuffled = r.shuffle(list);
      for (var i = 0; i < shuffled.length && distractors.length < 3; i++) {
        var w = shuffled[i];
        if (w.w === word.w || used[w.m] || used[firstSense(w.m)]) continue;
        used[w.m] = true;
        used[firstSense(w.m)] = true;
        distractors.push(w);
      }
    }
    take(data.words.filter(function (w) { return w.root === word.root; }));
    if (distractors.length < 3) take(data.words.filter(function (w) { return w.root !== word.root && Math.abs(w.lv - word.lv) <= 1 && w.pos === word.pos; }));
    if (distractors.length < 3) take(data.words.filter(function (w) { return w.root !== word.root; }));
    var choices = r.shuffle([word].concat(distractors)).map(function (w) {
      return { label: w.m, word: w.w, correct: w.w === word.w };
    });
    var answer = 0;
    for (var i = 0; i < choices.length; i++) if (choices[i].correct) answer = i;
    var rt = rootByKey(data, word.root);
    return {
      seed: seed >>> 0,
      word: word,
      root: rt,
      level: levelLabel(word.lv),
      hints: hints(data, word),
      choices: choices,
      answer: answer,
      family: data.words.filter(function (w) { return w.root === word.root && w.w !== word.w; }).slice(0, 6)
    };
  }

  var api = { LEVELS: LEVELS, levelLabel: levelLabel, pool: pool, hints: hints, generate: generate, rootByKey: rootByKey, firstSense: firstSense };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Gogen = api;
})(this);
