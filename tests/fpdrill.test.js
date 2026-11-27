// node tests/fpdrill.test.js
const assert = require("node:assert/strict");
const D = require("../assets/fpdrill.js");

// ---- 退職所得(国税庁 No.1420 の計算例) ----
assert.equal(D.serviceYears(10, 2), 11); // 10年2か月 → 11年
assert.equal(D.retirementDeduction(11), 4400000); // 例1: 440万円
assert.equal(D.retirementDeduction(30), 15000000); // 例2: 1,500万円
assert.equal(D.retirementDeduction(1), 800000); // 80万円に満たない → 80万円
assert.equal(D.retirementDeduction(20), 8000000);
assert.equal(D.retirementDeduction(21), 8700000);
assert.equal(D.retirementIncome(20000000, 30, false).income, 2500000); // (2,000万 − 1,500万) × 1/2
assert.equal(D.retirementIncome(3000000, 30, false).income, 0); // 控除以下 → 0
// 短期退職手当等: 300万円を超える部分は1/2しない
assert.equal(D.retirementIncome(8000000, 5, true).income, 1500000 + (8000000 - 2000000 - 3000000)); // 残り600万 → 150万 + 300万
assert.equal(D.retirementIncome(4000000, 5, true).income, 1000000); // 残り200万(300万以下)→ 1/2

// ---- 一時所得(No.1490) ----
assert.deepEqual(D.occasionalIncome(3000000, 2000000), { before: 1000000, special: 500000, income: 500000, half: 250000 });
assert.equal(D.occasionalIncome(2300000, 2000000).income, 0); // 30万円 → 特別控除で0
assert.equal(D.occasionalIncome(1000000, 2000000).before, 0); // 損失はマイナスにしない

// ---- 所得税の速算表(No.2260) ----
assert.equal(D.incomeTax(7000000).tax, 974000); // 700万 × 23% − 636,000
assert.equal(D.incomeTax(1949000).tax, 97450);
assert.equal(D.incomeTax(1950000).tax, 97500);
assert.equal(D.incomeTax(1949999).taxable, 1949000); // 1,000円未満切り捨て
assert.equal(D.incomeTax(50000000).tax, 50000000 * 0.45 - 4796000);

// 段の境目で税額がつながっているか(表の打ち間違いの検出)。次の段の最初の金額 x で、下の段と上の段の式が同じ値になる
function continuous(brackets, step) {
  for (let i = 0; i + 1 < brackets.length; i++) {
    const x = brackets[i][0] + step;
    const lower = (x * brackets[i][1]) / 100 - brackets[i][2];
    const upper = (x * brackets[i + 1][1]) / 100 - brackets[i + 1][2];
    assert.ok(Math.abs(lower - upper) < 1e-6, "境目 " + x + " で不連続: " + lower + " / " + upper);
  }
}
continuous(D.INCOME_BRACKETS, 1000); // 所得税は1,000円刻み(境目は 1,949,000 と 1,950,000)
continuous(D.GIFT_GENERAL, 0);
continuous(D.GIFT_SPECIAL, 0);
continuous(D.INHERIT_BRACKETS, 0);

// ---- 贈与税(No.4408 の計算例) ----
assert.equal(D.giftTax(5000000, false).tax, 530000); // 一般: 390万 × 20% − 25万
assert.equal(D.giftTax(5000000, true).tax, 485000); // 特例: 390万 × 15% − 10万 = 48.5万
assert.equal(D.giftTax(1100000, true).tax, 0);
assert.equal(D.giftTax(1000000, false).tax, 0);
assert.equal(D.giftTax(3100000, false).tax, 200000); // 200万 × 10%
assert.equal(D.giftTax(3100000, true).tax, 200000);

// ---- 相続税(No.4152・4155・4170、民法900条) ----
const f = (o) => Object.assign({ spouse: false, children: 0, adopted: 0, parents: 0, siblings: 0 }, o);
assert.equal(D.legalHeirCount(f({ spouse: true, children: 2 })), 3);
assert.equal(D.legalHeirCount(f({ spouse: true, children: 1, adopted: 2 })), 3); // 実子あり → 養子は1人まで
assert.equal(D.legalHeirCount(f({ adopted: 3 })), 2); // 実子なし → 養子は2人まで
assert.equal(D.legalHeirCount(f({ spouse: true, parents: 2 })), 3);
assert.equal(D.legalHeirCount(f({ spouse: true, children: 1, parents: 2 })), 2); // 子がいれば父母は相続人でない
assert.equal(D.basicDeduction(f({ spouse: true, children: 2 })), 48000000);
assert.equal(D.basicDeduction(f({ spouse: true })), 36000000);

assert.deepEqual(D.legalShare(f({ spouse: true, children: 2 }), "spouse"), [1, 2]);
assert.deepEqual(D.legalShare(f({ spouse: true, children: 2 }), "child"), [1, 4]);
assert.deepEqual(D.legalShare(f({ spouse: true, parents: 2 }), "spouse"), [2, 3]);
assert.deepEqual(D.legalShare(f({ spouse: true, parents: 2 }), "parent"), [1, 6]);
assert.deepEqual(D.legalShare(f({ spouse: true, siblings: 3 }), "spouse"), [3, 4]);
assert.deepEqual(D.legalShare(f({ spouse: true, siblings: 3 }), "sibling"), [1, 12]);
assert.deepEqual(D.legalShare(f({ children: 3 }), "child"), [1, 3]);
assert.deepEqual(D.legalShare(f({ spouse: true }), "spouse"), [1, 1]);
assert.deepEqual(D.legalShare(f({ spouse: true, children: 1, adopted: 1 }), "child"), [1, 4]); // 養子も実子と同じ
assert.deepEqual(D.legalShare(f({ spouse: true, children: 2 }), "parent"), [0, 1]);

// 課税価格1億円・配偶者と子2人 → 基礎控除4,800万、課税遺産5,200万、総額630万円(よく使われる計算例)
{
  const x = D.inheritanceTotal(100000000, f({ spouse: true, children: 2 }));
  assert.equal(x.taxable, 52000000);
  assert.equal(x.parts[0].tax, 3400000); // 2,600万 × 15% − 50万
  assert.equal(x.parts[1].tax, 1450000); // 1,300万 × 15% − 50万
  assert.equal(x.total, 6300000);
}
assert.equal(D.inheritanceTotal(30000000, f({ spouse: true, children: 2 })).total, 0); // 基礎控除以下

// ---- 6つの係数(2%・10年の標準的な係数表の値) ----
const c = (k) => D.coefText(D.coefficient(k, 2, 10));
assert.equal(c("shuka"), "1.219");
assert.equal(c("genka"), "0.820");
assert.equal(c("nenkinShuka"), "10.950");
assert.equal(c("gensai"), "0.091");
assert.equal(c("shihon"), "0.111");
assert.equal(c("nenkinGenka"), "8.983");
assert.equal(D.coefText(D.coefficient("nenkinGenka", 1, 10)), "9.471");
assert.equal(D.coefText(D.coefficient("shuka", 5, 1)), "1.050");
assert.equal(D.coefText(D.coefficient("shuka", 5, 2)), "1.103"); // 1.1025 → 四捨五入で 1.103(浮動小数だと誤りやすい)
assert.equal(D.coefText(D.coefficient("shuka", 1, 2)), "1.020"); // 1.0201

// ---- 解答の読み取り ----
assert.equal(D.parseAnswer("1,050万"), 10500000);
assert.equal(D.parseAnswer("48.5万円"), 485000);
assert.equal(D.parseAnswer("２５００００"), 250000);
assert.equal(D.parseAnswer("1,234,567円"), 1234567);
assert.ok(Number.isNaN(D.parseAnswer("12.5")));
assert.ok(Number.isNaN(D.parseAnswer("abc")));

// ---- 出題: 全分野 × 3,000 シード ----
const yenText = (n) => n.toLocaleString("ja-JP");
for (const topic of Object.keys(D.TOPICS)) {
  const seen = new Set();
  for (let seed = 1; seed <= 3000; seed++) {
    const p = D.generate(topic, seed);
    assert.ok(Number.isInteger(p.answer) && p.answer >= 0, topic + " seed " + seed + ": 答えが0以上の整数でない " + p.answer);
    assert.ok(p.q.length > 20 && p.steps.length >= 2, topic + " seed " + seed);
    // 解説の最後の行に答えの数字が出ていること(円表記・万円表記のどちらか)
    const last = p.steps[p.steps.length - 1];
    const ok = last.includes(yenText(p.answer)) || (p.answer % 10000 === 0 && last.includes(yenText(p.answer / 10000) + "万円")) || (p.answer === 0 && /かからない|0円|0万円/.test(last));
    assert.ok(ok, topic + " seed " + seed + ": 解説の最後に答えがない: " + last + " / " + p.answer);
    assert.deepEqual(D.generate(topic, seed), p); // 同じシードなら同じ問題
    seen.add(p.q);
  }
  assert.ok(seen.size > 500, topic + ": 問題の種類が少ない " + seen.size);
}
// 退職所得: 問題文と解説から金額・年数を読み取り、独立に検算(切り上げ後5年以下は必ず短期退職手当等)
let shortCount = 0;
for (let seed = 1; seed <= 3000; seed++) {
  const p = D.generate("taishoku", seed);
  const amount = Number(p.q.match(/退職一時金 ([\d,]+)万円/)[1].replace(/,/g, "")) * 10000;
  const counted = Number(p.steps[0].match(/(\d+)年$/)[1]);
  const rest = Math.max(0, amount - D.retirementDeduction(counted));
  const expected = counted <= 5 && rest > 3000000 ? 1500000 + rest - 3000000 : rest / 2;
  assert.equal(p.answer, expected, "taishoku seed " + seed);
  if (counted <= 5 && rest > 3000000) shortCount++;
}
assert.ok(shortCount > 50, "短期退職手当等の問題が少ない " + shortCount);
// 出典はすべて https の URL
for (const topic of Object.keys(D.TOPICS)) {
  for (let seed = 1; seed <= 200; seed++) assert.ok(D.generate(topic, seed).sources.every((s) => /^https:\/\//.test(s.url)));
}

console.log("fpdrill: all tests passed");
