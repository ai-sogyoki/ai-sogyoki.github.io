// node tests/fukugyo.test.js
const assert = require("node:assert/strict");
const { diagnose, incomeTaxOn, residentTaxOn } = require("../assets/fukugyo.js");

const base = { employment: "one", sideType: "misc", sideRevenue: 0, sideExpenses: 0, withheld: 0, wantsFiling: false, ratePct: null };
const d = (over) => diagnose({ ...base, ...over });

// 概算の式(×1.021、1円未満切り捨て)
assert.equal(incomeTaxOn(250000, 10), 25525);
assert.equal(incomeTaxOn(100000, 5), 5105);
assert.equal(incomeTaxOn(100000, 20), 20420);
assert.equal(incomeTaxOn(0, 10), 0);
assert.equal(residentTaxOn(150000), 15000);

// 20万円の境目: 「超える」ときだけ必要
assert.equal(d({ sideRevenue: 200000, ratePct: 10 }).incomeTax, "not_required");
assert.equal(d({ sideRevenue: 200001, ratePct: 10 }).incomeTax, "required");
assert.equal(d({ sideRevenue: 250000, sideExpenses: 50000 }).incomeTax, "not_required"); // 所得で判定する

// ---- ページの「計算例」(fukugyo-kakutei-shinkoku/index.html)と一致させる。表を変えたらここも変える ----
// 例1: 給与1か所、業務委託 収入30万・経費5万、税率10% → 必要
{
  const r = d({ sideRevenue: 300000, sideExpenses: 50000, ratePct: 10 });
  assert.equal(r.incomeTax, "required");
  assert.equal(r.residentTax, "covered");
  assert.equal(r.sideIncome, 250000);
  assert.deepEqual(r.estimate, { rates: [10], incomeTax: [25525], residentTax: 25000, balance: [25525] });
}
// 例2: 給与1か所、業務委託 収入15万、税率20% → 所得税は不要、住民税の申告は必要
{
  const r = d({ sideRevenue: 150000, ratePct: 20 });
  assert.equal(r.incomeTax, "not_required");
  assert.equal(r.residentTax, "required");
  assert.deepEqual(r.estimate, { rates: [20], incomeTax: [0], residentTax: 15000, balance: [0] });
}
// 例3: 収入10万(源泉徴収 10,210円)、ふるさと納税で確定申告、税率5% → 任意。申告すると約5,105円の還付
{
  const r = d({ sideRevenue: 100000, withheld: 10210, wantsFiling: true, ratePct: 5 });
  assert.equal(r.incomeTax, "optional");
  assert.equal(r.residentTax, "covered");
  assert.equal(r.mustIncludeSmallIncome, true);
  assert.deepEqual(r.estimate, { rates: [5], incomeTax: [5105], residentTax: 10000, balance: [-5105] });
}
// 源泉徴収の還付だけが理由で「任意」の人: 確定申告しないなら住民税の申告が必要と明示する(レビューで追加)
{
  const r = d({ sideRevenue: 100000, withheld: 10210, ratePct: 5 });
  assert.equal(r.incomeTax, "optional");
  assert.equal(r.residentTax, "covered_if_filed");
  assert.ok(r.notes.some((n) => n.includes("確定申告をしない場合")));
}
// 例4: 給与2か所(年末調整されなかった給与12万)+業務委託の所得10万、税率不明 → 合計22万で必要。5%〜20%の幅で概算
{
  const r = d({ employment: "two", unadjustedSalary: 120000, sideRevenue: 100000 });
  assert.equal(r.incomeTax, "required");
  assert.deepEqual(r.estimate, { rates: [5, 20], incomeTax: [5105, 20420], residentTax: 10000, balance: [5105, 20420] });
}

// 源泉徴収だけある(控除の申告なし)→ 任意(還付の可能性)。20万以下の所得も含める旨は控除の申告をするときだけ
{
  const r = d({ sideRevenue: 50000, withheld: 5105 });
  assert.equal(r.incomeTax, "optional");
  assert.equal(r.mustIncludeSmallIncome, true);
}

// 給与2,000万円超 → 常に必要
assert.equal(d({ employment: "over20m", sideRevenue: 1000 }).incomeTax, "required");
// 年末調整なし → 確認してください
assert.equal(d({ employment: "noadjust", sideRevenue: 1000 }).incomeTax, "check");
// 株・FX・暗号資産 → 対象外
{
  const r = d({ sideType: "other", sideRevenue: 1000000 });
  assert.equal(r.incomeTax, "check");
  assert.equal(r.residentTax, "check");
  assert.equal(r.estimate, null);
}
// 事業所得の赤字 → 確認してください(損益通算の可能性)
assert.equal(d({ sideType: "business", sideRevenue: 100000, sideExpenses: 300000 }).incomeTax, "check");
// 雑所得の赤字 → 所得0として扱い、申告不要・住民税も不要
{
  const r = d({ sideRevenue: 100000, sideExpenses: 300000 });
  assert.equal(r.sideIncome, 0);
  assert.equal(r.incomeTax, "not_required");
  assert.equal(r.residentTax, "not_required");
  assert.ok(r.sources.includes("NTA2250"));
}
// アルバイト給与 → 2か所扱い
{
  const small = d({ sideType: "salary", sideRevenue: 150000 });
  assert.equal(small.incomeTax, "not_required");
  assert.equal(small.residentTax, "check");
  assert.equal(small.estimate, null);
  const big = d({ sideType: "salary", sideRevenue: 250000 });
  assert.equal(big.incomeTax, "required");
  assert.equal(big.estimate, null); // 給与の概算は対象外
}
// 不正な入力は0として扱う
assert.equal(d({ sideRevenue: "abc", ratePct: 99 }).incomeTax, "not_required");

console.log("all tests passed");
