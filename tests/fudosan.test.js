// node tests/fudosan.test.js
const assert = require("node:assert/strict");
const { calc, depreciation, usedLife, blueDeduction, lossOffset, LIVES, RATES } = require("../assets/fudosan.js");

// ---- 耐用年数・償却率(国税庁の表) ----
assert.equal(LIVES.wood, 22);
assert.equal(LIVES.mortar, 20);
assert.equal(LIVES.rc, 47);
assert.equal(LIVES.brick, 38);
assert.equal(LIVES.steel4, 34);
assert.equal(LIVES.steel3_4, 27);
assert.equal(LIVES.steel3, 19);
assert.equal(RATES[22], 46); // 0.046
assert.equal(RATES[47], 22); // 0.022
assert.equal(RATES[14], 72); // 0.072
assert.equal(RATES[2], 500);
assert.equal(RATES[3], 334);
assert.equal(RATES[27], 38);
assert.equal(RATES[19], 53);

// ---- 簡便法の耐用年数(経過年数は月数で受け取る) ----
assert.equal(usedLife(22, 10 * 12), 14); // 一部経過: (22-10)+10×20% = 14
assert.equal(usedLife(22, 22 * 12), 4); // 全部経過: 22×20% = 4.4 → 4
assert.equal(usedLife(22, 30 * 12), 4); // 全部経過(超過)
assert.equal(usedLife(47, 30 * 12), 23); // (47-30)+6 = 23
assert.equal(usedLife(47, 47 * 12), 9); // 9.4 → 9
assert.equal(usedLife(19, 19 * 12), 3); // 3.8 → 3
assert.equal(usedLife(20, 10 * 12 + 6), 11); // (240-126)+25.2 = 139.2か月 = 11.6年 → 11
assert.equal(usedLife(22, 21 * 12 + 11), 4); // (264-263)+52.6 = 53.6か月 = 4.46年 → 4
assert.equal(usedLife(7, 7 * 12), 2); // 1.4年 → 2年未満は2年
assert.equal(usedLife(10, 10 * 12), 2); // ちょうど2年
assert.equal(usedLife(22, 0), 22); // 経過0なら法定耐用年数

// ---- 減価償却費(定額法・取得年は月割・端数は切上げ・1円残す) ----
const dep = (o) => depreciation(Object.assign({ structure: "wood", used: false, cost: 0, acqYear: 2026, acqMonth: 1 }, o));
{
  const r = dep({ structure: "rc", cost: 10000000, acqYear: 2020, acqMonth: 1 });
  assert.equal(r.status, "ok");
  assert.equal(r.life, 47);
  assert.equal(r.rate, 22);
  assert.equal(r.months, 12);
  assert.equal(r.amount, 220000);
  assert.equal(r.openingBook, 10000000 - 220000 * 6);
}
{ // 取得年は月割(4月取得 → 9か月)
  const r = dep({ cost: 10000000, acqYear: 2026, acqMonth: 4 });
  assert.equal(r.months, 9);
  assert.equal(r.amount, 345000);
  assert.equal(r.openingBook, 10000000);
  assert.equal(r.closingBook, 10000000 - 345000);
}
assert.equal(dep({ cost: 10000000, acqMonth: 12 }).months, 1);
assert.equal(dep({ cost: 10000000, acqMonth: 12 }).amount, 38334); // 38,333.33… → 切上げ
assert.equal(dep({ cost: 1000001, acqMonth: 1 }).amount, 46001); // 46,000.046 → 切上げ
{ // 中古: 木造・経過10年 → 14年(0.072)
  const r = dep({ used: true, elapsedYears: 10, elapsedMonths: 0, cost: 6000000, acqYear: 2026, acqMonth: 4 });
  assert.equal(r.life, 14);
  assert.equal(r.legalLife, 22);
  assert.equal(r.rate, 72);
  assert.equal(r.amount, 324000);
}
{ // 中古: 経過年数+月数
  const r = dep({ structure: "mortar", used: true, elapsedYears: 10, elapsedMonths: 6, cost: 1000000, acqYear: 2026, acqMonth: 1 });
  assert.equal(r.life, 11);
  assert.equal(r.rate, 91);
}
{ // 最後の年は1円を残す: 木造中古・全部経過(4年, 0.250)、2023年1月取得 → 2023〜2025で75%償却済み
  const r = dep({ used: true, elapsedYears: 30, cost: 1000000, acqYear: 2023, acqMonth: 1 });
  assert.equal(r.life, 4);
  assert.equal(r.openingBook, 250000);
  assert.equal(r.amount, 249999);
  assert.equal(r.closingBook, 1);
  assert.equal(r.status, "ok");
}
{ // すでに償却が終わっている
  const r = dep({ used: true, elapsedYears: 30, cost: 1000000, acqYear: 2020, acqMonth: 1 });
  assert.equal(r.status, "fully_depreciated");
  assert.equal(r.amount, 0);
  assert.equal(r.openingBook, 1);
}
// 範囲外・入力不足
assert.equal(dep({ cost: 1000000, acqYear: 2007, acqMonth: 3 }).status, "check"); // 平成19年3月以前は旧定額法
assert.equal(dep({ cost: 1000000, acqYear: 2007, acqMonth: 4 }).status, "ok");
assert.equal(dep({ cost: 1000000, acqYear: 2027, acqMonth: 1 }).status, "not_yet");
assert.equal(dep({ cost: 0 }).status, "need_input");
assert.equal(dep({ cost: 1000000, structure: "xxx" }).status, "need_input");
assert.equal(dep({ cost: 1000000, acqMonth: 13 }).status, "need_input");
assert.equal(dep({ cost: 1000000, acqYear: "" }).status, "need_input");
assert.equal(dep({ cost: 1000000 }).amount, 46000);

// ---- 青色申告特別控除 ----
assert.deepEqual(blueDeduction("white", "yes", 3000000), { max: 0, amount: 0 });
assert.deepEqual(blueDeduction("blue65", "yes", 3000000), { max: 650000, amount: 650000 });
assert.deepEqual(blueDeduction("blue55", "yes", 3000000), { max: 550000, amount: 550000 });
assert.deepEqual(blueDeduction("blue10", "yes", 3000000), { max: 100000, amount: 100000 });
assert.deepEqual(blueDeduction("blue65", "no", 3000000), { max: 100000, amount: 100000 }); // 事業的規模でなければ10万円
assert.deepEqual(blueDeduction("blue65", "unsure", 3000000), { max: 100000, amount: 100000 });
assert.deepEqual(blueDeduction("blue65", "yes", 400000), { max: 650000, amount: 400000 }); // 所得が限度
assert.deepEqual(blueDeduction("blue10", "no", 60000), { max: 100000, amount: 60000 });
assert.deepEqual(blueDeduction("blue65", "yes", -100000), { max: 650000, amount: 0 }); // 赤字なら0
assert.deepEqual(blueDeduction("blue10", "no", 0), { max: 100000, amount: 0 });

// ---- 赤字のうち損益通算できる額(土地取得のための借入金利子の部分は通算できない) ----
assert.deepEqual(lossOffset(-100, 90), { offsetable: 10, nonOffsetable: 90 }); // 決算書の書き方の例: △100、利子90 → △10
assert.deepEqual(lossOffset(-150000, 180000), { offsetable: 0, nonOffsetable: 150000 });
assert.deepEqual(lossOffset(-150000, 150000), { offsetable: 0, nonOffsetable: 150000 });
assert.deepEqual(lossOffset(-500000, 0), { offsetable: 500000, nonOffsetable: 0 });
assert.deepEqual(lossOffset(300000, 100000), { offsetable: 0, nonOffsetable: 0 }); // 黒字

// ---- calc 全体 ----
const base = {
  revenue: 0, taxes: 0, insurance: 0, management: 0, repair: 0, interest: 0, landInterest: 0, other: 0,
  depMode: "manual", depreciation: 0, filing: "white", scale: "no", employee: true, otherIncome: 0, wantsFiling: false, ratePct: null
};
const c = (o) => calc(Object.assign({}, base, o));

// 空の入力
{
  const r = c({});
  assert.equal(r.revenue, 0);
  assert.equal(r.expenses, 0);
  assert.equal(r.income, 0);
  assert.equal(r.incomeTax, "not_required");
  assert.equal(r.residentTax, "not_required");
  assert.equal(r.estimate, null);
}
// 不正な入力は0円扱い
assert.equal(c({ revenue: "abc", taxes: -5 }).income, 0);

// 20万円の境目(会社員): ちょうどは不要、超えると必要
{
  const r = c({ revenue: 200000, ratePct: 10 });
  assert.equal(r.income, 200000);
  assert.equal(r.incomeTax, "not_required");
  assert.equal(r.residentTax, "required");
  assert.deepEqual(r.estimate, { kind: "tax", rates: [10], incomeTax: [0], residentTax: 20000 });
}
{
  const r = c({ revenue: 200001, ratePct: 10 });
  assert.equal(r.incomeTax, "required");
  assert.equal(r.residentTax, "covered");
  assert.deepEqual(r.estimate, { kind: "tax", rates: [10], incomeTax: [20420], residentTax: 20000 });
}
// 他の給与以外の所得と合算して判定
assert.equal(c({ revenue: 150000, otherIncome: 50000 }).incomeTax, "not_required");
assert.equal(c({ revenue: 150000, otherIncome: 50001 }).incomeTax, "required");
// 20万円以下でも、医療費控除などで確定申告するなら含める
{
  const r = c({ revenue: 100000, wantsFiling: true, ratePct: 5 });
  assert.equal(r.incomeTax, "include");
  assert.equal(r.residentTax, "covered");
  assert.deepEqual(r.estimate.incomeTax, [5105]);
}
// 会社員以外は判定しない
assert.equal(c({ revenue: 100000, employee: false }).incomeTax, "check");
// 税率がわからないときは5%〜20%の幅
assert.deepEqual(c({ revenue: 1000000 }).estimate.rates, [5, 20]);
assert.deepEqual(c({ revenue: 1000000 }).estimate.incomeTax, [51050, 204200]);
// 青色の控除は所得を超えない、白色は0
{
  const r = c({ revenue: 400000, filing: "blue65", scale: "yes" });
  assert.equal(r.incomeBeforeBlue, 400000);
  assert.equal(r.blue.amount, 400000);
  assert.equal(r.income, 0);
  // レビューで修正: 控除前40万円は20万円超。青色の控除は申告して初めて受けられるので「申告が必要」
  assert.equal(r.incomeTax, "required");
  assert.equal(r.residentTax, "covered");
}
assert.equal(c({ revenue: 400000, filing: "white", scale: "yes" }).blue.amount, 0);
// 土地取得の利子は経費の一部(内訳)。経費の合計に二重に入れない。利子を超える土地利子は利子までに抑える
assert.equal(c({ revenue: 1000000, interest: 100000, landInterest: 50000 }).expenses, 100000);
assert.equal(c({ revenue: 0, interest: 100000, landInterest: 300000 }).landInterest, 100000);
// 建物の減価償却を計算して使う
{
  const r = c({ revenue: 1000000, depMode: "building", building: { structure: "wood", used: false, cost: 10000000, acqYear: 2026, acqMonth: 4 } });
  assert.equal(r.depreciation, 345000);
  assert.equal(r.dep.status, "ok");
  assert.equal(r.income, 655000);
}
// 建物の計算が範囲外なら減価償却費は0として扱い、その旨を返す
{
  const r = c({ revenue: 1000000, depMode: "building", building: { structure: "wood", cost: 10000000, acqYear: 2005, acqMonth: 1 } });
  assert.equal(r.depreciation, 0);
  assert.equal(r.dep.status, "check");
  assert.ok(r.notes.some((n) => n.includes("平成19年3月31日以前")));
}
// 赤字・土地利子なし → 全額通算、戻る可能性の目安
{
  const r = c({ revenue: 500000, repair: 1000000, ratePct: 20 });
  assert.equal(r.income, -500000);
  assert.equal(r.offsetable, 500000);
  assert.equal(r.incomeTax, "refund_possible");
  assert.equal(r.residentTax, "covered_if_filed");
  assert.deepEqual(r.estimate, { kind: "refund", rates: [20], incomeTax: [102100], residentTax: 50000 });
}
// 赤字で通算できる額がなく、他の所得が20万円超なら申告は必要
{
  const r = c({ revenue: 600000, interest: 750000, landInterest: 750000, otherIncome: 300000 });
  assert.equal(r.offsetable, 0);
  assert.equal(r.incomeTax, "required");
}

// ---- ページの「計算例」(fudosan-shotoku/index.html)と一致させる。表を変えたらここも変える ----
// 例1: 会社員・白色。区分マンション(RC・建物1,000万円・2020年1月取得)。家賃96万円、管理費等24万・固定資産税6万・保険1万・利子10万、税率20%
{
  const r = c({
    revenue: 960000, management: 240000, taxes: 60000, insurance: 10000, interest: 100000,
    depMode: "building", building: { structure: "rc", used: false, cost: 10000000, acqYear: 2020, acqMonth: 1 }, ratePct: 20
  });
  assert.equal(r.depreciation, 220000);
  assert.equal(r.expenses, 630000);
  assert.equal(r.income, 330000);
  assert.equal(r.incomeTax, "required");
  assert.deepEqual(r.estimate, { kind: "tax", rates: [20], incomeTax: [67386], residentTax: 33000 });
}
// 例2: 会社員・青色(事業的規模ではない → 10万円)。中古木造アパート6室(経過10年 → 14年)、建物600万円・2026年4月取得、
//      家賃270万円、経費70万円+減価償却、税率10%
{
  const r = c({
    revenue: 2700000, management: 135000, repair: 100000, insurance: 50000, interest: 300000, other: 115000,
    depMode: "building", building: { structure: "wood", used: true, elapsedYears: 10, elapsedMonths: 0, cost: 6000000, acqYear: 2026, acqMonth: 4 },
    filing: "blue65", scale: "no", ratePct: 10
  });
  assert.equal(r.depreciation, 324000);
  assert.equal(r.expenses, 1024000);
  assert.equal(r.incomeBeforeBlue, 1676000);
  assert.equal(r.blue.amount, 100000);
  assert.equal(r.income, 1576000);
  assert.equal(r.incomeTax, "required");
  assert.deepEqual(r.estimate, { kind: "tax", rates: [10], incomeTax: [160909], residentTax: 157600 });
}
// 例3: 会社員・新築1年目で赤字。収入108万、経費152.9万(うち利子30万、うち土地分12万)、税率10%
{
  const r = c({
    revenue: 1080000, taxes: 600000, management: 54000, insurance: 30000, interest: 300000, landInterest: 120000, other: 200000,
    depreciation: 345000, ratePct: 10
  });
  assert.equal(r.expenses, 1529000);
  assert.equal(r.income, -449000);
  assert.equal(r.offsetable, 329000);
  assert.equal(r.nonOffsetable, 120000);
  assert.equal(r.incomeTax, "refund_possible");
  assert.deepEqual(r.estimate, { kind: "refund", rates: [10], incomeTax: [33590], residentTax: 32900 });
}
// 例4: 会社員。赤字15万円が土地の利子18万円以下 → 通算できる赤字なし、所得税の確定申告は不要
{
  const r = c({ revenue: 600000, interest: 400000, landInterest: 180000, repair: 350000, ratePct: 10 });
  assert.equal(r.expenses, 750000);
  assert.equal(r.income, -150000);
  assert.equal(r.offsetable, 0);
  assert.equal(r.incomeTax, "not_required");
  assert.equal(r.residentTax, "not_required");
  assert.equal(r.estimate, null);
}

// レビューで追加: 青色申告特別控除は期限内に確定申告した場合だけ受けられるので、20万円の判定は控除前の所得で行う
{
  // 控除前25万・青色10万 → 控除後15万だが、申告しないと控除は受けられない → 申告が必要
  const r = c({ revenue: 250000, filing: "blue10", scale: "no", ratePct: 10 });
  assert.equal(r.incomeBeforeBlue, 250000);
  assert.equal(r.income, 150000);
  assert.equal(r.incomeTax, "required");
  assert.equal(r.residentTax, "covered");
}
{
  // 控除前15万・青色 → 20万円以下なので所得税の申告は不要(申告しないなら控除もなし)。住民税の申告は必要
  const r = c({ revenue: 150000, filing: "blue10", scale: "no", ratePct: 10 });
  assert.equal(r.incomeTax, "not_required");
  assert.equal(r.residentTax, "required");
}
{
  // 白色なら控除はないので従来どおり
  const r = c({ revenue: 200000, filing: "white", ratePct: 10 });
  assert.equal(r.incomeTax, "not_required");
}

console.log("all tests passed");
