// node tests/invoice.test.js
const assert = require("node:assert/strict");
const { compare, outputTax, finalize, taxBase } = require("../assets/invoice.js");

const d = (o) => compare(Object.assign({ year: 2026, salesStd: 0, salesRed: 0, bizType: 5, baseSales: 0, wasExempt: true }, o));

// 課税標準額は1,000円未満切捨て、売上税額は 7.8% / 6.24%
assert.equal(taxBase(1234567), 1234000);
assert.equal(outputTax(5000000, 0), 390000);
assert.equal(outputTax(0, 1000000), 62400);
assert.equal(outputTax(1234567, 0), 96252);
// 納付は100円未満切捨て、地方消費税は国税の22/78(100円未満切捨て)
assert.deepEqual(finalize(78000), { national: 78000, local: 22000, total: 100000 });
assert.deepEqual(finalize(19251), { national: 19200, local: 5400, total: 24600 });
assert.equal(finalize(-7800).total, -10000); // 還付は概算(端数処理なし)

// ---- ページの「計算例」(invoice-tokurei/index.html)と一致させる。表を変えたらここも変える ----
// 例1: 令和8年分、売上500万(10%)、第5種、基準期間500万、仕入れ50万 → 2割特例が最も有利
{
  const r = d({ year: 2026, salesStd: 5000000, bizType: 5, baseSales: 5000000, purchStd: 500000 });
  assert.equal(r.methods.niwari.tax.total, 100000);
  assert.equal(r.methods.kani.tax.total, 250000);
  assert.equal(r.methods.honsoku.tax.total, 450000);
  assert.equal(r.methods.sanwari.status, "ng");
  assert.deepEqual(r.best, ["niwari"]);
}
// 例2: 令和9年分、同じ条件 → 3割特例が最も有利
{
  const r = d({ year: 2027, salesStd: 5000000, bizType: 5, baseSales: 5000000, purchStd: 500000 });
  assert.equal(r.methods.sanwari.tax.total, 150000);
  assert.equal(r.methods.niwari.status, "ng");
  assert.deepEqual(r.best, ["sanwari"]);
}
// 例3: 令和9年分、小売(第2種)売上300万 → 3割特例より簡易課税が有利
{
  const r = d({ year: 2027, salesStd: 3000000, bizType: 2, baseSales: 3000000 });
  assert.equal(r.methods.kani.tax.total, 60000);
  assert.equal(r.methods.sanwari.tax.total, 90000);
  assert.equal(r.methods.honsoku.status, "need_input");
  assert.deepEqual(r.best, ["kani"]);
}

// 適用できない・確認が必要なケース
assert.equal(d({ year: 2028, salesStd: 1000000 }).methods.sanwari.status, "ok");
assert.equal(d({ year: 2029 - 1, baseSales: 10000001 }).methods.sanwari.status, "ng"); // 1,000万円超
assert.equal(d({ year: 2027, baseSales: 10000000 }).methods.sanwari.status, "ok"); // 1,000万円ちょうどは対象
assert.equal(d({ year: 2027, wasExempt: false }).methods.sanwari.status, "check");
assert.equal(d({ year: 2026, wasExempt: false }).methods.niwari.status, "check");
assert.equal(d({ baseSales: 50000001 }).methods.kani.status, "ng");
assert.equal(d({ bizType: 0 }).methods.kani.status, "need_input");
assert.ok(d({ salesStd: 1000000 }).notes.some((n) => n.includes("特定期間")));
// 本則で還付になる場合も比較に入る
{
  const r = d({ year: 2027, salesStd: 1000000, purchStd: 3000000, bizType: 5 });
  assert.ok(r.methods.honsoku.tax.total < 0);
  assert.deepEqual(r.best, ["honsoku"]);
}
// 不正な入力は0円扱い
assert.equal(d({ salesStd: "abc" }).outputTax, 0);

console.log("all tests passed");
