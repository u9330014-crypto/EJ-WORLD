import { addMonths, maintenance } from './calc.js';

export const COLLATERALS = [
  { id: 'mortgage', name: '房貸', color: '#1B3348' },
  { id: 'credit', name: '信貸', color: '#C45C4A' },
  { id: 'revolving', name: '循環額度', color: '#5C8F86' },
  { id: 'stockPledge', name: '股票質押', color: '#C6A15B' },
  { id: 'bondPledge', name: '債券質押', color: '#3E6D8C' },
  { id: 'car', name: '車貸', color: '#8A6248' }
];

export const ASSET_COLORS = {
  bank: '#C45C4A',
  invest: '#1B3348',
  cash: '#C6A15B',
  ewallet: '#3E9B78'
};

export function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export function findAccount(data, id) {
  return data.accounts.find((item) => item.id === id) || null;
}

export function findLoan(data, id) {
  return data.loans.find((item) => item.id === id) || null;
}

export function toTwd(data, amount, ccy) {
  const n = Number(amount) || 0;
  if (ccy === 'USD') return n * (Number(data.settings.usdTwd) || 0);
  if (ccy === 'CNY') return n * (Number(data.settings.cnyTwd) || 0);
  return n;
}

export function accountDeltas(txn) {
  const amount = Number(txn.amount) || 0;
  const toAmount = Number(txn.toAmount) || 0;
  switch (txn.type) {
    case 'expense':
    case 'interest':
    case 'loanPay':
      return [{ id: txn.accountId, delta: -amount }];
    case 'income':
      return [{ id: txn.accountId, delta: amount }];
    case 'transfer':
      return [
        { id: txn.accountId, delta: -amount },
        { id: txn.toAccountId, delta: amount }
      ];
    case 'fx':
      return [
        { id: txn.accountId, delta: -amount },
        { id: txn.toAccountId, delta: toAmount }
      ];
    case 'adjust':
    case 'draw':
      return [{ id: txn.accountId, delta: amount }];
    default:
      return [];
  }
}

export function loanDelta(txn) {
  if (!txn.loanId) return null;
  if (txn.type === 'draw') {
    return { id: txn.loanId, principalDelta: Number(txn.amount) || 0, paidDelta: 0 };
  }
  if (txn.type === 'loanPay' || txn.type === 'interest') {
    return {
      id: txn.loanId,
      principalDelta: -(Number(txn.principalPart) || 0),
      paidDelta: txn.countsPeriod ? 1 : 0
    };
  }
  return null;
}

function applyAccounts(data, deltas, sign) {
  for (const row of deltas) {
    const account = findAccount(data, row.id);
    if (account) account.balance += sign * row.delta;
  }
}

function applyLoan(data, delta, sign) {
  if (!delta) return;
  const loan = findLoan(data, delta.id);
  if (!loan) return;
  loan.principal = Math.max(0, loan.principal + sign * delta.principalDelta);
  loan.paidPeriods = Math.max(0, (loan.paidPeriods || 0) + sign * (delta.paidDelta || 0));
}

export function commitTxn(data, txn) {
  if ((txn.type === 'loanPay' || txn.type === 'interest') && txn.loanId) {
    const loan = findLoan(data, txn.loanId);
    if (loan) txn.principalPart = Math.min(Math.max(0, Number(txn.principalPart) || 0), loan.principal);
  }
  if (txn.type === 'draw' && txn.loanId) {
    const loan = findLoan(data, txn.loanId);
    if (loan && loan.creditLimit > 0) {
      const room = Math.max(0, loan.creditLimit - loan.principal);
      txn.amount = Math.min(Math.max(0, Number(txn.amount) || 0), room);
    }
  }
  applyAccounts(data, accountDeltas(txn), 1);
  const delta = loanDelta(txn);
  if (delta) {
    const loan = findLoan(data, delta.id);
    if (loan && txn.advanceDue) {
      txn.before = {
        principal: loan.principal,
        paidPeriods: loan.paidPeriods,
        nextDue: loan.nextDue,
        prevDue: loan.prevDue
      };
    }
    applyLoan(data, delta, 1);
    if (loan && txn.advanceDue && txn.before) {
      loan.prevDue = txn.before.nextDue;
      loan.nextDue = addMonths(txn.before.nextDue, 1);
    }
  }
  data.txns.push(txn);
}

export function removeTxn(data, id) {
  const index = data.txns.findIndex((item) => item.id === id);
  if (index < 0) return;
  const txn = data.txns[index];
  applyAccounts(data, accountDeltas(txn), -1);
  applyLoan(data, loanDelta(txn), -1);
  const loan = txn.loanId ? findLoan(data, txn.loanId) : null;
  if (loan && txn.advanceDue && txn.before) {
    const moved = txn.before.nextDue;
    if (loan.prevDue === moved) {
      loan.nextDue = txn.before.nextDue;
      loan.prevDue = txn.before.prevDue;
    }
  }
  data.txns.splice(index, 1);
}

export function updateTxn(data, id, patch) {
  const txn = data.txns.find((item) => item.id === id);
  if (!txn) return;
  applyAccounts(data, accountDeltas(txn), -1);
  applyLoan(data, loanDelta(txn), -1);
  Object.assign(txn, patch);
  applyAccounts(data, accountDeltas(txn), 1);
  applyLoan(data, loanDelta(txn), 1);
}

export function categoryById(data, id) {
  return data.categories.find((item) => item.id === id) || null;
}

export function categoryPath(data, id) {
  const cat = categoryById(data, id);
  if (!cat) return '';
  if (!cat.parentId) return cat.name;
  const parent = categoryById(data, cat.parentId);
  return parent ? `${parent.name}・${cat.name}` : cat.name;
}

export function holdingTwd(data, holding) {
  return toTwd(data, holding.shares * holding.price, holding.currency);
}

export function holdingCostTwd(data, holding) {
  return toTwd(data, holding.shares * holding.cost, holding.currency);
}

export function netWorth(data) {
  let assets = 0;
  let liabilities = 0;
  for (const account of data.accounts) {
    const value = toTwd(data, account.balance, account.currency);
    if (account.type === 'credit') {
      if (value < 0) liabilities += -value;
      else assets += value;
    } else if (value >= 0) assets += value;
    else liabilities += -value;
  }
  for (const holding of data.holdings) assets += holdingTwd(data, holding);
  for (const loan of data.loans) liabilities += toTwd(data, loan.principal, loan.currency);
  return { assets, liabilities, net: assets - liabilities };
}

export function assetGroups(data) {
  const defs = [
    { id: 'bank', name: '銀行', types: ['bank'] },
    { id: 'invest', name: '投資', types: ['invest'] },
    { id: 'cash', name: '現金', types: ['cash'] },
    { id: 'ewallet', name: '行動支付', types: ['ewallet'] }
  ];
  return defs.map((group) => {
    const items = [];
    let total = 0;
    for (const account of data.accounts) {
      if (!group.types.includes(account.type)) continue;
      const value = toTwd(data, account.balance, account.currency);
      total += value;
      items.push({
        id: account.id,
        name: account.name,
        twd: value,
        native: account.balance,
        currency: account.currency
      });
    }
    if (group.id === 'invest') {
      for (const holding of data.holdings) {
        const value = holdingTwd(data, holding);
        total += value;
        items.push({
          id: holding.id,
          name: `${holding.name} ${holding.shares} 股`,
          twd: value,
          native: holding.shares * holding.price,
          currency: holding.currency,
          holding: true
        });
      }
    }
    return { ...group, total, items };
  });
}

export function monthTotals(data, ym) {
  let income = 0;
  let expense = 0;
  for (const txn of data.txns) {
    if (!txn.date || !txn.date.startsWith(ym)) continue;
    const account = findAccount(data, txn.accountId);
    const ccy = txn.currency || account?.currency || 'TWD';
    const value = toTwd(data, txn.amount, ccy);
    if (txn.type === 'income') income += value;
    if (txn.type === 'expense' || txn.type === 'loanPay' || txn.type === 'interest') expense += value;
  }
  return { income, expense, balance: income - expense };
}

export function expenseByParent(data, ym) {
  const parents = data.categories.filter((item) => item.kind === 'expense' && !item.parentId);
  const rows = parents.map((parent) => ({ id: parent.id, name: parent.name, total: 0 }));
  const other = { id: 'other', name: '未分類', total: 0 };
  for (const txn of data.txns) {
    if (!txn.date || !txn.date.startsWith(ym)) continue;
    if (txn.type !== 'expense' && txn.type !== 'loanPay' && txn.type !== 'interest') continue;
    const account = findAccount(data, txn.accountId);
    const value = toTwd(data, txn.amount, txn.currency || account?.currency || 'TWD');
    const cat = categoryById(data, txn.categoryId);
    const parentId = cat ? (cat.parentId || cat.id) : '';
    const row = rows.find((item) => item.id === parentId);
    if (row) row.total += value;
    else other.total += value;
  }
  const all = other.total ? rows.concat(other) : rows;
  return all.filter((item) => item.total > 0).sort((a, b) => b.total - a.total);
}

export function pledgeStatus(data) {
  const loans = data.loans.filter((loan) => loan.collateral === 'stockPledge');
  const brokers = [...new Set(loans.map((loan) => loan.broker || '未指定券商'))];
  return brokers.map((broker) => {
    const group = loans.filter((loan) => (loan.broker || '未指定券商') === broker);
    const principal = group.reduce((sum, loan) => sum + toTwd(data, loan.principal, loan.currency), 0);
    const holdings = data.holdings.filter((item) => item.pledgeBroker === broker);
    const collateral = holdings.reduce((sum, item) => sum + holdingTwd(data, item), 0);
    return { broker, loans: group, holdings, principal, collateral, ...maintenance(collateral, principal) };
  });
}

export function isState(value) {
  return Boolean(
    value &&
    value.version === 1 &&
    value.settings &&
    Array.isArray(value.accounts) &&
    Array.isArray(value.categories) &&
    Array.isArray(value.txns) &&
    Array.isArray(value.loans) &&
    Array.isArray(value.holdings) &&
    Array.isArray(value.bonds)
  );
}
