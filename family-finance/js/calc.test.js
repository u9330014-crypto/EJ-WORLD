import assert from 'node:assert/strict';
import * as calc from './calc.js';
import { createDemoData } from './demo.js';
import { pledgeStatus } from './model.js';

let passed = 0;

function test(name, fn) {
  fn();
  passed += 1;
  console.log(`ok ${name}`);
}

test('本息平均：10萬、年利率 12%、12 期，現值等於本金', () => {
  const pmt = calc.equalPayment(100000, 12, 12);
  assert.ok(Math.abs(pmt - 8884.878867) < 0.001);
  const r = 0.12 / 12;
  let pv = 0;
  for (let i = 1; i <= 12; i++) pv += pmt / (1 + r) ** i;
  assert.ok(Math.abs(pv - 100000) < 0.01);
});

test('本息平均：20萬、6%、360 期的現值等於本金', () => {
  const pmt = calc.equalPayment(200000, 6, 360);
  const r = 0.06 / 12;
  let pv = 0;
  for (let i = 1; i <= 360; i++) pv += pmt / (1 + r) ** i;
  assert.ok(Math.abs(pv - 200000) < 0.05);
  assert.ok(Math.abs(pmt - 1199.1) < 0.1);
});

test('零利率時本息平均等於本金均攤', () => {
  assert.equal(calc.equalPayment(1200, 0, 12), 100);
});

test('本息平均攤還表結清本金，首期利息為本金乘月利率', () => {
  const rows = calc.buildSchedule({
    principal: 100000,
    annualPct: 12,
    periods: 12,
    method: 'div12',
    repayment: 'equalPayment',
    startDate: '2026-01-01',
    firstDue: '2026-02-01'
  });
  assert.equal(rows.length, 12);
  assert.ok(Math.abs(rows[0].interest - 1000) < 1e-9);
  assert.ok(Math.abs(rows[0].payment - calc.equalPayment(100000, 12, 12)) < 1e-6);
  assert.ok(Math.abs(rows[0].principal - (rows[0].payment - 1000)) < 1e-6);
  const sumPrin = rows.reduce((s, row) => s + row.principal, 0);
  assert.ok(Math.abs(sumPrin - 100000) < 1e-6);
  assert.equal(rows[rows.length - 1].balance, 0);
  for (let i = 0; i < rows.length - 1; i++) {
    assert.ok(Math.abs(rows[i].payment - rows[0].payment) < 1e-6);
  }
});

test('本金平均：每期本金固定，利息遞減', () => {
  const rows = calc.buildSchedule({
    principal: 1200,
    annualPct: 12,
    periods: 12,
    method: 'div12',
    repayment: 'equalPrincipal',
    startDate: '2026-01-01',
    firstDue: '2026-02-01'
  });
  assert.ok(Math.abs(rows[0].principal - 100) < 1e-9);
  assert.ok(Math.abs(rows[0].interest - 12) < 1e-9);
  assert.ok(Math.abs(rows[0].payment - 112) < 1e-9);
  assert.ok(Math.abs(rows[1].interest - 11) < 1e-9);
  assert.equal(rows[11].balance, 0);
});

test('Actual/365：365000 × 10% × 14 天 = 1400', () => {
  const interest = calc.periodInterest(365000, 10, 'actual365', 14);
  assert.equal(interest, 1400);
  const monthly = calc.periodInterest(365000, 10, 'div12', 14);
  assert.ok(Math.abs(monthly - 365000 * 0.1 / 12) < 1e-9);
});

test('Actual/365 攤還表首期使用實際天數', () => {
  const rows = calc.buildSchedule({
    principal: 100000,
    annualPct: 12,
    periods: 2,
    method: 'actual365',
    repayment: 'interestOnly',
    startDate: '2026-01-01',
    firstDue: '2026-02-01'
  });
  const days = calc.daysBetween('2026-01-01', '2026-02-01');
  assert.equal(days, 31);
  assert.ok(Math.abs(rows[0].interest - 100000 * 0.12 * 31 / 365) < 1e-6);
  assert.equal(rows[0].principal, 0);
  assert.equal(rows[1].balance, 100000);
});

test('週末與假日順延到下一個營業日', () => {
  assert.equal(calc.weekdayUTC('2026-12-05'), 6);
  assert.equal(calc.nextBusinessDay('2026-12-05'), '2026-12-07');
  assert.equal(calc.nextBusinessDay('2026-12-06'), '2026-12-07');
  assert.equal(calc.nextBusinessDay('2026-12-07'), '2026-12-07');
  assert.equal(calc.nextBusinessDay('2026-01-01', calc.TAIWAN_HOLIDAYS), '2026-01-02');
  assert.equal(calc.nextBusinessDay('2027-01-01', calc.TAIWAN_HOLIDAYS), '2027-01-04');
  assert.equal(calc.nextBusinessDay('2026-12-04', ['2026-12-04', '2026-12-07']), '2026-12-08');
});

test('月底加一個月會夾到該月最後一天', () => {
  assert.equal(calc.addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(calc.addMonths('2024-01-31', 1), '2024-02-29');
  assert.equal(calc.addMonths('2026-12-05', 1), '2027-01-05');
});

test('利率歷史取生效日當天以前最後一筆', () => {
  const history = [
    { date: '2024-07-23', rate: 1.6 },
    { date: '2025-07-23', rate: 1.72 },
    { date: '2026-07-23', rate: 1.85 }
  ];
  assert.equal(calc.rateOn(history, '2024-07-22'), 1.6);
  assert.equal(calc.rateOn(history, '2025-01-01'), 1.6);
  assert.equal(calc.rateOn(history, '2025-07-23'), 1.72);
  assert.equal(calc.rateOn(history, '2026-12-05'), 1.85);
});

test('下一期預填：div12 本息平均利息與本金拆分', () => {
  const preview = calc.previewInstallment({
    principal: 100000,
    originalPrincipal: 100000,
    annualRate: 12,
    method: 'div12',
    repayment: 'equalPayment',
    totalPeriods: 12,
    paidPeriods: 0,
    nextDue: '2026-02-02',
    prevDue: '2026-01-02',
    graceEnd: ''
  });
  assert.ok(Math.abs(preview.interest - 1000) < 1e-9);
  assert.ok(Math.abs(preview.payment - calc.equalPayment(100000, 12, 12)) < 1e-6);
  assert.ok(Math.abs(preview.principal - (preview.payment - preview.interest)) < 1e-6);
  assert.equal(preview.rolled, false);
});

test('寬限期只繳息，結束後月付較高', () => {
  const loan = {
    principal: 760000,
    originalPrincipal: 900000,
    annualRate: 3.45,
    method: 'div12',
    repayment: 'equalPayment',
    totalPeriods: 84,
    paidPeriods: 14,
    graceEnd: '2026-12-31'
  };
  const g = calc.graceComparison(loan);
  assert.ok(Math.abs(g.before - 760000 * 0.0345 / 12) < 1e-6);
  assert.ok(g.after > g.before);
});

test('股票質押維持率：166 安全、150 注意、130 危險', () => {
  const safe = calc.maintenance(1660, 1000);
  assert.equal(safe.ratioPct, 166);
  assert.equal(safe.level, 'ok');
  assert.equal(safe.topUpCollateral, 0);
  assert.equal(safe.repayPrincipal, 0);

  const warn = calc.maintenance(1500, 1000);
  assert.ok(Math.abs(warn.ratioPct - 150) < 1e-9);
  assert.equal(warn.level, 'warn');
  assert.ok(Math.abs(warn.topUpCollateral - 160) < 1e-9);
  assert.ok(Math.abs(warn.repayPrincipal - (1000 - 1500 / 1.66)) < 1e-6);

  const alert = calc.maintenance(1300, 1000);
  assert.equal(alert.ratioPct, 130);
  assert.equal(alert.level, 'alert');
  assert.ok(Math.abs(alert.topUpCollateral - 360) < 1e-6);
  assert.ok(Math.abs(alert.repayPrincipal - (1000 - 1300 / 1.66)) < 1e-6);

  const room = calc.maintenance(2000, 1000);
  assert.equal(room.level, 'ok');
  assert.ok(Math.abs(room.additionalBorrow - (2000 / 1.66 - 1000)) < 1e-6);
  assert.equal(room.topUpCollateral, 0);
});

test('債券票息、溢價攤銷、匯兌與實質利差', () => {
  const bond = {
    face: 100000,
    purchasePrice: 110,
    currentPrice: 100,
    purchaseDate: '2024-01-01',
    maturity: '2034-01-01',
    purchaseFx: 30,
    couponRate: 5
  };
  const asOf = '2026-01-01';
  const m = calc.bondMetrics(bond, asOf, 32);
  assert.equal(m.cost, 110000);
  assert.equal(m.mv, 100000);
  assert.equal(m.annualCoupon, 5000);
  assert.equal(m.premium, 10000);
  assert.equal(m.premiumPct, 10);
  assert.ok(Math.abs(m.couponOnCost - 5000 / 110000) < 1e-12);
  assert.ok(Math.abs(m.annualAmort * m.lifeYears - 10000) < 1e-6);
  assert.ok(m.yieldAfterAmort < m.couponOnCost);
  assert.equal(m.fxPnlTwd, 100000 * (32 - 30));
  assert.equal(m.totalPnlTwd, 100000 * 32 - 110000 * 30);

  const cheap = calc.bondMetrics({ ...bond, purchasePrice: 90 }, asOf, 32);
  assert.equal(cheap.premium, -10000);
  assert.ok(cheap.annualAmort < 0);
  assert.ok(cheap.yieldAfterAmort > cheap.couponOnCost);

  const spread = calc.spreadMetrics(bond, 4, asOf, 32);
  assert.ok(Math.abs(spread.spreadOnCost - (spread.couponOnCost - 0.04)) < 1e-12);
  assert.ok(Math.abs(spread.spreadAfterAmort - (spread.yieldAfterAmort - 0.04)) < 1e-12);
  assert.ok(spread.spreadAfterAmort < spread.spreadOnCost);

  const gap = calc.maturityGap('2028-01-01', '2030-01-01');
  assert.equal(gap.loanEndsFirst, true);
  assert.ok(gap.gapDays > 0);
  assert.equal(calc.maturityGap('2031-01-01', '2030-01-01').loanEndsFirst, false);
});

test('現金流：含息與不含息相差票息，只繳息貸款每月相同', () => {
  const loanRows = calc.projectMonths([
    {
      id: 'l',
      principal: 120000,
      originalPrincipal: 120000,
      annualRate: 12,
      method: 'div12',
      repayment: 'interestOnly',
      totalPeriods: 12,
      paidPeriods: 0,
      toTwd: 1
    }
  ], '2026-12', 36);
  assert.equal(loanRows.length, 36);
  assert.ok(Math.abs(loanRows[0].totalTwd - 1200) < 1e-6);
  assert.ok(Math.abs(loanRows[10].totalTwd - 1200) < 1e-6);
  const rows = calc.projectCashflow({
    loanRows,
    incomes: [
      { key: 'salary', monthly: 10000, enabled: true },
      { key: 'coupon', monthly: 500, enabled: true }
    ]
  });
  assert.ok(Math.abs(rows[0].netWith - 9300) < 1e-6);
  assert.ok(Math.abs(rows[0].netWithout - 8800) < 1e-6);
  const off = calc.projectCashflow({
    loanRows,
    incomes: [
      { key: 'salary', monthly: 10000, enabled: false },
      { key: 'coupon', monthly: 500, enabled: true }
    ]
  });
  assert.ok(Math.abs(off[0].netWith - (-700)) < 1e-6);
});

test('到期當月計入剩餘本金', () => {
  const rows = calc.projectMonths([
    {
      id: 'l',
      principal: 1000,
      originalPrincipal: 1000,
      annualRate: 0,
      method: 'div12',
      repayment: 'interestOnly',
      endDate: '2027-02-15',
      toTwd: 1
    }
  ], '2027-01', 3);
  assert.equal(rows[0].totalTwd, 0);
  assert.equal(rows[1].items[0].principal, 1000);
  assert.equal(rows[2].totalTwd, 0);
});

test('示範資料：週末順延、維持率、債券利差與到期落差', () => {
  const data = createDemoData();
  assert.equal(data.demo, true);
  const pledge = data.loans.find((l) => l.id === 'loan-pledge-a');
  assert.equal(pledge.nextDue, '2026-12-05');
  const preview = calc.previewInstallment(pledge, calc.TAIWAN_HOLIDAYS);
  assert.equal(preview.payDate, '2026-12-07');
  assert.equal(preview.rolled, true);
  const expectInterest = 980000 * 0.0185 * 30 / 365;
  assert.ok(Math.abs(preview.interest - expectInterest) < 1e-6);
  assert.equal(preview.principal, 0);

  const rows = pledgeStatus(data);
  const safe = rows.find((r) => r.broker === '示範證券');
  const warn = rows.find((r) => r.broker === '示範券商乙');
  assert.equal(safe.level, 'ok');
  assert.ok(safe.additionalBorrow > 0);
  assert.equal(warn.level, 'warn');
  assert.ok(Math.abs(warn.topUpCollateral - 114000) < 1);

  const bond = data.bonds.find((b) => b.id === 'bond-north');
  const loan = data.loans.find((l) => l.id === 'loan-bond');
  const metrics = calc.bondMetrics(bond, '2026-12-04', data.settings.usdTwd);
  assert.equal(metrics.cost, 103500);
  assert.equal(metrics.annualCoupon, 5500);
  assert.equal(metrics.fxPnlTwd, 126750);
  const spread = calc.spreadMetrics(bond, loan.annualRate, '2026-12-04', data.settings.usdTwd);
  assert.ok(spread.spreadAfterAmort < spread.spreadOnCost);
  assert.equal(calc.maturityGap(loan.endDate, bond.maturity).loanEndsFirst, true);

  const credit = data.loans.find((l) => l.id === 'loan-credit');
  const grace = calc.graceComparison(credit);
  assert.ok(grace.after > grace.before);
});

console.log(`\n${passed} passed`);
