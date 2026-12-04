/**
 * 全部是虛構示範數字，不是任何人的真實財務。
 * 帳戶餘額 = 11/1 期初 + 帳本裡這些示範交易。
 */
import { addDays, daysBetween } from './calc.js';

const USD = 32.45;
const CNY = 4.42;

function twdOf(amount, ccy) {
  if (ccy === 'USD') return amount * USD;
  if (ccy === 'CNY') return amount * CNY;
  return amount;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function priceHistory(targetMv, targetCost) {
  const rand = mulberry32(20261204);
  const start = '2025-11-04';
  const end = '2026-12-04';
  const days = daysBetween(start, end);
  const points = [];
  let mv = targetMv * 0.86;
  let cost = targetCost * 0.92;
  for (let i = 0; i <= days; i++) {
    const date = addDays(start, i);
    const pull = (targetMv - mv) / Math.max(8, days - i);
    mv += pull + (rand() - 0.48) * targetMv * 0.0035;
    cost += (targetCost - cost) / Math.max(12, days - i);
    points.push({ date, mv: Math.round(mv), cost: Math.round(cost) });
  }
  points[points.length - 1] = { date: end, mv: Math.round(targetMv), cost: Math.round(targetCost) };
  return points;
}

function cat(id, name, kind, parentId, icon) {
  return { id, name, kind, parentId: parentId || '', icon };
}

export function createCategories() {
  return [
    cat('p-food', '飲食', 'expense', '', '餐'),
    cat('c-breakfast', '早餐', 'expense', 'p-food', '早'),
    cat('c-lunch', '午餐', 'expense', 'p-food', '午'),
    cat('c-dinner', '晚餐', 'expense', 'p-food', '晚'),
    cat('c-drink', '飲料', 'expense', 'p-food', '飲'),
    cat('c-grocery', '食材', 'expense', 'p-food', '菜'),
    cat('c-food-other', '其他', 'expense', 'p-food', '其'),
    cat('p-trans', '交通', 'expense', '', '車'),
    cat('c-fuel', '加油', 'expense', 'p-trans', '油'),
    cat('c-transit', '大眾運輸', 'expense', 'p-trans', '捷'),
    cat('c-parking', '停車', 'expense', 'p-trans', '停'),
    cat('c-trans-other', '其他', 'expense', 'p-trans', '其'),
    cat('p-home', '居住', 'expense', '', '家'),
    cat('c-rentpay', '房租', 'expense', 'p-home', '租'),
    cat('c-util', '水電', 'expense', 'p-home', '電'),
    cat('c-mgmt', '管理費', 'expense', 'p-home', '管'),
    cat('c-home-other', '其他', 'expense', 'p-home', '其'),
    cat('p-shop', '購物', 'expense', '', '買'),
    cat('c-daily', '日用品', 'expense', 'p-shop', '日'),
    cat('c-clothes', '衣物', 'expense', 'p-shop', '衣'),
    cat('c-shop-other', '其他', 'expense', 'p-shop', '其'),
    cat('p-fun', '娛樂', 'expense', '', '樂'),
    cat('c-movie', '電影', 'expense', 'p-fun', '影'),
    cat('c-travel', '旅遊', 'expense', 'p-fun', '遊'),
    cat('c-fun-other', '其他', 'expense', 'p-fun', '其'),
    cat('p-health', '醫療', 'expense', '', '醫'),
    cat('c-clinic', '門診', 'expense', 'p-health', '診'),
    cat('c-med', '藥品', 'expense', 'p-health', '藥'),
    cat('c-health-other', '其他', 'expense', 'p-health', '其'),
    cat('p-fin', '金融', 'expense', '', '貸'),
    cat('c-interest', '利息', 'expense', 'p-fin', '息'),
    cat('c-loanpay', '貸款本息', 'expense', 'p-fin', '款'),
    cat('c-fee', '手續費', 'expense', 'p-fin', '費'),
    cat('i-salary', '薪資', 'income', '', '薪'),
    cat('i-dividend', '股息', 'income', '', '息'),
    cat('i-rent', '租金', 'income', '', '租'),
    cat('i-interest', '利息收入', 'income', '', '利'),
    cat('i-other', '其他', 'income', '', '其')
  ];
}

function txn(row) {
  return {
    note: '',
    currency: 'TWD',
    countsPeriod: false,
    advanceDue: false,
    principalPart: 0,
    interestPart: 0,
    toAmount: 0,
    rate: 0,
    ...row
  };
}

export function createEmptyData() {
  return {
    version: 1,
    demo: false,
    settings: {
      pinHash: '',
      hideAmounts: false,
      usdTwd: 32.45,
      cnyTwd: 4.42
    },
    accounts: [
      { id: 'acc-cash', name: '現金', type: 'cash', currency: 'TWD', opening: 0, balance: 0 }
    ],
    categories: createCategories(),
    txns: [],
    loans: [],
    holdings: [],
    bonds: [],
    incomes: [],
    priceHistory: [],
    quoteUpdatedAt: ''
  };
}

export function createDemoData() {
  const accounts = [
    { id: 'acc-bank', name: '示範銀行活存', type: 'bank', currency: 'TWD', opening: 640000, balance: 0 },
    { id: 'acc-usd', name: '示範銀行美金', type: 'bank', currency: 'USD', opening: 15200, balance: 0 },
    { id: 'acc-cash', name: '示範現金', type: 'cash', currency: 'TWD', opening: 8000, balance: 0 },
    { id: 'acc-pay', name: '示範行動支付', type: 'ewallet', currency: 'TWD', opening: 6000, balance: 0 },
    { id: 'acc-cny', name: '示範人民幣戶', type: 'bank', currency: 'CNY', opening: 3500, balance: 0 },
    { id: 'acc-card', name: '示範信用卡', type: 'credit', currency: 'TWD', opening: -15000, balance: 0 },
    { id: 'acc-broker', name: '示範證券交割戶', type: 'invest', currency: 'TWD', opening: 30000, balance: 0 }
  ];

  const txns = [
    txn({ id: 't01', type: 'income', date: '2026-11-02', amount: 185000, accountId: 'acc-bank', categoryId: 'i-salary', note: '示範薪資' }),
    txn({ id: 't02', type: 'income', date: '2026-11-03', amount: 28000, accountId: 'acc-bank', categoryId: 'i-rent', note: '示範租金' }),
    txn({ id: 't03', type: 'income', date: '2026-11-03', amount: 6500, accountId: 'acc-bank', categoryId: 'i-dividend', note: '示範股息' }),
    txn({ id: 't04', type: 'expense', date: '2026-11-04', amount: 85, accountId: 'acc-pay', categoryId: 'c-breakfast', note: '示範早餐' }),
    txn({ id: 't05', type: 'expense', date: '2026-11-04', amount: 65, accountId: 'acc-pay', categoryId: 'c-drink', note: '示範飲料' }),
    txn({ id: 't06', type: 'expense', date: '2026-11-05', amount: 180, accountId: 'acc-pay', categoryId: 'c-lunch', note: '示範午餐' }),
    txn({ id: 't07', type: 'expense', date: '2026-11-05', amount: 40, accountId: 'acc-pay', categoryId: 'c-transit', note: '示範捷運' }),
    txn({ id: 't08', type: 'expense', date: '2026-11-06', amount: 420, accountId: 'acc-card', categoryId: 'c-dinner', note: '示範晚餐' }),
    txn({ id: 't09', type: 'expense', date: '2026-11-07', amount: 860, accountId: 'acc-card', categoryId: 'c-grocery', note: '示範食材' }),
    txn({ id: 't10', type: 'expense', date: '2026-11-08', amount: 1200, accountId: 'acc-bank', categoryId: 'c-fuel', note: '示範加油' }),
    txn({ id: 't11', type: 'expense', date: '2026-11-09', amount: 150, accountId: 'acc-pay', categoryId: 'c-lunch', note: '示範午餐' }),
    txn({ id: 't12', type: 'expense', date: '2026-11-10', amount: 360, accountId: 'acc-bank', categoryId: 'c-med', note: '示範藥局' }),
    txn({ id: 't13', type: 'expense', date: '2026-11-11', amount: 280, accountId: 'acc-card', categoryId: 'c-movie', note: '示範電影' }),
    txn({ id: 't14', type: 'expense', date: '2026-11-12', amount: 2140, accountId: 'acc-bank', categoryId: 'c-util', note: '示範水電' }),
    txn({ id: 't15', type: 'expense', date: '2026-11-13', amount: 165, accountId: 'acc-pay', categoryId: 'c-lunch', note: '示範午餐' }),
    txn({ id: 't16', type: 'expense', date: '2026-11-14', amount: 980, accountId: 'acc-card', categoryId: 'c-clothes', note: '示範衣物' }),
    txn({ id: 't17', type: 'transfer', date: '2026-11-15', amount: 12000, accountId: 'acc-bank', toAccountId: 'acc-card', note: '示範繳信用卡' }),
    txn({ id: 't18', type: 'expense', date: '2026-11-16', amount: 90, accountId: 'acc-cash', categoryId: 'c-breakfast', note: '示範早餐' }),
    txn({ id: 't19', type: 'adjust', date: '2026-11-18', amount: 200, accountId: 'acc-cash', note: '示範零用金補入' }),
    txn({ id: 't20', type: 'expense', date: '2026-11-18', amount: 60, accountId: 'acc-pay', categoryId: 'c-parking', note: '示範停車' }),
    txn({ id: 't21', type: 'expense', date: '2026-11-20', amount: 540, accountId: 'acc-card', categoryId: 'c-dinner', note: '示範晚餐' }),
    txn({ id: 't22', type: 'expense', date: '2026-11-21', amount: 720, accountId: 'acc-card', categoryId: 'c-grocery', note: '示範食材' }),
    txn({ id: 't23', type: 'fx', date: '2026-11-22', amount: 100, toAmount: 3245, rate: 32.45, currency: 'USD', accountId: 'acc-usd', toAccountId: 'acc-bank', note: '示範美元換台幣' }),
    txn({ id: 't24', type: 'expense', date: '2026-11-23', amount: 48, currency: 'CNY', accountId: 'acc-cny', categoryId: 'c-lunch', note: '示範午餐' }),
    txn({ id: 't25', type: 'expense', date: '2026-11-25', amount: 6.5, currency: 'USD', accountId: 'acc-usd', categoryId: 'c-drink', note: '示範咖啡' }),
    txn({ id: 't26', type: 'expense', date: '2026-11-27', amount: 3500, accountId: 'acc-bank', categoryId: 'c-mgmt', note: '示範管理費' }),
    txn({ id: 't27', type: 'expense', date: '2026-11-30', amount: 220, accountId: 'acc-pay', categoryId: 'c-food-other', note: '示範點心' }),
    txn({ id: 't28', type: 'income', date: '2026-12-01', amount: 185000, accountId: 'acc-bank', categoryId: 'i-salary', note: '示範薪資' }),
    txn({ id: 't29', type: 'income', date: '2026-12-01', amount: 28000, accountId: 'acc-bank', categoryId: 'i-rent', note: '示範租金' }),
    txn({ id: 't30', type: 'expense', date: '2026-12-02', amount: 95, accountId: 'acc-pay', categoryId: 'c-breakfast', note: '示範早餐' }),
    txn({ id: 't31', type: 'expense', date: '2026-12-02', amount: 640, accountId: 'acc-card', categoryId: 'c-grocery', note: '示範食材' }),
    txn({ id: 't32', type: 'expense', date: '2026-12-03', amount: 175, accountId: 'acc-pay', categoryId: 'c-lunch', note: '示範午餐' }),
    txn({ id: 't33', type: 'expense', date: '2026-12-03', amount: 50, accountId: 'acc-pay', categoryId: 'c-transit', note: '示範捷運' }),
    txn({ id: 't34', type: 'expense', date: '2026-12-04', amount: 380, accountId: 'acc-card', categoryId: 'c-dinner', note: '示範晚餐' }),
    txn({ id: 't35', type: 'expense', date: '2026-12-04', amount: 70, accountId: 'acc-pay', categoryId: 'c-drink', note: '示範飲料' }),
    txn({ id: 't36', type: 'expense', date: '2026-12-04', amount: 900, accountId: 'acc-bank', categoryId: 'c-fuel', note: '示範加油' })
  ];

  for (const account of accounts) {
    account.balance = account.opening;
  }
  for (const row of txns) {
    applySeed(accounts, row);
  }

  const holdings = [
    { id: 'h-2330', symbol: '2330', name: '台積電', market: 'TW', shares: 1800, cost: 620, price: 705, currency: 'TWD', pledgeBroker: '示範證券' },
    { id: 'h-0050', symbol: '0050', name: '台灣50', market: 'TW', shares: 4000, cost: 140, price: 168, currency: 'TWD', pledgeBroker: '示範證券' },
    { id: 'h-2317', symbol: '2317', name: '鴻海', market: 'TW', shares: 6000, cost: 105, price: 128, currency: 'TWD', pledgeBroker: '示範券商乙' },
    { id: 'h-2454', symbol: '2454', name: '聯發科', market: 'TW', shares: 250, cost: 980, price: 1120, currency: 'TWD', pledgeBroker: '示範券商乙' },
    { id: 'h-aapl', symbol: 'AAPL', name: '蘋果', market: 'US', shares: 20, cost: 175, price: 198, currency: 'USD', pledgeBroker: '' },
    { id: 'h-voo', symbol: 'VOO', name: '標普500', market: 'US', shares: 6, cost: 430, price: 512, currency: 'USD', pledgeBroker: '' }
  ];

  let mv = 0;
  let cost = 0;
  for (const h of holdings) {
    mv += twdOf(h.shares * h.price, h.currency);
    cost += twdOf(h.shares * h.cost, h.currency);
  }

  const loans = [
    {
      id: 'loan-mortgage',
      name: '示範房貸',
      collateral: 'mortgage',
      lender: '安心銀行',
      broker: '',
      currency: 'TWD',
      originalPrincipal: 9600000,
      principal: 8650000,
      annualRate: 2.06,
      contractRate: 1.82,
      method: 'div12',
      repayment: 'equalPayment',
      startDate: '2022-08-15',
      endDate: '2052-08-15',
      graceEnd: '2023-08-15',
      nextDue: '2026-12-15',
      prevDue: '2026-11-15',
      totalPeriods: 360,
      paidPeriods: 52,
      debitAccountId: 'acc-bank',
      creditLimit: 0,
      rateHistory: [
        { date: '2022-08-15', rate: 1.82 },
        { date: '2024-08-15', rate: 2.1 },
        { date: '2026-03-15', rate: 2.06 }
      ]
    },
    {
      id: 'loan-credit',
      name: '示範信貸',
      collateral: 'credit',
      lender: '標準銀行',
      broker: '',
      currency: 'TWD',
      originalPrincipal: 900000,
      principal: 760000,
      annualRate: 3.45,
      contractRate: 3.45,
      method: 'div12',
      repayment: 'equalPayment',
      startDate: '2025-10-12',
      endDate: '2032-10-12',
      graceEnd: '2026-12-31',
      nextDue: '2026-12-11',
      prevDue: '2026-11-11',
      totalPeriods: 84,
      paidPeriods: 14,
      debitAccountId: 'acc-bank',
      creditLimit: 0,
      rateHistory: [
        { date: '2025-10-12', rate: 3.6 },
        { date: '2026-04-12', rate: 3.45 }
      ]
    },
    {
      id: 'loan-pledge-a',
      name: '示範股票質押',
      collateral: 'stockPledge',
      lender: '示範證券',
      broker: '示範證券',
      currency: 'TWD',
      originalPrincipal: 980000,
      principal: 980000,
      annualRate: 1.85,
      contractRate: 1.6,
      method: 'actual365',
      repayment: 'interestOnly',
      startDate: '2024-07-23',
      endDate: '2027-07-23',
      graceEnd: '',
      nextDue: '2026-12-05',
      prevDue: '2026-11-05',
      totalPeriods: 36,
      paidPeriods: 28,
      debitAccountId: 'acc-bank',
      creditLimit: 0,
      rateHistory: [
        { date: '2024-07-23', rate: 1.6 },
        { date: '2025-07-23', rate: 1.72 },
        { date: '2026-07-23', rate: 1.85 }
      ]
    },
    {
      id: 'loan-pledge-b',
      name: '示範股票質押乙',
      collateral: 'stockPledge',
      lender: '示範券商乙',
      broker: '示範券商乙',
      currency: 'TWD',
      originalPrincipal: 700000,
      principal: 700000,
      annualRate: 2.15,
      contractRate: 2.15,
      method: 'actual365',
      repayment: 'interestOnly',
      startDate: '2025-03-15',
      endDate: '2027-03-15',
      graceEnd: '',
      nextDue: '2026-12-08',
      prevDue: '2026-11-08',
      totalPeriods: 24,
      paidPeriods: 21,
      debitAccountId: 'acc-bank',
      creditLimit: 0,
      rateHistory: [{ date: '2025-03-15', rate: 2.15 }]
    },
    {
      id: 'loan-bond',
      name: '示範債券質押',
      collateral: 'bondPledge',
      lender: '示範銀行',
      broker: '',
      currency: 'USD',
      originalPrincipal: 90000,
      principal: 90000,
      annualRate: 4.6,
      contractRate: 4.6,
      method: 'actual365',
      repayment: 'interestOnly',
      startDate: '2025-05-20',
      endDate: '2028-05-20',
      graceEnd: '',
      nextDue: '2026-12-21',
      prevDue: '2026-11-21',
      totalPeriods: 36,
      paidPeriods: 19,
      debitAccountId: 'acc-usd',
      creditLimit: 0,
      rateHistory: [{ date: '2025-05-20', rate: 4.6 }]
    },
    {
      id: 'loan-revolve',
      name: '示範循環額度',
      collateral: 'revolving',
      lender: '示範銀行',
      broker: '',
      currency: 'TWD',
      originalPrincipal: 185000,
      principal: 185000,
      annualRate: 2.65,
      contractRate: 2.65,
      method: 'div12',
      repayment: 'interestOnly',
      startDate: '2026-01-16',
      endDate: '',
      graceEnd: '',
      nextDue: '2026-12-16',
      prevDue: '2026-11-16',
      totalPeriods: 12,
      paidPeriods: 11,
      debitAccountId: 'acc-bank',
      creditLimit: 600000,
      rateHistory: [{ date: '2026-01-16', rate: 2.65 }]
    },
    {
      id: 'loan-car',
      name: '示範車貸',
      collateral: 'car',
      lender: '示範車行',
      broker: '',
      currency: 'TWD',
      originalPrincipal: 720000,
      principal: 450000,
      annualRate: 2.88,
      contractRate: 2.88,
      method: 'div12',
      repayment: 'equalPrincipal',
      startDate: '2025-06-18',
      endDate: '2029-06-18',
      graceEnd: '',
      nextDue: '2026-12-18',
      prevDue: '2026-11-18',
      totalPeriods: 48,
      paidPeriods: 18,
      debitAccountId: 'acc-bank',
      creditLimit: 0,
      rateHistory: [{ date: '2025-06-18', rate: 2.88 }]
    }
  ];

  const bonds = [
    {
      id: 'bond-north',
      name: '示範美元公司債・北島',
      face: 100000,
      purchasePrice: 103.5,
      purchaseDate: '2024-06-15',
      purchaseFx: 31.2,
      couponRate: 5.5,
      frequency: 2,
      maturity: '2031-06-15',
      currentPrice: 101.4,
      pledgeLoanId: 'loan-bond'
    },
    {
      id: 'bond-south',
      name: '示範美元公司債・南灣',
      face: 80000,
      purchasePrice: 97,
      purchaseDate: '2025-03-01',
      purchaseFx: 32.4,
      couponRate: 4.125,
      frequency: 2,
      maturity: '2029-03-01',
      currentPrice: 98.5,
      pledgeLoanId: ''
    }
  ];

  return {
    version: 1,
    demo: true,
    settings: {
      pinHash: '',
      hideAmounts: false,
      usdTwd: USD,
      cnyTwd: CNY
    },
    accounts,
    categories: createCategories(),
    txns,
    loans,
    holdings,
    bonds,
    incomes: [
      { id: 'inc-salary', name: '示範薪資', type: 'salary', monthly: 185000, enabled: true },
      { id: 'inc-rent', name: '示範租金', type: 'rent', monthly: 28000, enabled: true },
      { id: 'inc-div', name: '示範股息', type: 'dividend', monthly: 6500, enabled: true }
    ],
    priceHistory: priceHistory(mv, cost),
    quoteUpdatedAt: '2026-12-04'
  };
}

function applySeed(accounts, row) {
  const touch = (id, delta) => {
    const account = accounts.find((item) => item.id === id);
    if (account) account.balance += delta;
  };
  if (row.type === 'expense') touch(row.accountId, -row.amount);
  else if (row.type === 'income') touch(row.accountId, row.amount);
  else if (row.type === 'transfer') {
    touch(row.accountId, -row.amount);
    touch(row.toAccountId, row.amount);
  } else if (row.type === 'fx') {
    touch(row.accountId, -row.amount);
    touch(row.toAccountId, row.toAmount);
  } else if (row.type === 'adjust') touch(row.accountId, row.amount);
}
