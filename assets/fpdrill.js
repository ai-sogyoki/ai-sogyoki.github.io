// FP3級・2級の計算問題ドリル(令和8年4月1日現在の法令に基づく自作問題)。DOM には触らない。
// 日本FP協会・金融財政事情研究会とは無関係。過去問は使っていない。
// 根拠:
//   NTA1420 国税庁 No.1420 退職金を受け取ったとき(退職所得)
//   NTA1490 国税庁 No.1490 一時所得
//   NTA2260 国税庁 No.2260 所得税の税率(速算表)
//   NTA4152 国税庁 No.4152 相続税の計算(基礎控除 3,000万円 + 600万円 × 法定相続人の数)
//   NTA4155 国税庁 No.4155 相続税の税率(速算表)
//   NTA4170 国税庁 No.4170 相続人の中に養子がいるとき(実子あり1人・実子なし2人まで)
//   NTA4408 国税庁 No.4408 贈与税の計算と税率(暦年課税。一般税率・特例税率)
//   CIVIL900 民法 第900条(法定相続分)
// 金額はすべて円の整数。6つの係数は BigInt で厳密に計算し、小数第3位に四捨五入した値を1000倍の整数で持つ。
(function (root) {
  "use strict";

  var MAN = 10000;

  var SOURCES = {
    NTA1420: { label: "国税庁 No.1420 退職金を受け取ったとき(退職所得)", url: "https://www.nta.go.jp/taxes/shiraberu/taxanswer/shotoku/1420.htm" },
    NTA1490: { label: "国税庁 No.1490 一時所得", url: "https://www.nta.go.jp/taxes/shiraberu/taxanswer/shotoku/1490.htm" },
    NTA2260: { label: "国税庁 No.2260 所得税の税率", url: "https://www.nta.go.jp/taxes/shiraberu/taxanswer/shotoku/2260.htm" },
    NTA4152: { label: "国税庁 No.4152 相続税の計算", url: "https://www.nta.go.jp/taxes/shiraberu/taxanswer/sozoku/4152.htm" },
    NTA4155: { label: "国税庁 No.4155 相続税の税率", url: "https://www.nta.go.jp/taxes/shiraberu/taxanswer/sozoku/4155.htm" },
    NTA4170: { label: "国税庁 No.4170 相続人の中に養子がいるとき", url: "https://www.nta.go.jp/taxes/shiraberu/taxanswer/sozoku/4170.htm" },
    NTA4408: { label: "国税庁 No.4408 贈与税の計算と税率(暦年課税)", url: "https://www.nta.go.jp/taxes/shiraberu/taxanswer/zoyo/4408.htm" },
    CIVIL900: { label: "民法 第900条(法定相続分)", url: "https://laws.e-gov.go.jp/law/129AC0000000089" }
  };

  // ---------------------------------------------------------------- 計算

  // 退職所得控除額(NTA1420)。勤続年数の1年未満の端数は1年に切り上げる。障害者退職の加算などは扱わない。
  function serviceYears(years, months) {
    return years + (months > 0 ? 1 : 0);
  }
  function retirementDeduction(years) {
    if (years <= 20) return Math.max(400000 * years, 800000);
    return 8000000 + 700000 * (years - 20);
  }
  // 退職所得の金額(1,000円未満の切り捨て前)。shortTerm: 役員等以外で勤続5年以下(短期退職手当等)
  function retirementIncome(amount, years, shortTerm) {
    var ded = retirementDeduction(years);
    var rest = Math.max(0, amount - ded);
    var income;
    if (shortTerm && rest > 3000000) income = 1500000 + (rest - 3000000);
    else income = Math.floor(rest / 2);
    return { deduction: ded, rest: rest, income: income };
  }

  // 一時所得(NTA1490)。特別控除は最高50万円。総所得金額に算入するのはその2分の1。
  function occasionalIncome(revenue, cost) {
    var before = Math.max(0, revenue - cost);
    var special = Math.min(500000, before);
    var income = before - special;
    return { before: before, special: special, income: income, half: Math.floor(income / 2) };
  }

  // 所得税の速算表(NTA2260)。課税される所得金額は1,000円未満切り捨て。復興特別所得税は含まない。
  var INCOME_BRACKETS = [
    [1949000, 5, 0], [3299000, 10, 97500], [6949000, 20, 427500], [8999000, 23, 636000],
    [17999000, 33, 1536000], [39999000, 40, 2796000], [Infinity, 45, 4796000]
  ];
  function incomeTax(taxable) {
    var t = Math.floor(Math.max(0, taxable) / 1000) * 1000;
    for (var i = 0; i < INCOME_BRACKETS.length; i++) {
      var b = INCOME_BRACKETS[i];
      if (t <= b[0]) return { taxable: t, ratePct: b[1], deduction: b[2], tax: Math.max(0, (t * b[1]) / 100 - b[2]) };
    }
  }

  // 贈与税の速算表(NTA4408)。基礎控除110万円を引いた後の金額に当てはめる。
  var GIFT_GENERAL = [
    [2000000, 10, 0], [3000000, 15, 100000], [4000000, 20, 250000], [6000000, 30, 650000],
    [10000000, 40, 1250000], [15000000, 45, 1750000], [30000000, 50, 2500000], [Infinity, 55, 4000000]
  ];
  var GIFT_SPECIAL = [
    [2000000, 10, 0], [4000000, 15, 100000], [6000000, 20, 300000], [10000000, 30, 900000],
    [15000000, 40, 1900000], [30000000, 45, 2650000], [45000000, 50, 4150000], [Infinity, 55, 6400000]
  ];
  function giftTax(amount, special) {
    var base = Math.max(0, amount - 1100000);
    var table = special ? GIFT_SPECIAL : GIFT_GENERAL;
    for (var i = 0; i < table.length; i++) {
      var b = table[i];
      if (base <= b[0]) return { base: base, ratePct: b[1], deduction: b[2], tax: Math.max(0, (base * b[1]) / 100 - b[2]) };
    }
  }

  // 相続税の速算表(NTA4155)
  var INHERIT_BRACKETS = [
    [10000000, 10, 0], [30000000, 15, 500000], [50000000, 20, 2000000], [100000000, 30, 7000000],
    [200000000, 40, 17000000], [300000000, 45, 27000000], [600000000, 50, 42000000], [Infinity, 55, 72000000]
  ];
  function inheritBracket(amount) {
    for (var i = 0; i < INHERIT_BRACKETS.length; i++) {
      var b = INHERIT_BRACKETS[i];
      if (amount <= b[0]) return { ratePct: b[1], deduction: b[2], tax: Math.max(0, (amount * b[1]) / 100 - b[2]) };
    }
  }

  // 家族構成: { spouse: bool, children: 実子の数, adopted: 養子の数, parents: 父母の数, siblings: 兄弟姉妹の数(全血) }
  // 子(実子+養子)がいれば父母・兄弟姉妹は相続人にならない。子がいなければ父母、父母もいなければ兄弟姉妹。
  // 相続の放棄があっても、相続税の計算では放棄がなかったものとする(NTA4152 注1)ので、ここでは放棄を区別しない。
  function heirGroup(f) {
    if (f.children + f.adopted > 0) return "children";
    if (f.parents > 0) return "parents";
    if (f.siblings > 0) return "siblings";
    return null;
  }
  // 法定相続人の数(相続税の計算用)。養子は実子がいれば1人、いなければ2人まで(NTA4170)
  function legalHeirCount(f) {
    var g = heirGroup(f);
    var n = f.spouse ? 1 : 0;
    if (g === "children") n += f.children + Math.min(f.adopted, f.children > 0 ? 1 : 2);
    else if (g === "parents") n += f.parents;
    else if (g === "siblings") n += f.siblings;
    return n;
  }
  function basicDeduction(f) {
    return 30000000 + 6000000 * legalHeirCount(f);
  }
  // 法定相続分(民法900条)。[分子, 分母] で返す。who: "spouse" | "child" | "parent" | "sibling"(1人あたり)
  function legalShare(f, who) {
    var g = heirGroup(f);
    var spouseShare = !g ? [1, 1] : g === "children" ? [1, 2] : g === "parents" ? [2, 3] : [3, 4];
    if (!f.spouse) spouseShare = [0, 1];
    if (who === "spouse") return f.spouse ? spouseShare : [0, 1];
    var count = g === "children" ? f.children + f.adopted : g === "parents" ? f.parents : g === "siblings" ? f.siblings : 0;
    var groupWho = { children: "child", parents: "parent", siblings: "sibling" }[g];
    if (who !== groupWho || count === 0) return [0, 1];
    var rest = [spouseShare[1] - spouseShare[0], spouseShare[1]]; // 配偶者の残り
    return [rest[0], rest[1] * count];
  }
  // 相続税の総額(法定相続分どおりに取得したと仮定)。法定相続分に応ずる取得金額は1,000円未満、総額は100円未満を切り捨て。
  // 養子の数の制限を超える場合の按分は扱わない(出題側で制限内にする)。
  function inheritanceTotal(estate, f) {
    var ded = basicDeduction(f);
    var taxable = Math.max(0, estate - ded);
    var parts = [];
    var g = heirGroup(f);
    function add(label, who, n) {
      var s = legalShare(f, who);
      var amt = Math.floor((taxable * s[0]) / s[1] / 1000) * 1000;
      var b = inheritBracket(amt);
      parts.push({ label: label, share: s, count: n, amount: amt, ratePct: b.ratePct, deduction: b.deduction, tax: b.tax });
    }
    if (f.spouse) add("配偶者", "spouse", 1);
    if (g === "children") add("子", "child", f.children + f.adopted);
    else if (g === "parents") add("父母", "parent", f.parents);
    else if (g === "siblings") add("兄弟姉妹", "sibling", f.siblings);
    var total = 0;
    parts.forEach(function (p) { total += p.tax * p.count; });
    total = Math.floor(total / 100) * 100;
    return { deduction: ded, taxable: taxable, parts: parts, total: total };
  }

  // 6つの係数(年1回複利・期末)。小数第3位に四捨五入した値 × 1000 の整数を返す。
  var COEF_NAMES = {
    shuka: "終価係数", genka: "現価係数", nenkinShuka: "年金終価係数",
    gensai: "減債基金係数", shihon: "資本回収係数", nenkinGenka: "年金現価係数"
  };
  var COEF_ORDER = ["shuka", "genka", "nenkinShuka", "gensai", "shihon", "nenkinGenka"];
  function coefficient(kind, ratePct, years) {
    var q = BigInt(100 + ratePct), d = BigInt(100), p = BigInt(ratePct);
    var qn = q ** BigInt(years), dn = d ** BigInt(years);
    var num, den;
    if (kind === "shuka") { num = qn; den = dn; }
    else if (kind === "genka") { num = dn; den = qn; }
    else if (kind === "nenkinShuka") { num = d * (qn - dn); den = p * dn; }
    else if (kind === "gensai") { num = p * dn; den = d * (qn - dn); }
    else if (kind === "nenkinGenka") { num = d * (qn - dn); den = p * qn; }
    else if (kind === "shihon") { num = p * qn; den = d * (qn - dn); }
    else throw new Error("unknown coefficient: " + kind);
    // round(num/den × 1000) を四捨五入で
    return Number((num * 2000n + den) / (den * 2n));
  }
  function coefText(milli) {
    var s = String(milli);
    while (s.length < 4) s = "0" + s;
    return s.slice(0, -3) + "." + s.slice(-3);
  }

  // ---------------------------------------------------------------- 出題

  // 再現できる乱数(mulberry32)。seed が同じなら同じ問題になる。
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
      int: function (lo, hi) { return lo + Math.floor(next() * (hi - lo + 1)); },
      pick: function (arr) { return arr[Math.floor(next() * arr.length)]; },
      chance: function (p) { return next() < p; }
    };
  }

  function yen(n) { return n.toLocaleString("ja-JP") + "円"; }
  function manYen(n) { return n === 0 ? "0円" : n % MAN === 0 ? (n / MAN).toLocaleString("ja-JP") + "万円" : yen(n); }
  function frac(s) { return s[0] === s[1] ? "全部" : s[0] + "/" + s[1]; }

  var GENERATORS = {};

  GENERATORS.taishoku = function (r) {
    var wantShort = r.chance(0.2);
    var years = wantShort ? r.int(2, 4) : r.int(3, 38);
    var months = r.chance(0.5) ? r.int(1, 11) : 0;
    var counted = serviceYears(years, months);
    // 役員以外なので、切り上げ後の勤続年数が5年以下なら短期退職手当等(出題の意図にかかわらず年数で決まる)
    var short = counted <= 5;
    // 金額は控除額の近く(-200万〜+2,000万円)から出し、答えが0円の問題ばかりにならないようにする
    var amount = short ? r.int(50, 120) * 10 * MAN : Math.max(100 * MAN, retirementDeduction(counted) + r.int(-20, 200) * 10 * MAN);
    var x = retirementIncome(amount, counted, short);
    var q = "会社員(役員ではない)のAさんは、勤続" + years + "年" + (months ? months + "か月" : "") + "で退職し、退職一時金 " + manYen(amount) +
      " を受け取った。Aさんの退職所得の金額はいくらか。(障害者になったことによる退職ではなく、ほかに退職金は受け取っていない。1,000円未満の切り捨ては考えなくてよい)";
    var steps = [
      "勤続年数: " + years + "年" + (months ? months + "か月 → 1年未満の端数は切り上げて " + counted + "年" : ""),
      counted <= 20
        ? "退職所得控除額: 40万円 × " + counted + "年 = " + manYen(400000 * counted) + (400000 * counted < 800000 ? " → 80万円に満たないので 80万円" : "")
        : "退職所得控除額: 800万円 + 70万円 × (" + counted + "年 − 20年) = " + manYen(x.deduction),
      x.rest > 0 ? "収入 − 控除: " + manYen(amount) + " − " + manYen(x.deduction) + " = " + manYen(x.rest) : "収入が退職所得控除額以下なので、退職所得は 0円"
    ];
    if (x.rest === 0) return { q: q, answer: 0, steps: steps, sources: ["NTA1420"] };
    if (short && x.rest > 3000000) {
      steps.push("勤続5年以下(短期退職手当等)で300万円を超えるため、300万円までは1/2、超える部分はそのまま: 150万円 + (" + manYen(x.rest) + " − 300万円) = " + manYen(x.income));
    } else {
      steps.push((short ? "勤続5年以下だが300万円以下なので通常どおり " : "") + "× 1/2 = " + manYen(x.income));
    }
    return { q: q, answer: x.income, steps: steps, sources: ["NTA1420"] };
  };

  GENERATORS.ichiji = function (r) {
    var kind = r.pick(["insurance", "insurance", "prize"]);
    var salary = r.int(30, 80) * 10 * MAN;
    var revenue, cost, q;
    if (kind === "insurance") {
      cost = r.int(100, 800) * MAN;
      revenue = cost + r.int(-5, 150) * MAN;
      q = "Bさんは、自分が保険料を負担していた一時払いではない養老保険の満期保険金 " + manYen(revenue) + " を受け取った。払込保険料の総額は " + manYen(cost) + " である。";
    } else {
      cost = 0;
      revenue = r.int(30, 300) * MAN;
      q = "Bさんは、懸賞の賞金(金銭) " + manYen(revenue) + " を受け取った。この賞金を得るために支出した金額はない。";
    }
    var x = occasionalIncome(revenue, cost);
    var total = salary + x.half;
    q += "Bさんのその年の所得がこのほかに給与所得 " + manYen(salary) + " だけのとき、Bさんの総所得金額はいくらか。";
    var steps = [
      "一時所得 = 総収入金額 − 収入を得るために支出した金額 − 特別控除(最高50万円)",
      manYen(revenue) + " − " + manYen(cost) + " = " + manYen(x.before) + (x.before < 500000 ? "(50万円以下なので特別控除はこの額まで)" : ""),
      manYen(x.before) + " − " + manYen(x.special) + " = 一時所得 " + manYen(x.income),
      "総所得金額に算入するのは一時所得の1/2: " + manYen(x.half),
      "総所得金額 = 給与所得 " + manYen(salary) + " + " + manYen(x.half) + " = " + manYen(total)
    ];
    return { q: q, answer: total, steps: steps, sources: ["NTA1490"] };
  };

  GENERATORS.shotokuzei = function (r) {
    var taxable = r.pick([r.int(50, 194), r.int(195, 329), r.int(330, 694), r.int(695, 899), r.int(900, 1799), r.int(1800, 3999)]) * MAN + r.int(0, 9) * 1000;
    var x = incomeTax(taxable);
    var q = "課税される所得金額が " + yen(taxable) + " のとき、所得税額(復興特別所得税を含まない)はいくらか。所得税の速算表を使って計算すること。";
    var steps = [
      "速算表で " + yen(taxable) + " が当てはまる段: 税率 " + x.ratePct + "%・控除額 " + yen(x.deduction),
      yen(taxable) + " × " + x.ratePct + "% − " + yen(x.deduction) + " = " + yen(x.tax)
    ];
    return { q: q, answer: x.tax, steps: steps, sources: ["NTA2260"], table: "income" };
  };

  function siblingNote(f) {
    return !f.children && !f.adopted && !f.parents && f.siblings ? "(兄弟姉妹はいずれも父母が同じ)" : "";
  }
  function familyText(f) {
    var parts = [];
    if (f.spouse) parts.push("配偶者");
    if (f.children) parts.push("実子" + f.children + "人");
    if (f.adopted) parts.push("養子" + f.adopted + "人");
    if (!f.children && !f.adopted) {
      if (f.parents) parts.push(f.parents === 2 ? "父と母" : "母");
      else if (f.siblings) parts.push("兄弟姉妹" + f.siblings + "人");
    }
    return parts.join("、");
  }
  function randomFamily(r, allowManyAdopted) {
    var f = { spouse: r.chance(0.8), children: 0, adopted: 0, parents: 0, siblings: 0 };
    var t = r.pick(["children", "children", "children", "parents", "siblings"]);
    if (t === "children") {
      f.children = r.int(0, 3);
      f.adopted = allowManyAdopted ? r.int(f.children ? 0 : 1, 3) : r.int(f.children ? 0 : 1, f.children ? 1 : 2);
      if (!allowManyAdopted && r.chance(0.6)) f.adopted = f.children ? 0 : f.adopted;
    } else if (t === "parents") {
      f.parents = r.int(1, 2);
    } else {
      f.siblings = r.int(1, 4);
    }
    if (!f.spouse && !heirGroup(f)) f.children = 1;
    return f;
  }

  GENERATORS.sozokuKiso = function (r) {
    var f = randomFamily(r, true);
    var renounce = (f.children + f.adopted) >= 2 && r.chance(0.4);
    var n = legalHeirCount(f);
    var q = "被相続人Cさんの相続人は、" + familyText(f) + " である" + (renounce ? "(このうち子の1人は相続を放棄した)" : "") +
      "。相続税の計算における遺産に係る基礎控除額はいくらか。" + siblingNote(f);
    var steps = ["基礎控除額 = 3,000万円 + 600万円 × 法定相続人の数"];
    if (renounce) steps.push("相続を放棄した人がいても、放棄がなかったものとして数える");
    if (f.adopted) {
      var lim = f.children > 0 ? 1 : 2;
      steps.push("養子は、実子が" + (f.children > 0 ? "いるので1人" : "いないので2人") + "まで数える: 養子 " + f.adopted + "人 → " + Math.min(f.adopted, lim) + "人");
    }
    steps.push("法定相続人の数: " + n + "人");
    steps.push("3,000万円 + 600万円 × " + n + "人 = " + manYen(basicDeduction(f)));
    return { q: q, answer: basicDeduction(f), steps: steps, sources: ["NTA4152", "NTA4170"] };
  };

  GENERATORS.sozokuBun = function (r) {
    var f = randomFamily(r, false);
    var g = heirGroup(f);
    var whoList = [];
    if (f.spouse) whoList.push("spouse");
    if (g) whoList.push({ children: "child", parents: "parent", siblings: "sibling" }[g]);
    var who = r.pick(whoList);
    var label = { spouse: "配偶者", child: "子1人", parent: "父母の1人", sibling: "兄弟姉妹の1人" }[who];
    // 課税遺産総額は 120万円の倍数(1/2・1/3・1/4・1/6・1/8・1/12 などで割り切れる)
    var taxable = r.int(5, 100) * 120 * MAN;
    var s = legalShare(f, who);
    var amt = (taxable * s[0]) / s[1];
    var q = "被相続人Dさんの相続人は " + familyText(f) + " である。課税遺産総額が " + manYen(taxable) +
      " のとき、相続税の総額を計算するうえで「" + label + "」の法定相続分に応ずる取得金額はいくらか。" + siblingNote(f);
    var spouseShare = legalShare(f, "spouse");
    var steps = [];
    if (f.spouse) steps.push("配偶者の法定相続分: " + (g === "children" ? "子と相続 → 1/2" : g === "parents" ? "父母と相続 → 2/3" : g === "siblings" ? "兄弟姉妹と相続 → 3/4" : "配偶者だけ → 全部"));
    if (g && who !== "spouse") {
      var cnt = g === "children" ? f.children + f.adopted : g === "parents" ? f.parents : f.siblings;
      var groupShare = f.spouse ? (spouseShare[1] - spouseShare[0]) + "/" + spouseShare[1] : "全部";
      steps.push((g === "children" ? "子" : g === "parents" ? "父母" : "兄弟姉妹") + "全体で " + groupShare + " を " + cnt + "人で均等に分ける" + (f.adopted ? "(養子も実子と同じ)" : "") + " → 1人 " + frac(s));
    }
    steps.push(manYen(taxable) + " × " + frac(s) + " = " + manYen(amt));
    return { q: q, answer: amt, steps: steps, sources: ["CIVIL900", "NTA4152"] };
  };

  GENERATORS.sozokuZei = function (r) {
    var f = randomFamily(r, false);
    var n = legalHeirCount(f);
    var ded = basicDeduction(f);
    var taxableUnits = r.int(1, 40); // 課税遺産総額 = 1,200万円 × k
    var estate = ded + taxableUnits * 1200 * MAN;
    var x = inheritanceTotal(estate, f);
    var q = "被相続人Eさんの相続人は " + familyText(f) + " である。課税価格の合計額が " + manYen(estate) +
      " のとき、相続税の総額はいくらか。(相続税の速算表を使う)" + siblingNote(f);
    var steps = [
      "基礎控除額: 3,000万円 + 600万円 × " + n + "人 = " + manYen(ded),
      "課税遺産総額: " + manYen(estate) + " − " + manYen(ded) + " = " + manYen(x.taxable)
    ];
    x.parts.forEach(function (p) {
      steps.push(p.label + (p.count > 1 ? "(1人あたり)" : "") + ": " + manYen(x.taxable) + " × " + frac(p.share) + " = " + manYen(p.amount) +
        " → " + manYen(p.amount) + " × " + p.ratePct + "% − " + manYen(p.deduction) + " = " + manYen(p.tax) + (p.count > 1 ? " × " + p.count + "人 = " + manYen(p.tax * p.count) : ""));
    });
    steps.push("相続税の総額: " + manYen(x.total));
    return { q: q, answer: x.total, steps: steps, sources: ["NTA4152", "NTA4155", "CIVIL900"], table: "inherit" };
  };

  GENERATORS.zoyo = function (r) {
    var cases = [
      { text: "20歳の子が父から", special: true },
      { text: "30歳の子が母から", special: true },
      { text: "25歳の孫が祖父から", special: true },
      { text: "妻が夫から", special: false },
      { text: "16歳の子が父から", special: false },
      { text: "40歳の弟が兄から", special: false }
    ];
    var c = r.pick(cases);
    var amount = (r.chance(0.6) ? r.int(12, 50) : r.int(51, 300)) * 10 * MAN;
    var x = giftTax(amount, c.special);
    var q = "その年中に、" + c.text + "現金 " + manYen(amount) + " の贈与を受けた(年齢は贈与を受けた年の1月1日現在。ほかに贈与はなく、相続時精算課税は選択していない)。この贈与に係る贈与税額はいくらか。";
    var steps = [
      c.special ? "18歳以上の人が直系尊属(父母・祖父母)から受けた贈与 → 特例税率(特例贈与財産用の速算表)" : "直系尊属からの贈与で18歳以上、に当たらない → 一般税率(一般贈与財産用の速算表)",
      "基礎控除後の課税価格: " + manYen(amount) + " − 110万円 = " + manYen(x.base)
    ];
    steps.push(x.base === 0 ? "110万円以下なので贈与税はかからない" : manYen(x.base) + " × " + x.ratePct + "% − " + manYen(x.deduction) + " = " + manYen(x.tax));
    return { q: q, answer: x.tax, steps: steps, sources: ["NTA4408"], table: c.special ? "giftSpecial" : "giftGeneral" };
  };

  GENERATORS.keisu = function (r) {
    var rate = r.int(1, 5);
    var years = r.pick([5, 10, 15, 20, 25, 30]);
    var kind = r.pick(COEF_ORDER);
    var amount = r.int(1, 50) * 10 * MAN; // 10万円単位
    var c = coefficient(kind, rate, years);
    var templates = {
      shuka: ["元本 " + manYen(amount) + " を年利" + rate + "%で" + years + "年間、1年複利で運用した場合の元利合計額はいくらか。", "元本 × 終価係数"],
      genka: [years + "年後に " + manYen(amount) + " を準備したい。年利" + rate + "%で1年複利で運用する場合、いま必要な元本はいくらか。", "目標額 × 現価係数"],
      nenkinShuka: ["毎年末に " + manYen(amount) + " ずつ積み立て、年利" + rate + "%で1年複利で運用した場合、" + years + "年後の元利合計額はいくらか。", "毎年の積立額 × 年金終価係数"],
      gensai: [years + "年後に " + manYen(amount) + " を準備するために、年利" + rate + "%で1年複利で運用しながら毎年末に同額を積み立てる。毎年の積立額はいくらか。", "目標額 × 減債基金係数"],
      shihon: ["元本 " + manYen(amount) + " を年利" + rate + "%で1年複利で運用しながら、" + years + "年間、毎年末に同額を取り崩す。毎年受け取れる金額はいくらか。", "元本 × 資本回収係数"],
      nenkinGenka: [years + "年間、毎年末に " + manYen(amount) + " ずつ受け取りたい。年利" + rate + "%で1年複利で運用する場合、いま必要な元本はいくらか。", "毎年の受取額 × 年金現価係数"]
    };
    var t = templates[kind];
    var answer = (amount * c) / 1000;
    var table = COEF_ORDER.map(function (k) { return { name: COEF_NAMES[k], value: coefText(coefficient(k, rate, years)) }; });
    var steps = [
      "使う係数: " + COEF_NAMES[kind] + "(" + t[1] + ")",
      manYen(amount) + " × " + coefText(c) + " = " + yen(answer)
    ];
    return { q: t[0] + "(下の係数表を使い、円単位で答える。税金・手数料は考えない)", answer: answer, steps: steps, sources: [], coefTable: { rate: rate, years: years, rows: table } };
  };

  var TOPICS = {
    taishoku: { title: "退職所得", gens: ["taishoku"] },
    ichiji: { title: "一時所得と総所得金額", gens: ["ichiji"] },
    shotokuzei: { title: "所得税の速算表", gens: ["shotokuzei"] },
    sozoku: { title: "相続税(基礎控除・法定相続分・総額)", gens: ["sozokuKiso", "sozokuBun", "sozokuZei"] },
    zoyo: { title: "贈与税(暦年課税)", gens: ["zoyo"] },
    keisu: { title: "6つの係数", gens: ["keisu"] }
  };

  // topic: TOPICS のキー、seed: 32bit の整数
  function generate(topic, seed) {
    var t = TOPICS[topic];
    if (!t) throw new Error("unknown topic: " + topic);
    var r = rng(seed);
    var gen = GENERATORS[r.pick(t.gens)];
    var p = gen(r);
    p.topic = topic;
    p.seed = seed >>> 0;
    p.sources = p.sources.map(function (k) { return SOURCES[k]; });
    return p;
  }

  // 入力文字列を円に。「1,050万」「1050万円」「10500000」「1,234,567円」に対応。読めなければ NaN
  function parseAnswer(text) {
    var s = String(text).replace(/[,，\s円]/g, "").replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xfee0); });
    var m = s.match(/^(\d+)(?:\.(\d+))?(万)?$/);
    if (!m) return NaN;
    if (!m[3]) return m[2] ? NaN : Number(m[1]);
    var dec = (m[2] || "").slice(0, 4);
    while (dec.length < 4) dec += "0";
    return Number(m[1]) * MAN + Number(dec);
  }

  var api = {
    serviceYears: serviceYears,
    retirementDeduction: retirementDeduction,
    retirementIncome: retirementIncome,
    occasionalIncome: occasionalIncome,
    incomeTax: incomeTax,
    giftTax: giftTax,
    inheritBracket: inheritBracket,
    legalHeirCount: legalHeirCount,
    basicDeduction: basicDeduction,
    legalShare: legalShare,
    inheritanceTotal: inheritanceTotal,
    coefficient: coefficient,
    coefText: coefText,
    generate: generate,
    parseAnswer: parseAnswer,
    TOPICS: TOPICS,
    COEF_NAMES: COEF_NAMES,
    COEF_ORDER: COEF_ORDER,
    INCOME_BRACKETS: INCOME_BRACKETS,
    GIFT_GENERAL: GIFT_GENERAL,
    GIFT_SPECIAL: GIFT_SPECIAL,
    INHERIT_BRACKETS: INHERIT_BRACKETS,
    SOURCES: SOURCES
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.FpDrill = api;
})(this);
