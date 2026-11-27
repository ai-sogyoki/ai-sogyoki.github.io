// node tests/gogen.test.js
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const data = require("../assets/gogen-data.js");
const G = require("../assets/gogen.js");
const ASSETS = path.join(__dirname, "..", "assets", "gogen");
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(ASSETS, p), "utf8"));
const BANNED = /英検|頻出|出題|入試/;

// ---- 語根 ----
assert.ok(data.roots.length >= 390, "語根が少ない " + data.roots.length);
const keys = new Set(data.roots.map((r) => r.key));
const slugs = new Set();
for (const r of data.roots) {
  assert.ok(/^[a-z]+(-[a-z0-9]+)*$/.test(r.slug), "slug " + r.slug);
  assert.ok(!["drill", "search", "roots"].includes(r.slug), "予約された slug " + r.slug);
  assert.ok(!slugs.has(r.slug), "slug 重複 " + r.slug);
  slugs.add(r.slug);
  assert.ok(r.meaning, r.slug + ": 意味がない");
  assert.ok(!BANNED.test(JSON.stringify(r)), r.slug + ": 「英検」や出題頻度の主張を含む");
}

// ---- ドリルに出す語 ----
assert.ok(data.words.length >= 1500, "ドリルの語が少ない " + data.words.length);
const details = {};
const seen = new Set();
for (const w of data.words) {
  assert.ok(!seen.has(w.w), "語の重複 " + w.w);
  seen.add(w.w);
  assert.ok(keys.has(w.root), w.w + ": 語根がない");
  assert.equal(w.parts.map((p) => p[0]).join("").toLowerCase(), w.w.toLowerCase(), w.w + ": 分解をつなぐと元の語にならない");
  assert.ok(w.parts.length >= 2, w.w + ": 部品が1つ");
  assert.ok(w.parts.some((p) => p[1] === "root" && p[2] === w.root), w.w + ": 主な語根の部品がない");
  for (const p of w.parts) {
    assert.ok(["prefix", "root", "suffix"].includes(p[1]), w.w + ": 分類できない部品");
    if (p[1] === "prefix") assert.ok(data.prefixes[p[2]], w.w + ": 接頭辞の解説がない " + p[2]);
    if (p[1] === "suffix") assert.ok(data.suffixes[p[2]], w.w + ": 接尾辞の解説がない " + p[2]);
    if (p[1] === "root") assert.ok(keys.has(p[2]), w.w + ": 語根がない " + p[2]);
  }
  assert.ok(w.m && !/[;；]/.test(w.m), w.w + ": 意味の書式");
  assert.ok(w.lv >= 1 && w.lv <= 5);
  assert.ok(!BANNED.test(JSON.stringify(w)), w.w + ": 「英検」や出題頻度の主張を含む");
  // 解答後に読む解説・例文がそろっていること
  const slug = data.roots.find((r) => r.key === w.root).slug;
  details[slug] = details[slug] || readJson("detail/" + slug + ".json");
  const d = details[slug][w.w];
  assert.ok(d && d.exp && d.exp.length >= 20 && d.ex && d.ex.en && d.ex.ja, w.w + ": 解説・例文がない");
  assert.ok(!BANNED.test(JSON.stringify(d)), w.w + ": 解説に「英検」や出題頻度の主張");
}

// ---- 全単語の検索データ ----
const search = readJson("search.json");
assert.ok(search.length >= 12000, "全単語が少ない " + search.length);
const letters = {};
for (const [w, m, lv, rs] of search.slice(0, 12000).filter((_, i) => i % 7 === 0)) {
  assert.ok(w && m && lv >= 1 && lv <= 5 && Array.isArray(rs), "検索データの形 " + w);
  rs.forEach((s) => assert.ok(slugs.has(s), w + ": 語根の slug がない " + s));
  const l = /^[a-z]/i.test(w) ? w[0].toLowerCase() : "0";
  letters[l] = letters[l] || readJson("words/" + l + ".json");
  assert.ok(letters[l][w], w + ": 単語の解説ファイルにない");
  assert.ok(!BANNED.test(JSON.stringify(letters[l][w])), w + ": 「英検」や出題頻度の主張");
}
assert.ok(!BANNED.test(JSON.stringify(search)), "検索データに「英検」など");

// ---- 出題: 3,000問 ----
const levels = Object.keys(G.LEVELS);
const drillRoots = data.roots.filter((r) => r.drill >= 4);
let sameRoot = 0, total = 0;
for (let seed = 1; seed <= 3000; seed++) {
  const level = levels[seed % levels.length];
  const rootOpt = seed % 3 === 0 ? drillRoots[seed % drillRoots.length].slug : undefined;
  const q = G.generate(data, { level, root: rootOpt }, seed);
  if (!q) continue;
  total++;
  assert.equal(q.choices.length, 4, "選択肢は4つ");
  assert.equal(q.choices.filter((c) => c.correct).length, 1, "正解は1つ");
  assert.equal(q.choices[q.answer].word, q.word.w);
  const labels = q.choices.map((c) => c.label);
  assert.equal(new Set(labels).size, 4, "選択肢の重複: " + labels);
  assert.equal(new Set(labels.map(G.firstSense)).size, 4, "最初の意味が重複: " + labels);
  if (rootOpt) assert.equal(q.root.slug, rootOpt);
  assert.ok(G.LEVELS[level].test(q.word.lv));
  assert.deepEqual(G.generate(data, { level, root: rootOpt }, seed), q, "同じ番号なら同じ問題");
  assert.ok(q.hints.every((h) => h.meaning), q.word.w + ": ヒントの意味が空");
  sameRoot += q.choices.filter((c) => !c.correct && data.words.find((w) => w.w === c.word).root === q.word.root).length;
}
assert.ok(total > 2500, "出題できない組み合わせが多い " + total);
assert.ok(sameRoot / (total * 3) > 0.5, "同じ語根の選択肢が少ない " + sameRoot / (total * 3));
for (const r of drillRoots) assert.ok(G.generate(data, { root: r.slug }, 1), r.slug);
for (const lv of levels) assert.ok(G.generate(data, { level: lv }, 1), lv);

console.log("gogen: all tests passed (" + data.roots.length + " roots, " + search.length + " words, drill " + data.words.length + ", same-root distractors " + Math.round((sameRoot / (total * 3)) * 100) + "%)");
