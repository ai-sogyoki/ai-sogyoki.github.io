// node tests/iryohi.test.js
const assert = require("node:assert/strict");
const { calc, medicalDeduction, selfMedDeduction, threshold, refundEstimate, incomeTaxOn, residentTaxOn } = require("../assets/iryohi.js");

// ---- 足切り額: 10万円。総所得金額等が200万円未満なら総所得金額等の5% ----
assert.deepEqual(threshold(""), { amount: 100000, basis: "assumed" }); // 未入力 → 200万円以上と仮定
assert.deepEqual(threshold(null), { amount: 100000, basis: "assumed" });
assert.deepEqual(threshold(2000000), { amount: 100000, basis: "fixed" }); // ちょうど200万円は10万円
assert.deepEqual(threshold(1999999), { amount: 99999, basis: "percent" }); // 99,999.95 → 1円未満切り捨て
assert.deepEqual(threshold(1500000), { amount: 75000, basis: "percent" });
assert.deepEqual(threshold(0), { amount: 0, basis: "percent" }); // 所得0(赤字)なら足切り0円
assert.deepEqual(threshold(-500000), { amount: 0, basis: "percent" });
assert.deepEqual(threshold(10000000), { amount: 100000, basis: "fixed" });

// ---- 通常の医療費控除 ----
assert.equal(medicalDeduction(250000, 50000, 4000000).deduction, 100000);
assert.equal(medicalDeduction(100000, 0, 4000000).deduction, 0); // 足切りちょうど → 0円
assert.equal(medicalDeduction(100001, 0, 4000000).deduction, 1);
assert.equal(medicalDeduction(100000, 0, 1999999).deduction, 1); // 5%(99,999円)との差
assert.equal(medicalDeduction(100000, 0, 2000000).deduction, 0);
// 上限200万円
assert.equal(medicalDeduction(2100000, 0, 5000000).deduction, 2000000);
assert.equal(medicalDeduction(2100000, 0, 5000000).capped, false); // ちょうど200万円は上限内
assert.equal(medicalDeduction(2100001, 0, 5000000).deduction, 2000000);
assert.equal(medicalDeduction(2100001, 0, 5000000).capped, true);
// 補てん額 > 医療費 → 0円(マイナスにしない)
{
  const m = medicalDeduction(80000, 120000, 4000000);
  assert.equal(m.net, 0);
  assert.equal(m.deduction, 0);
}
// 総所得金額等が空 → 10万円で計算
assert.equal(medicalDeduction(150000, 0, "").deduction, 50000);
assert.equal(medicalDeduction(150000, 0, "").thresholdBasis, "assumed");
// 空・不正な入力は0円扱い
assert.equal(medicalDeduction("", "", "").deduction, 0);
assert.equal(medicalDeduction("abc", -5, "").deduction, 0);

// ---- セルフメディケーション税制: 購入費 − 12,000円(上限88,000円) ----
assert.equal(selfMedDeduction(12000).deduction, 0); // ちょうど12,000円 → 0円
assert.equal(selfMedDeduction(12001).deduction, 1);
assert.equal(selfMedDeduction(5000).deduction, 0);
assert.equal(selfMedDeduction(100000).deduction, 88000); // ちょうど上限
assert.equal(selfMedDeduction(100000).capped, false);
assert.equal(selfMedDeduction(100001).deduction, 88000);
assert.equal(selfMedDeduction(100001).capped, true);
assert.equal(selfMedDeduction(500000).deduction, 88000);
assert.equal(selfMedDeduction("").deduction, 0);

// ---- 税金が戻る目安(所得税+復興特別所得税 ×1.021、住民税10%) ----
assert.equal(incomeTaxOn(100000, 10), 10210);
assert.equal(incomeTaxOn(45000, 5), 2297); // 2,297.25 → 切り捨て
assert.equal(incomeTaxOn(0, 45), 0);
assert.equal(residentTaxOn(18000), 1800);
assert.equal(residentTaxOn(0), 0);
assert.deepEqual(refundEstimate(100000, 10), { rates: [10], incomeTax: [10210], residentTax: 10000 });
assert.deepEqual(refundEstimate(100000, null), { rates: [5, 20], incomeTax: [5105, 20420], residentTax: 10000 });
assert.deepEqual(refundEstimate(100000, 7), { rates: [5, 20], incomeTax: [5105, 20420], residentTax: 10000 }); // 存在しない税率は「わからない」扱い

// ---- 比較 ----
const c = (o) => calc(Object.assign({ medicalPaid: "", medicalReimbursed: "", totalIncome: "", selfMedPaid: "", didCheckup: true, ratePct: null }, o));

// 両方空 → どちらも計算しない
{
  const r = c({});
  assert.equal(r.medical, null);
  assert.equal(r.selfMed, null);
  assert.equal(r.better, null);
}
// 同額なら "same"
{
  const r = c({ medicalPaid: 150000, totalIncome: 4000000, selfMedPaid: 62000 });
  assert.equal(r.medical.deduction, 50000);
  assert.equal(r.selfMed.deduction, 50000);
  assert.equal(r.better, "same");
}
// どちらも0円 → better は null
assert.equal(c({ medicalPaid: 50000, selfMedPaid: 10000 }).better, null);
// 健康診断などの取組をしていない → セルフメディケーション税制は比較から外す
{
  const r = c({ medicalPaid: 60000, totalIncome: 4000000, selfMedPaid: 30000, didCheckup: false });
  assert.equal(r.selfMed.eligible, false);
  assert.equal(r.selfMed.deduction, 18000); // 金額は参考として出す
  assert.equal(r.better, null);
}
// 総所得金額等が空のときは注意書きを出す
assert.ok(c({ medicalPaid: 150000 }).notes.some((n) => n.includes("200万円以上と仮定")));
// 補てん額が医療費を上回るときは注意書きを出す
assert.ok(c({ medicalPaid: 50000, medicalReimbursed: 80000 }).notes.some((n) => n.includes("他の医療費から")));

// ---- ページの「計算例」(iryohi-kojo/index.html)と一致させる。表を変えたらここも変える ----
// 例1: 総所得金額等400万円、医療費25万円(保険金で5万円補てん)、税率10%
{
  const r = c({ totalIncome: 4000000, medicalPaid: 250000, medicalReimbursed: 50000, ratePct: 10 });
  assert.equal(r.medical.deduction, 100000);
  assert.equal(r.selfMed, null);
  assert.equal(r.better, "medical");
  assert.deepEqual(r.medical.refund.incomeTax, [10210]);
  assert.equal(r.medical.refund.residentTax, 10000);
}
// 例2: 総所得金額等150万円、医療費12万円、税率5% → 足切りは5%の75,000円
{
  const r = c({ totalIncome: 1500000, medicalPaid: 120000, ratePct: 5 });
  assert.equal(r.medical.threshold, 75000);
  assert.equal(r.medical.deduction, 45000);
  assert.equal(r.better, "medical");
  assert.deepEqual(r.medical.refund.incomeTax, [2297]);
  assert.equal(r.medical.refund.residentTax, 4500);
}
// 例3: 総所得金額等400万円、医療費6万円(うち対象の市販薬3万円)、税率20% → セルフメディケーション税制が有利
{
  const r = c({ totalIncome: 4000000, medicalPaid: 60000, selfMedPaid: 30000, ratePct: 20 });
  assert.equal(r.medical.deduction, 0);
  assert.equal(r.selfMed.deduction, 18000);
  assert.equal(r.better, "selfMed");
  assert.deepEqual(r.selfMed.refund.incomeTax, [3675]);
  assert.equal(r.selfMed.refund.residentTax, 1800);
}
// 例4: 総所得金額等300万円、医療費15万円(うち対象の市販薬12万円)、税率わからない → 88,000円(上限)で有利
{
  const r = c({ totalIncome: 3000000, medicalPaid: 150000, selfMedPaid: 120000, ratePct: null });
  assert.equal(r.medical.deduction, 50000);
  assert.equal(r.selfMed.deduction, 88000);
  assert.equal(r.selfMed.capped, true);
  assert.equal(r.better, "selfMed");
  assert.deepEqual(r.selfMed.refund.incomeTax, [4492, 17969]);
  assert.equal(r.selfMed.refund.residentTax, 8800);
  assert.deepEqual(r.medical.refund.incomeTax, [2552, 10210]);
  assert.equal(r.medical.refund.residentTax, 5000);
}

console.log("all tests passed");
