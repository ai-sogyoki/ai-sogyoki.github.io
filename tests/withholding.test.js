// node tests/withholding.test.js
const assert = require("node:assert/strict");
const { withholdingTax, compute, reverse } = require("../assets/withholding.js");

// 国税庁 No.2795 の考え方に沿った手計算の値
assert.equal(withholdingTax(10000), 1021);
assert.equal(withholdingTax(100000), 10210);
assert.equal(withholdingTax(55555), 5672); // 5672.1655 → 切り捨て
assert.equal(withholdingTax(1000000), 102100);
assert.equal(withholdingTax(1500000), 204200); // 500,000×20.42% + 102,100
assert.equal(withholdingTax(0), 0);

// 区分記載: 源泉は税抜報酬にだけかかる
assert.deepEqual(compute(100000, "separate"), { reward: 100000, consumptionTax: 10000, base: 100000, tax: 10210, total: 110000, net: 99790 });
// 税込一括: 源泉は税込額にかかる
assert.equal(compute(100000, "inclusive").tax, 11231); // 110,000 × 10.21% = 11231.0
// 消費税なし
assert.equal(compute(100000, "none").net, 89790);

// 逆算: 求めた報酬で目標以上になり、1円少ないと目標未満(=最小)であること
for (const mode of ["separate", "inclusive", "none"]) {
  for (const target of [1, 999, 50000, 89790, 99790, 300000, 897900, 1000000, 1234567, 5000000]) {
    const r = reverse(target, mode);
    assert.ok(r.net >= target, `${mode} ${target}: net ${r.net}`);
    if (r.reward > 0) assert.ok(compute(r.reward - 1, mode).net < target, `${mode} ${target}: not minimal`);
  }
}
// 切り捨てのため 99,999円 と 100,000円 は同じ振込額 89,790円になる。逆算は最小の 99,999円 を返す
assert.equal(compute(99999, "none").net, 89790);
assert.equal(reverse(89790, "none").reward, 99999);

// gensen-gyakusan/index.html の「計算例」の表と一致すること(表を変えたらここも変える)
for (const [reward, ct, tax, net] of [
  [50000, 5000, 5105, 49895],
  [100000, 10000, 10210, 99790],
  [300000, 30000, 30630, 299370],
  [1500000, 150000, 204200, 1445800],
]) {
  const r = compute(reward, "separate");
  assert.deepEqual([r.consumptionTax, r.tax, r.net], [ct, tax, net], `example ${reward}`);
}

// 単調性(二分探索の前提)を100万円の境目付近で確認
for (const mode of ["separate", "inclusive", "none"]) {
  for (let r = 899000; r < 1101000; r++) {
    assert.ok(compute(r + 1, mode).net >= compute(r, mode).net, `${mode} not monotonic at ${r}`);
  }
}
console.log("all tests passed");
