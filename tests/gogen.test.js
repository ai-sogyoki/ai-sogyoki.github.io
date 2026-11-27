// node tests/gogen.test.js
const assert = require("node:assert/strict");
const data = require("../assets/gogen-data.js");
const G = require("../assets/gogen.js");

// ---- データの検証 ----
assert.equal(data.roots.length, 30);
assert.ok(data.words.length >= 300, "語数が少ない " + data.words.length);
const keys = new Set(data.roots.map((r) => r.key));
const slugs = new Set();
for (const r of data.roots) {
  assert.ok(/^[a-z]+$/.test(r.slug), "slug " + r.slug);
  assert.ok(!slugs.has(r.slug), "slug 重複 " + r.slug);
  slugs.add(r.slug);
  assert.ok(r.meaning && r.note.length >= 100, r.slug + ": 意味・解説が足りない");
  assert.ok(r.count >= 8, r.slug + ": 語が少ない");
}
const seenWords = new Set();
for (const w of data.words) {
  assert.ok(!seenWords.has(w.w), "語の重複 " + w.w);
  seenWords.add(w.w);
  assert.ok(keys.has(w.root), w.w + ": 語根がない");
  assert.equal(w.parts.map((p) => p[0]).join("").toLowerCase(), w.w.toLowerCase(), w.w + ": 分解をつなぐと元の語にならない");
  assert.equal(w.parts.filter((p) => p[1] === "root").length, 1, w.w + ": 語根の部品は1つ");
  assert.ok(w.parts.some((p) => p[1] === "prefix"), w.w + ": 接頭辞がない");
  assert.ok(w.parts.every((p) => ["prefix", "root", "suffix"].includes(p[1])), w.w + ": 分類できない部品");
  for (const p of w.parts) {
    if (p[1] === "prefix") assert.ok(data.prefixes[p[2]], w.w + ": 接頭辞の解説がない " + p[2]);
    if (p[1] === "suffix") assert.ok(data.suffixes[p[2]], w.w + ": 接尾辞の解説がない " + p[2]);
  }
  assert.ok(w.m && !/[;；]/.test(w.m), w.w + ": 意味の書式");
  assert.ok(w.ex && w.ex.en && w.ex.ja && w.exp, w.w + ": 例文・解説がない");
  assert.ok(w.lv >= 1 && w.lv <= 5);
  // 「英検」の名前をデータに入れない(協会の許諾が必要)
  assert.ok(!/英検|頻出|出題|入試/.test(JSON.stringify(w)), w.w + ": 「英検」や出題頻度の主張を含む");
}
for (const r of data.roots) assert.ok(!/英検|頻出|出題|入試/.test(JSON.stringify(r)), r.slug + ": 「英検」や出題頻度の主張を含む");

// ---- 出題: 3,000問 ----
const levels = Object.keys(G.LEVELS);
let sameRootDistractors = 0, total = 0;
for (let seed = 1; seed <= 3000; seed++) {
  const level = levels[seed % levels.length];
  const rootOpt = seed % 3 === 0 ? data.roots[seed % 30].slug : undefined;
  const q = G.generate(data, { level, root: rootOpt }, seed);
  if (!q) continue;
  total++;
  assert.equal(q.choices.length, 4, "選択肢は4つ");
  assert.equal(q.choices.filter((c) => c.correct).length, 1, "正解は1つ");
  assert.ok(q.choices[q.answer].correct);
  assert.equal(q.choices[q.answer].word, q.word.w);
  const labels = q.choices.map((c) => c.label);
  assert.equal(new Set(labels).size, 4, "選択肢の重複: " + labels);
  assert.equal(new Set(labels.map(G.firstSense)).size, 4, "最初の意味が重複: " + labels);
  if (rootOpt) assert.equal(q.root.slug, rootOpt);
  assert.ok(G.LEVELS[level].test(q.word.lv));
  assert.deepEqual(G.generate(data, { level, root: rootOpt }, seed), q, "同じ番号なら同じ問題");
  assert.ok(q.hints.every((h) => h.meaning), q.word.w + ": ヒントの意味が空");
  sameRootDistractors += q.choices.filter((c) => !c.correct && data.words.find((w) => w.w === c.word).root === q.word.root).length;
}
assert.ok(total > 2500, "出題できない組み合わせが多い " + total);
assert.ok(sameRootDistractors / (total * 3) > 0.6, "同じ語根の選択肢が少ない " + sameRootDistractors / (total * 3));
// 語根ごと・レベルごとに、少なくとも1問は出せる
for (const r of data.roots) assert.ok(G.generate(data, { root: r.slug }, 1), r.slug);
for (const lv of levels) assert.ok(G.generate(data, { level: lv }, 1), lv);

console.log("gogen: all tests passed (" + data.words.length + " words, same-root distractors " + Math.round((sameRootDistractors / (total * 3)) * 100) + "%)");
