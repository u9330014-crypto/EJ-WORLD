/**
 * 家計與投資的純計算。沒有 DOM，瀏覽器與 node 測試共用。
 *
 * 計息：
 * - div12：月利率 = 年利率 ÷ 12
 * - actual365：利息 = 本金 × 年利率 × 實際天數 ÷ 365
 *
 * 本息平均的固定月付以月利率（年利率 ÷ 12）的年金公式計算。
 * 最後一期結清餘額，避免四捨五入留下尾差。
 */

export const MAINT_WARN = 166;
export const MAINT_ALERT = 140;

/** 固定國定假日。農曆假期不內建，繳款日可手動改。 */
export const TAIWAN_HOLIDAYS = [
  '2026-01-01', '2027-01-01', '2028-01-01',
  '2026-02-28', '2027-02-28', '2028-02-28',
  '2026-04-04', '2027-04-04', '2028-04-04',
  '2026-05-01', '2027-05-01', '2028-05-01',
  '2026-10-10', '2027-10-10', '2028-10-10'
];

export function roundMoney(n, digits = 2) {
  const f = 10 ** digits;
  return Math.round((Number(n) + Number.EPSILON) * f) / f;
}

export function roundCcy(n, ccy) {
  return roundMoney(n, ccy === 'TWD' ? 0 : 2);
}

export function monthlyRate(annualPct) {
  return (Number(annualPct) || 0) / 100 / 12;
}

/** 本息平均每期應付。年利率 0 時為本金均攤。 */
export function equalPayment(principal, annualPct, periods) {
  const p = Number(principal) || 0;
  const n = Math.round(Number(periods) || 0);
  if (p <= 0 || n <= 0) return 0;
  const r = monthlyRate(annualPct);
  if (r === 0) return p / n;
  const pow = (1 + r) ** n;
  return p * r * pow / (pow - 1);
}

/**
 * 單期利息。
 * actual365 必須有正的天數；div12 忽略天數。
 */
export function periodInterest(principal, annualPct, method, days) {
  const p = Number(principal) || 0;
  const annual = (Number(annualPct) || 0) / 100;
  if (p <= 0 || annual <= 0) return 0;
  if (method === 'actual365') {
    const d = Number(days) || 0;
    if (d <= 0) return 0;
    return p * annual * d / 365;
  }
  return p * annual / 12;
}

export function parseISO(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return { y, m, d };
}

export function isoOf(y, m, d) {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function weekdayUTC(iso) {
  return new Date(`${iso}T00:00:00Z`).getUTCDay();
}

export function addDays(iso, days) {
  const t = Date.parse(`${iso}T00:00:00Z`) + days * 86400000;
  return new Date(t).toISOString().slice(0, 10);
}

export function daysBetween(aIso, bIso) {
  const a = Date.parse(`${aIso}T00:00:00Z`);
  const b = Date.parse(`${bIso}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
}

/** 月份溢位時夾到該月最後一天（1/31 + 1 個月 = 2/28 或 2/29）。 */
export function addMonths(iso, months) {
  const { y, m, d } = parseISO(iso);
  const first = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const day = Math.min(d, last);
  return isoOf(first.getUTCFullYear(), first.getUTCMonth() + 1, day);
}

/** 週末或假日往後推到下一個營業日。 */
export function nextBusinessDay(iso, holidays = []) {
  const set = holidays instanceof Set ? holidays : new Set(holidays);
  let cur = iso;
  for (let i = 0; i < 21; i++) {
    const wd = weekdayUTC(cur);
    if (wd !== 0 && wd !== 6 && !set.has(cur)) return cur;
    cur = addDays(cur, 1);
  }
  return cur;
}

export function rateOn(history, iso) {
  if (!history || !history.length) return 0;
  const sorted = [...history].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  let rate = sorted[0].rate;
  for (const row of sorted) {
    if (row.date <= iso) rate = row.rate;
  }
  return rate;
}

export function effectiveRate(loan, iso) {
  if (loan.rateHistory && loan.rateHistory.length) return rateOn(loan.rateHistory, iso);
  return Number(loan.annualRate) || 0;
}

/**
 * 攤還表。repayment: equalPayment | equalPrincipal | interestOnly
 * method: div12 | actual365
 */
export function buildSchedule({
  principal,
  annualPct,
  periods,
  method = 'div12',
  repayment = 'equalPayment',
  startDate,
  firstDue
}) {
  const rows = [];
  let bal = Number(principal) || 0;
  const n = Math.round(Number(periods) || 0);
  let due = firstDue;
  let prev = startDate;
  const fixed = repayment === 'equalPayment' ? equalPayment(bal, annualPct, n) : 0;
  const slice = repayment === 'equalPrincipal' && n > 0 ? bal / n : 0;
  for (let i = 1; i <= n; i++) {
    const days = Math.max(1, daysBetween(prev, due));
    const interest = periodInterest(bal, annualPct, method, days);
    let principalPart = 0;
    let payment = 0;
    if (repayment === 'interestOnly') {
      payment = interest;
    } else if (repayment === 'equalPrincipal') {
      principalPart = i === n ? bal : Math.min(bal, slice);
      payment = principalPart + interest;
    } else if (i === n) {
      principalPart = bal;
      payment = principalPart + interest;
    } else {
      payment = fixed;
      principalPart = payment - interest;
      if (principalPart < 0) principalPart = 0;
      if (principalPart > bal) principalPart = bal;
    }
    bal -= principalPart;
    if (Math.abs(bal) < 1e-8) bal = 0;
    rows.push({
      period: i,
      dueDate: due,
      days,
      interest,
      principal: principalPart,
      payment,
      balance: bal
    });
    prev = due;
    due = addMonths(due, 1);
  }
  return rows;
}

/** 下一期預填：總額、利息、本金都可再改。 */
export function previewInstallment(loan, holidays = []) {
  const due = loan.nextDue;
  const prev = loan.prevDue || addMonths(due, -1);
  const days = Math.max(1, daysBetween(prev, due));
  const rate = effectiveRate(loan, due);
  const method = loan.method || 'div12';
  const interest = periodInterest(loan.principal, rate, method, days);
  const inGrace = !!(loan.graceEnd && due <= loan.graceEnd);
  const repayment = inGrace ? 'interestOnly' : (loan.repayment || 'equalPayment');
  let principalPart = 0;
  let payment = interest;
  if (repayment === 'equalPrincipal') {
    const n = Number(loan.totalPeriods) || 1;
    const slice = (Number(loan.originalPrincipal) || Number(loan.principal) || 0) / n;
    principalPart = Math.min(Number(loan.principal) || 0, slice);
    payment = principalPart + interest;
  } else if (repayment === 'equalPayment') {
    const remaining = Math.max(1, (Number(loan.totalPeriods) || 1) - (Number(loan.paidPeriods) || 0));
    const fixed = equalPayment(loan.principal, rate, remaining);
    if (method === 'div12') {
      payment = fixed;
      principalPart = payment - interest;
    } else {
      const interestMonthly = periodInterest(loan.principal, rate, 'div12', days);
      principalPart = Math.max(0, fixed - interestMonthly);
      payment = principalPart + interest;
    }
    if (principalPart < 0) principalPart = 0;
    if (principalPart > loan.principal) {
      principalPart = loan.principal;
      payment = principalPart + interest;
    }
  }
  const payDate = nextBusinessDay(due, holidays);
  return {
    dueDate: due,
    payDate,
    rolled: payDate !== due,
    days,
    rate,
    interest,
    principal: Math.max(0, principalPart),
    payment,
    inGrace,
    repayment
  };
}

/** 寬限期內只繳息；結束後改為所選還款方式的月付。 */
export function graceComparison(loan) {
  if (!loan.graceEnd) return null;
  const rate = effectiveRate(loan, loan.graceEnd);
  const method = loan.method || 'div12';
  const interest = periodInterest(loan.principal, rate, method, 30);
  let after = interest;
  if (loan.repayment === 'equalPrincipal') {
    const n = Number(loan.totalPeriods) || 1;
    const slice = Math.min(loan.principal, (loan.originalPrincipal || loan.principal) / n);
    after = slice + interest;
  } else if (loan.repayment === 'equalPayment') {
    const remaining = Math.max(1, (Number(loan.totalPeriods) || 1) - (Number(loan.paidPeriods) || 0));
    if (method === 'div12') after = equalPayment(loan.principal, rate, remaining);
    else {
      const monthly = periodInterest(loan.principal, rate, 'div12', 30);
      const fixed = equalPayment(loan.principal, rate, remaining);
      const prin = Math.max(0, fixed - monthly);
      after = Math.min(loan.principal, prin) + interest;
    }
  }
  return { before: interest, after, graceEnd: loan.graceEnd };
}

/**
 * 36 個月貸款現金流出。利息用 30 天近似。
 * 到期當月把剩餘本金一次計入（只繳息、循環額度會出現還本高峰）。
 */
export function projectMonths(loans, startMonth, count) {
  const states = loans.map((l) => ({
    ...l,
    bal: Number(l.principal) || 0,
    paid: Number(l.paidPeriods) || 0
  }));
  const rows = [];
  for (let i = 0; i < count; i++) {
    const monthDate = addMonths(`${startMonth}-01`, i);
    const month = monthDate.slice(0, 7);
    let totalTwd = 0;
    const items = [];
    for (const s of states) {
      const endedBefore = s.endDate && monthDate > s.endDate;
      if (endedBefore || s.bal <= 1e-8) {
        items.push({ id: s.id, payment: 0, interest: 0, principal: 0, twd: 0 });
        continue;
      }
      const inGrace = !!(s.graceEnd && monthDate <= s.graceEnd);
      const method = s.method || 'div12';
      const interest = periodInterest(s.bal, s.annualRate, method, 30);
      const isEndMonth = !!(s.endDate && s.endDate.slice(0, 7) === month);
      let principalPart = 0;
      let payment = interest;
      if (isEndMonth) {
        principalPart = s.bal;
        payment = principalPart + interest;
      } else if (!inGrace && s.repayment === 'equalPrincipal') {
        const n = Number(s.totalPeriods) || 1;
        principalPart = Math.min(s.bal, (Number(s.originalPrincipal) || s.bal) / n);
        payment = principalPart + interest;
      } else if (!inGrace && s.repayment === 'equalPayment') {
        const rem = Math.max(1, (Number(s.totalPeriods) || 1) - s.paid);
        const fixed = equalPayment(s.bal, s.annualRate, rem);
        if (method === 'div12') {
          payment = fixed;
          principalPart = Math.min(s.bal, Math.max(0, payment - interest));
        } else {
          const interestM = periodInterest(s.bal, s.annualRate, 'div12', 30);
          principalPart = Math.min(s.bal, Math.max(0, fixed - interestM));
          payment = principalPart + interest;
        }
      }
      s.bal = Math.max(0, s.bal - principalPart);
      s.paid += 1;
      const twd = payment * (Number(s.toTwd) || 1);
      totalTwd += twd;
      items.push({ id: s.id, payment, interest, principal: principalPart, twd });
    }
    rows.push({ month, date: monthDate, totalTwd, items });
  }
  return rows;
}

export function projectCashflow({ loanRows, incomes }) {
  return loanRows.map((row) => {
    let income = 0;
    const parts = {};
    for (const inc of incomes) {
      const v = inc.enabled ? Number(inc.monthly) || 0 : 0;
      parts[inc.key] = v;
      income += v;
    }
    const coupon = parts.coupon || 0;
    return {
      ...row,
      parts,
      income,
      coupon,
      netWith: income - row.totalTwd,
      netWithout: income - coupon - row.totalTwd
    };
  });
}

export function maintenance(collateral, principal) {
  const c = Number(collateral) || 0;
  const p = Number(principal) || 0;
  if (p <= 0) {
    return {
      ratioPct: Infinity,
      level: 'ok',
      maxBorrow: Infinity,
      additionalBorrow: Infinity,
      topUpCollateral: 0,
      repayPrincipal: 0
    };
  }
  const ratioPct = (c / p) * 100;
  const maxBorrow = c / (MAINT_WARN / 100);
  const additionalBorrow = Math.max(0, maxBorrow - p);
  const topUpCollateral = Math.max(0, p * (MAINT_WARN / 100) - c);
  const repayPrincipal = Math.max(0, p - maxBorrow);
  let level = 'ok';
  if (ratioPct <= MAINT_ALERT) level = 'alert';
  else if (ratioPct < MAINT_WARN) level = 'warn';
  return { ratioPct, level, maxBorrow, additionalBorrow, topUpCollateral, repayPrincipal };
}

export function bondMetrics(bond, asOf, currentFx) {
  const face = Number(bond.face) || 0;
  const purchasePrice = Number(bond.purchasePrice) || 0;
  const currentPrice = Number(bond.currentPrice) || 0;
  const cost = roundMoney((face * purchasePrice) / 100, 2);
  const mv = roundMoney((face * currentPrice) / 100, 2);
  const couponPct = Number(bond.couponRate) || 0;
  const annualCoupon = roundMoney((face * couponPct) / 100, 2);
  const couponOnFace = couponPct / 100;
  const couponOnCost = cost > 0 ? annualCoupon / cost : 0;
  const lifeDays = Math.max(1, daysBetween(bond.purchaseDate, bond.maturity));
  const lifeYears = lifeDays / 365;
  const remainYears = Math.max(0, daysBetween(asOf, bond.maturity) / 365);
  const premium = cost - face;
  const premiumPct = face > 0 ? (premium / face) * 100 : 0;
  const annualAmort = premium / lifeYears;
  const netAnnual = annualCoupon - annualAmort;
  const yieldAfterAmort = cost > 0 ? netAnnual / cost : 0;
  const fx = Number(currentFx) || 0;
  const purchaseFx = Number(bond.purchaseFx) || 0;
  const annualCouponTwd = roundMoney(annualCoupon * fx, 2);
  const fxPnlTwd = roundMoney(mv * (fx - purchaseFx), 2);
  const pricePnlTwd = roundMoney((mv - cost) * purchaseFx, 2);
  const totalPnlTwd = roundMoney(mv * fx - cost * purchaseFx, 2);
  return {
    face,
    cost,
    mv,
    annualCoupon,
    couponOnFace,
    couponOnCost,
    lifeYears,
    remainYears,
    premium,
    premiumPct,
    annualAmort,
    netAnnual,
    yieldAfterAmort,
    annualCouponTwd,
    fxPnlTwd,
    pricePnlTwd,
    totalPnlTwd
  };
}

export function spreadMetrics(bond, loanRatePct, asOf, currentFx) {
  const m = bondMetrics(bond, asOf, currentFx);
  const loanRate = (Number(loanRatePct) || 0) / 100;
  return {
    ...m,
    loanRate,
    spreadOnCost: m.couponOnCost - loanRate,
    spreadAfterAmort: m.yieldAfterAmort - loanRate
  };
}

export function portfolioSpread(bonds, loanRatePct, asOf, currentFx) {
  let cost = 0;
  let annualCoupon = 0;
  let annualAmort = 0;
  let face = 0;
  for (const bond of bonds) {
    const m = bondMetrics(bond, asOf, currentFx);
    cost += m.cost;
    face += m.face;
    annualCoupon += m.annualCoupon;
    annualAmort += m.annualAmort;
  }
  const couponOnFace = face > 0 ? annualCoupon / face : 0;
  const couponOnCost = cost > 0 ? annualCoupon / cost : 0;
  const yieldAfterAmort = cost > 0 ? (annualCoupon - annualAmort) / cost : 0;
  const loanRate = (Number(loanRatePct) || 0) / 100;
  return {
    face,
    cost,
    annualCoupon,
    annualAmort,
    couponOnFace,
    couponOnCost,
    yieldAfterAmort,
    loanRate,
    spreadOnCost: couponOnCost - loanRate,
    spreadAfterAmort: yieldAfterAmort - loanRate
  };
}

/** 貸款本金到期早於債券到期則為 true。gapDays 為債券到期減貸款到期。 */
export function maturityGap(loanEnd, bondMaturity) {
  const gapDays = daysBetween(loanEnd, bondMaturity);
  return { loanEndsFirst: gapDays > 0, gapDays };
}
