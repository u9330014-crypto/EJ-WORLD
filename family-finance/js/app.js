import { createDemoData, createEmptyData } from './demo.js';
import {
  TAIWAN_HOLIDAYS,
  addDays,
  addMonths,
  bondMetrics,
  graceComparison,
  maturityGap,
  portfolioSpread,
  previewInstallment,
  projectCashflow,
  projectMonths,
  roundCcy,
  spreadMetrics
} from './calc.js';
import {
  countdown,
  dateLabel,
  esc,
  fieldAmount,
  heroDate,
  money,
  monthLabel,
  num,
  rateText,
  shareText,
  shortDate,
  todayISO,
  wan
} from './format.js';
import {
  COLLATERALS,
  assetGroups,
  categoryById,
  categoryPath,
  commitTxn,
  expenseByParent,
  findAccount,
  findLoan,
  holdingCostTwd,
  holdingTwd,
  isState,
  monthTotals,
  netWorth,
  pledgeStatus,
  removeTxn,
  toTwd,
  uid,
  updateTxn
} from './model.js';
import { load, save } from './store.js';

const METHOD = { div12: '年利率 ÷ 12', actual365: 'Actual/365' };
const REPAY = { equalPayment: '本息平均', equalPrincipal: '本金平均', interestOnly: '只繳息' };
const INCOME_NAME = { salary: '薪資', dividend: '股息', rent: '租金', other: '其他' };
const TYPE_NAME = {
  expense: '支出', income: '收入', transfer: '轉帳', fx: '換匯', adjust: '餘額調整',
  loanPay: '繳貸款', interest: '繳利息', draw: '動用額度'
};
const ASSET_COLOR = { bank: '#C45C4A', invest: '#1B3348', cash: '#C6A15B', ewallet: '#3E9B78' };
const BAR_COLORS = ['#C45C4A', '#1B3348', '#C6A15B', '#3E9B78', '#3E6D8C', '#8A6248', '#5C8F86'];

let data = null;
const ui = {
  slice: '',
  expanded: {},
  query: '',
  typeFilter: 'all',
  accountFilter: 'all',
  month: '',
  entry: null,
  investMode: 'mv',
  range: 'YTD',
  toggles: { salary: true, dividend: true, rent: true, coupon: true },
  modal: null,
  focus: '',
  toast: '',
  pin: '',
  pinStage: 'first',
  pinFirst: '',
  pinError: ''
};
let lastKey = '';

function hide() { return !!data.settings.hideAmounts; }
function m(n, ccy = 'TWD') { return money(n, ccy, hide()); }
function w(n) { return wan(n, hide()); }
function persist() { save(data); }
function toast(text) {
  ui.toast = text;
  const host = document.getElementById('app');
  if (host && !host.querySelector('#toast')) {
    const el = document.createElement('div');
    el.id = 'toast';
    el.className = 'toast';
    el.textContent = text;
    host.appendChild(el);
  }
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    ui.toast = '';
    document.getElementById('toast')?.remove();
  }, 2200);
}
function routeOf() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [screen, id] = raw.split('/');
  return { screen: screen || 'overview', id: id ? decodeURIComponent(id) : '' };
}
function monthOf(route) {
  if (/^\d{4}-\d{2}$/.test(route.id) && (route.screen === 'ledger' || route.screen === 'report')) ui.month = route.id;
  if (!ui.month) ui.month = todayISO().slice(0, 7);
  return ui.month;
}
function locked() {
  return !!(data.settings.pinHash && sessionStorage.getItem('ff-ok') !== '1');
}
function collateralName(id) {
  return COLLATERALS.find((item) => item.id === id)?.name || id;
}
function accountOptions(selected, currency) {
  return data.accounts
    .filter((account) => !currency || account.currency === currency)
    .map((account) => `<option value="${esc(account.id)}" ${account.id === selected ? 'selected' : ''}>${esc(account.name)}（${account.currency}）</option>`)
    .join('');
}
function showError(message) {
  const el = document.getElementById('form-error');
  if (el) el.textContent = message || '';
}

function donut(parts, label, center) {
  const size = 132;
  const thick = 16;
  const r = (size - thick) / 2;
  const c = 2 * Math.PI * r;
  const cx = size / 2;
  const usable = parts.filter((part) => part.value > 0);
  const total = usable.reduce((sum, part) => sum + part.value, 0);
  let offset = 0;
  const arcs = total <= 0
    ? `<circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="#E6DFD4" stroke-width="${thick}"></circle>`
    : usable.map((part) => {
      const len = (part.value / total) * c;
      const dash = len >= c - 0.01 ? `${c - 0.01} ${c}` : `${len} ${c - len}`;
      const node = `<circle data-act="slice" data-slice="${esc(part.id)}" cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="${part.color}" stroke-width="${thick}" stroke-dasharray="${dash}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${cx} ${cx})"></circle>`;
      offset += len;
      return node;
    }).join('');
  return `<div class="donut"><svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(label)}">${arcs}</svg><div class="donut-center"><b class="num">${center}</b><span>${esc(label)}</span></div></div>`;
}

function lineChart(series) {
  const width = 320;
  const height = 148;
  const pad = 10;
  const values = series.flatMap((item) => item.values);
  if (!values.length) return '<p class="muted">尚無資料</p>';
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (min === max) { min -= 1; max += 1; }
  const x = (i, n) => pad + (n <= 1 ? (width - pad * 2) / 2 : (i / (n - 1)) * (width - pad * 2));
  const y = (value) => pad + (1 - (value - min) / (max - min)) * (height - pad * 2);
  const lines = series.map((item) => {
    const points = item.values.map((value, index) => `${x(index, item.values.length)},${y(value)}`).join(' ');
    return `<polyline fill="none" stroke="${item.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="${points}"></polyline>`;
  }).join('');
  const zero = min < 0 && max > 0 ? `<line x1="${pad}" x2="${width - pad}" y1="${y(0)}" y2="${y(0)}" stroke="#E6DFD4" stroke-dasharray="3 3"></line>` : '';
  return `<svg class="chart" viewBox="0 0 ${width} ${height}" role="img">${zero}${lines}</svg>`;
}

function icon(name) {
  const paths = {
    home: '<path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z" fill="none" stroke="currentColor" stroke-width="1.7"/>',
    book: '<path d="M5 5.5h10a3 3 0 0 1 3 3V19H8a3 3 0 0 0-3 3z" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M5 5.5a3 3 0 0 0-3 3V22" fill="none" stroke="currentColor" stroke-width="1.7"/>',
    chart: '<path d="M4 19h16M7 16v-4M12 16V7M17 16v-6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    gear: '<circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 3.5v2.2M12 18.3V20.5M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M18 6l-1.6 1.6M7.6 16.4 6 18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>'
  };
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[name] || ''}</svg>`;
}

function tabbar(route) {
  const on = (name) => {
    if (name === 'overview') return ['overview', 'report', 'loans', 'loan', 'timeline', 'pledge', 'cashflow', 'help'].includes(route.screen);
    if (name === 'ledger') return ['ledger', 'txn', 'report'].includes(route.screen);
    if (name === 'invest') return ['invest', 'bonds', 'bond-form', 'spread', 'quotes', 'holding-form'].includes(route.screen);
    return route.screen === 'settings' || route.screen === 'accounts' || route.screen === 'account-form' || route.screen === 'pin-set';
  };
  return `<nav class="tabbar">
    <a class="tab ${on('overview') && route.screen !== 'report' ? 'on' : ''}" href="#/overview">${icon('home')}總覽</a>
    <a class="tab ${route.screen === 'ledger' || route.screen === 'txn' || route.screen === 'report' ? 'on' : ''}" href="#/ledger/${monthOf(route)}">${icon('book')}帳本</a>
    <button class="plus" data-act="open-entry" aria-label="記帳">+</button>
    <a class="tab ${on('invest') ? 'on' : ''}" href="#/invest">${icon('chart')}投資</a>
    <a class="tab ${on('settings') ? 'on' : ''}" href="#/settings">${icon('gear')}設定</a>
  </nav>`;
}

function shell(route, body) {
  const note = data.demo ? '示範資料・只存在這台裝置' : '只存在這台裝置';
  return `<div class="app"><div class="topbar"><div class="privacy">${note}</div></div><main data-screen="${esc(route.screen)}">${body}</main>${tabbar(route)}${ui.toast ? `<div id="toast" class="toast">${esc(ui.toast)}</div>` : ''}${modalHtml()}</div>`;
}

function modalHtml() {
  if (!ui.modal) return '';
  return `<div class="modal-back"><div class="modal" role="dialog"><p>${esc(ui.modal.text)}</p><div class="btn-row"><button class="btn btn-navy" data-act="modal-ok">${esc(ui.modal.confirm || '確定')}</button><button class="btn btn-line" data-act="modal-cancel">取消</button></div></div></div>`;
}

function backBtn(hash) {
  return `<button class="back" data-act="back" data-fallback="${esc(hash)}">‹ 返回</button>`;
}

function render() {
  const route = routeOf();
  const app = document.getElementById('app');
  const keep = lastKey === `${route.screen}/${route.id}`;
  const y = keep ? window.scrollY : 0;
  if (route.screen === 'pin-set' || locked()) {
    app.innerHTML = route.screen === 'pin-set' ? pinSetScreen() : lockScreen();
    lastKey = route.screen === 'pin-set' ? 'pin-set' : 'lock';
    return;
  }
  app.innerHTML = shell(route, screen(route));
  lastKey = `${route.screen}/${route.id}`;
  if (keep) window.scrollTo(0, y);
  if (ui.focus === 'search') {
    const input = document.getElementById('q');
    if (input) {
      input.focus();
      const end = input.value.length;
      input.setSelectionRange(end, end);
    }
    ui.focus = '';
  }
}

function screen(route) {
  monthOf(route);
  switch (route.screen) {
    case 'ledger': return ledgerScreen(route);
    case 'report': return reportScreen();
    case 'entry': return entryScreen();
    case 'txn': return txnScreen(route);
    case 'invest': return investScreen();
    case 'quotes': return quoteScreen();
    case 'holding-form': return holdingForm(route);
    case 'bonds': return bondScreen();
    case 'bond-form': return bondForm(route);
    case 'spread': return spreadScreen();
    case 'loans': return loanScreen();
    case 'loan': return loanDetail(route);
    case 'loan-form': return loanForm(route);
    case 'pay': return payScreen(route, 'loan');
    case 'interest': return payScreen(route, 'interest');
    case 'draw': return drawScreen(route);
    case 'pledge': return pledgeScreen();
    case 'cashflow': return cashflowScreen();
    case 'timeline': return timelineScreen();
    case 'help': return helpScreen();
    case 'settings': return settingsScreen();
    case 'accounts': return accountScreen();
    case 'account-form': return accountForm(route);
    case 'pin-set': return pinSetScreen();
    default: return overviewScreen();
  }
}

function overviewScreen() {
  const today = todayISO();
  const ym = today.slice(0, 7);
  const totals = monthTotals(data, ym);
  const worth = netWorth(data);
  const groups = assetGroups(data);
  const assetTotal = groups.reduce((sum, group) => sum + Math.max(0, group.total), 0);
  const cards = data.accounts.filter((account) => account.type === 'credit' && account.balance < 0)
    .reduce((sum, account) => sum + toTwd(data, -account.balance, account.currency), 0);
  const loanDebt = data.loans.reduce((sum, loan) => sum + toTwd(data, loan.principal, loan.currency), 0);
  const pledges = pledgeStatus(data);
  const alertPledge = pledges.find((item) => item.level === 'alert');
  const warnPledge = pledges.find((item) => item.level === 'warn');
  const loanParts = COLLATERALS.map((item) => ({
    id: item.id,
    name: item.name,
    color: item.color,
    value: data.loans.filter((loan) => loan.collateral === item.id).reduce((sum, loan) => sum + toTwd(data, loan.principal, loan.currency), 0)
  })).filter((item) => item.value > 0);
  return `
    <div class="title-row"><div><div class="muted">${heroDate(today)}</div><h1>總覽</h1></div>
      <button class="pill" data-act="toggle-hide">${hide() ? '顯示金額' : '隱藏金額'}</button></div>
    <div class="card">
      <div class="muted">本月結餘</div>
      <div class="hero-num num">${m(totals.balance)}</div>
      <div class="stats">
        <div><span class="muted">收入</span><b class="num pos">${m(totals.income)}</b></div>
        <div><span class="muted">支出</span><b class="num neg">${m(totals.expense)}</b></div>
      </div>
    </div>
    <div class="links">
      <a href="#/report/${ym}">看月報</a>
      <a href="#/invest">看投資</a>
      <a href="#/loans">貸款</a>
    </div>
    ${alertPledge ? `<a class="banner banner-alert" href="#/pledge">${esc(alertPledge.broker)} 維持率 ${alertPledge.ratioPct.toFixed(0)}%，接近 130% 追繳線</a>` : ''}
    ${!alertPledge && warnPledge ? `<a class="banner banner-warn" href="#/pledge">${esc(warnPledge.broker)} 維持率 ${warnPledge.ratioPct.toFixed(0)}%，低於 166%</a>` : ''}
    <div class="card">
      <div class="split"><h2>資產概覽</h2><span class="muted">淨資產 ${w(worth.net)}</span></div>
      <div class="pair">
        <div class="pair-col">${donut(groups.map((group) => ({ id: group.id, value: Math.max(0, group.total), color: ASSET_COLOR[group.id] })), '資產', w(assetTotal))}
          <div class="legend">${groups.map((group) => `<button data-act="slice" data-slice="${group.id}" class="${ui.slice === group.id ? 'on-slice' : ''}"><i class="swatch" style="background:${ASSET_COLOR[group.id]}"></i><span class="grow">${group.name}</span><span>${shareText(Math.max(0, group.total), assetTotal)}</span></button>`).join('')}</div>
        </div>
        <div class="pair-col">${donut([{ id: 'card', value: cards, color: '#C45C4A' }, { id: 'loan', value: loanDebt, color: '#1B3348' }], '負債', w(cards + loanDebt))}
          <div class="legend">
            <button data-act="go-loans"><i class="swatch" style="background:#C45C4A"></i><span class="grow">信用卡</span><span>${shareText(cards, cards + loanDebt)}</span></button>
            <button data-act="go-loans"><i class="swatch" style="background:#1B3348"></i><span class="grow">貸款</span><span>${shareText(loanDebt, cards + loanDebt)}</span></button>
          </div>
        </div>
      </div>
      <p class="small muted">點圓餅或類型，展開該類帳戶。負債以尚未償還的金額計算，不含已當擔保的市值。</p>
      ${groups.map((group) => {
        const open = ui.expanded[group.id] || ui.slice === group.id;
        return `<button class="acct" data-act="expand" data-id="${group.id}"><span class="mark">${group.name.slice(0, 1)}</span><span class="grow">${group.name}</span><b class="num">${m(group.total)}</b><span>${open ? '▾' : '▸'}</span></button>
        ${open ? group.items.map((item) => `<div class="acct"><span class="grow">${esc(item.name)}${item.currency !== 'TWD' ? `<div class="small muted">${m(item.native, item.currency)}</div>` : ''}</span><b class="num">${m(item.twd)}</b></div>`).join('') : ''}`;
      }).join('')}
    </div>
    <div class="card">
      <div class="split"><h2>貸款（負債）</h2><a href="#/loans">全部</a></div>
      <div class="pair-col">${donut(loanParts, '貸款', w(loanDebt))}</div>
      <div class="legend">${loanParts.map((part) => `<div class="acct"><i class="swatch" style="background:${part.color}"></i><span class="grow">${part.name}</span><span>${shareText(part.value, loanDebt)}</span><b class="num">${m(part.value)}</b></div>`).join('')}</div>
      <div class="links"><a href="#/pledge">質押維持率</a><a href="#/spread">債券利差</a><a href="#/cashflow">36 個月現金流</a><a href="#/timeline">未來時程</a></div>
    </div>`;
}

function ledgerScreen(route) {
  const ym = monthOf(route);
  const totals = monthTotals(data, ym);
  const rows = filteredTxns(ym);
  let last = '';
  const list = rows.map((txn) => {
    const head = txn.date !== last ? `<div class="day">${shortDate(txn.date)}</div>` : '';
    last = txn.date;
    return `${head}<a class="txn" href="#/txn/${txn.id}"><span class="mark">${(TYPE_NAME[txn.type] || '記').slice(0, 1)}</span><span class="grow"><b>${esc(categoryPath(data, txn.categoryId) || TYPE_NAME[txn.type] || '紀錄')}</b><span class="small muted">${esc(txn.note || findAccount(data, txn.accountId)?.name || '')}</span></span><b class="num ${txn.type === 'income' ? 'pos' : txn.type === 'expense' || txn.type === 'loanPay' || txn.type === 'interest' ? 'neg' : ''}">${txnAmount(txn)}</b></a>`;
  }).join('') || '<p class="muted">這個月沒有符合的紀錄。</p>';
  return `
    <div class="title-row"><button class="pill" data-act="month" data-dir="-1">‹</button><h1>${monthLabel(ym)}</h1><button class="pill" data-act="month" data-dir="1">›</button></div>
    <div class="card stats">
      <div><span class="muted">收入</span><b class="num pos">${m(totals.income)}</b></div>
      <div><span class="muted">支出</span><b class="num neg">${m(totals.expense)}</b></div>
      <div><span class="muted">結餘</span><b class="num">${m(totals.balance)}</b></div>
      <div><a href="#/report/${ym}">看月報</a></div>
    </div>
    <input id="q" class="search" placeholder="搜尋備註、分類、金額" value="${esc(ui.query)}">
    <div class="chips">
      ${['all:全部', 'expense:支出', 'income:收入', 'transfer:轉帳', 'fx:換匯', 'loan:貸款', 'adjust:調整'].map((item) => {
        const [id, name] = item.split(':');
        return `<button class="chip ${ui.typeFilter === id ? 'on' : ''}" data-act="filter-type" data-id="${id}">${name}</button>`;
      }).join('')}
    </div>
    <label class="field">帳戶<select data-act="filter-account">${`<option value="all">全部帳戶</option>`}${data.accounts.map((account) => `<option value="${account.id}" ${ui.accountFilter === account.id ? 'selected' : ''}>${esc(account.name)}</option>`).join('')}</select></label>
    ${ui.query || ui.typeFilter !== 'all' || ui.accountFilter !== 'all' ? '<p class="small muted">返回編輯頁後，搜尋與篩選會留著。</p>' : ''}
    ${list}`;
}

function filteredTxns(ym) {
  const q = ui.query.trim().toLowerCase();
  return data.txns.filter((txn) => {
    if (!txn.date || !txn.date.startsWith(ym)) return false;
    if (ui.typeFilter === 'loan') {
      if (txn.type !== 'loanPay' && txn.type !== 'interest' && txn.type !== 'draw') return false;
    } else if (ui.typeFilter !== 'all' && txn.type !== ui.typeFilter) return false;
    if (ui.accountFilter !== 'all' && txn.accountId !== ui.accountFilter && txn.toAccountId !== ui.accountFilter) return false;
    if (!q) return true;
    const blob = `${txn.note || ''} ${categoryPath(data, txn.categoryId)} ${findAccount(data, txn.accountId)?.name || ''} ${txn.amount}`.toLowerCase();
    return blob.includes(q);
  }).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

function txnAmount(txn) {
  const ccy = txn.currency || findAccount(data, txn.accountId)?.currency || 'TWD';
  if (txn.type === 'fx') return `-${m(txn.amount, ccy)}`;
  if (txn.type === 'income' || txn.type === 'draw') return m(txn.amount, ccy);
  if (txn.type === 'adjust') return m(txn.amount, ccy);
  if (txn.type === 'transfer') return m(txn.amount, ccy);
  return m(-Math.abs(txn.amount), ccy);
}

function reportScreen() {
  const ym = ui.month || todayISO().slice(0, 7);
  const rows = expenseByParent(data, ym);
  const total = rows.reduce((sum, row) => sum + row.total, 0);
  const parts = rows.map((row, index) => ({ id: row.id, value: row.total, color: BAR_COLORS[index % BAR_COLORS.length], name: row.name }));
  return `
    ${backBtn(`#/ledger/${ym}`)}
    <div class="title-row"><button class="pill" data-act="month" data-dir="-1">‹</button><h1>${monthLabel(ym)} 月報</h1><button class="pill" data-act="month" data-dir="1">›</button></div>
    <div class="card">
      <h2>支出佔比</h2>
      <div class="pair-col">${donut(parts, '支出', w(total))}</div>
      ${rows.map((row, index) => `<div class="hbar"><span>${esc(row.name)}</span><div class="track"><span style="width:${total ? Math.max(4, row.total / total * 100) : 0}%;background:${BAR_COLORS[index % BAR_COLORS.length]}"></span></div><b class="num">${m(row.total)}</b></div>`).join('') || '<p class="muted">這個月沒有支出。</p>'}
      <p class="small muted">占比以父分類加總，含繳貸款與繳利息。</p>
    </div>`;
}

function leafCategories(kind) {
  return data.categories.filter((item) => item.kind === kind && !data.categories.some((kid) => kid.parentId === item.id));
}

function ensureEntry() {
  if (ui.entry) return;
  const bank = data.accounts.find((account) => account.type === 'bank' && account.currency === 'TWD') || data.accounts[0];
  ui.entry = {
    type: 'expense', amount: '0', accountId: bank?.id || '', toAccountId: '',
    categoryId: '', parentId: 'p-food', note: '', date: todayISO(), rate: '', toAmount: ''
  };
}

function captureEntry() {
  if (!ui.entry) return;
  const form = document.getElementById('entry-form');
  if (!form) return;
  ['note', 'date', 'accountId', 'toAccountId', 'rate', 'toAmount'].forEach((key) => {
    if (form[key]) ui.entry[key] = form[key].value;
  });
}

function entryScreen() {
  ensureEntry();
  const entry = ui.entry;
  const account = findAccount(data, entry.accountId);
  const ccy = account?.currency || 'TWD';
  const parents = data.categories.filter((item) => item.kind === (entry.type === 'income' ? 'income' : 'expense') && !item.parentId);
  const children = data.categories.filter((item) => item.parentId === entry.parentId);
  const fx = entry.type === 'fx';
  return `
    ${backBtn('#/overview')}
    <div class="title-row"><h1>記一筆</h1></div>
    <div class="seg">
      ${['expense:支出', 'income:收入', 'transfer:轉帳', 'fx:換匯', 'adjust:餘額調整'].map((item) => {
        const [id, name] = item.split(':');
        return `<button data-act="entry-type" data-type="${id}" class="${entry.type === id ? 'on' : ''}">${name}</button>`;
      }).join('')}
    </div>
    <div class="chips" style="margin-top:8px">
      <button class="chip" data-act="go" data-href="#/interest">繳利息</button>
      <button class="chip" data-act="go" data-href="#/pay">繳貸款</button>
    </div>
    <div class="muted" style="text-align:center;margin-top:8px">${entry.type === 'adjust' ? '輸入調整後的餘額' : `幣別 ${ccy}${ccy === 'USD' ? '・帳戶為美元' : ccy === 'CNY' ? '・帳戶為人民幣' : ''}`}</div>
    <div class="amount num" id="amt">${entry.type === 'adjust' ? fieldAmount(num(entry.amount), ccy) : pretty(entry.amount)}</div>
    <form id="entry-form">
      <label class="field">${entry.type === 'transfer' || fx ? '轉出帳戶' : '帳戶'}<select name="accountId">${accountOptions(entry.accountId)}</select></label>
      ${entry.type === 'transfer' || fx ? `<label class="field">轉入帳戶<select name="toAccountId">${accountOptions(entry.toAccountId)}</select></label>` : ''}
      ${fx ? `<label class="field">匯率（1 轉出幣別可換得）<input name="rate" inputmode="decimal" value="${esc(entry.rate || suggestRate(entry))}"></label>
        <label class="field">轉入金額<input name="toAmount" inputmode="decimal" value="${esc(entry.toAmount || suggestTo(entry))}"></label>` : ''}
      ${entry.type === 'expense' || entry.type === 'income' ? `<div class="cats">${parents.map((item) => `<button type="button" class="cat ${entry.parentId === item.id ? 'on' : ''}" data-act="entry-parent" data-id="${item.id}"><i>${esc(item.icon)}</i>${esc(item.name)}</button>`).join('')}</div>
        <div class="chips">${children.map((item) => `<button type="button" class="chip ${entry.categoryId === item.id ? 'on' : ''}" data-act="entry-cat" data-id="${item.id}">${esc(item.name)}</button>`).join('')}</div>` : ''}
      <div class="keypad">
        ${['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '刪'].map((key) => `<button type="button" class="key" data-act="key" data-key="${key === '刪' ? 'bs' : key}">${key}</button>`).join('')}
      </div>
      ${entry.type === 'adjust' && account ? `<p class="small muted">目前 ${m(account.balance, account.currency)}，差額 ${m(num(entry.amount) - account.balance, account.currency)}</p>` : ''}
      <label class="field">備註<input name="note" value="${esc(entry.note)}" maxlength="80"></label>
      <label class="field">日期<input type="date" name="date" value="${esc(entry.date)}"></label>
      <p id="form-error" class="error"></p>
      <button class="btn btn-navy" type="submit">記入帳本</button>
    </form>`;
}

function pretty(raw) {
  const text = String(raw || '0');
  const [whole, frac] = text.split('.');
  const head = Number(whole || 0).toLocaleString('en-US');
  return frac !== undefined ? `${head}.${frac}` : head;
}

function suggestRate(entry) {
  const from = findAccount(data, entry.accountId);
  const to = findAccount(data, entry.toAccountId);
  if (!from || !to) return '';
  const table = { TWD: 1, USD: data.settings.usdTwd, CNY: data.settings.cnyTwd };
  if (!table[from.currency] || !table[to.currency]) return '1';
  return String(Math.round((table[from.currency] / table[to.currency]) * 10000) / 10000);
}

function suggestTo(entry) {
  const to = findAccount(data, entry.toAccountId);
  const rate = num(entry.rate || suggestRate(entry));
  return fieldAmount(num(entry.amount) * rate, to?.currency || 'TWD');
}

function txnScreen(route) {
  const txn = data.txns.find((item) => item.id === route.id);
  if (!txn) return `<p>找不到這筆紀錄。</p>${backBtn('#/ledger')}`;
  const account = findAccount(data, txn.accountId);
  const ccy = txn.currency || account?.currency || 'TWD';
  const switchable = txn.type === 'expense' || txn.type === 'income';
  const cats = leafCategories(txn.type === 'income' ? 'income' : 'expense');
  return `
    ${backBtn(`#/ledger/${txn.date.slice(0, 7)}`)}
    <h1 style="margin:12px 0">編輯紀錄</h1>
    <form id="txn-form" data-id="${esc(txn.id)}">
      ${switchable ? `<div class="seg"><button type="button" data-act="txn-type" data-type="expense" class="${txn.type === 'expense' ? 'on' : ''}">支出</button><button type="button" data-act="txn-type" data-type="income" class="${txn.type === 'income' ? 'on' : ''}">收入</button></div>` : `<p class="muted">${TYPE_NAME[txn.type] || txn.type}</p>`}
      <label class="field">金額（${ccy}）<input name="amount" inputmode="decimal" value="${esc(String(txn.amount))}"></label>
      ${txn.type === 'loanPay' || txn.type === 'interest' ? `<label class="field">其中本金<input name="principalPart" inputmode="decimal" value="${esc(String(txn.principalPart || 0))}"></label><label class="field">其中利息<input name="interestPart" inputmode="decimal" value="${esc(String(txn.interestPart || 0))}"></label>` : ''}
      <label class="field">帳戶<select name="accountId">${accountOptions(txn.accountId, txn.type === 'loanPay' || txn.type === 'interest' ? ccy : '')}</select></label>
      ${switchable ? `<label class="field">分類<select name="categoryId">${cats.map((item) => `<option value="${item.id}" ${item.id === txn.categoryId ? 'selected' : ''}>${esc(categoryPath(data, item.id))}</option>`).join('')}</select></label>` : ''}
      <label class="field">備註<input name="note" value="${esc(txn.note || '')}"></label>
      <label class="field">日期<input type="date" name="date" value="${esc(txn.date)}"></label>
      <p id="form-error" class="error"></p>
      <button class="btn btn-navy" type="submit">儲存修改</button>
      <button class="btn btn-danger" type="button" data-act="ask-delete" data-kind="txn" data-id="${esc(txn.id)}">刪除這筆</button>
    </form>`;
}

function portfolio() {
  const mv = data.holdings.reduce((sum, holding) => sum + holdingTwd(data, holding), 0);
  const cost = data.holdings.reduce((sum, holding) => sum + holdingCostTwd(data, holding), 0);
  return { mv, cost, pnl: mv - cost, pct: cost ? ((mv - cost) / cost) * 100 : 0 };
}

function historyPoints() {
  const today = todayISO();
  const points = data.priceHistory || [];
  if (ui.range === 'WTD') return points.filter((item) => item.date >= addDays(today, -6));
  if (ui.range === 'MTD') return points.filter((item) => item.date.slice(0, 7) === today.slice(0, 7));
  if (ui.range === 'YTD') return points.filter((item) => item.date.slice(0, 4) === today.slice(0, 4));
  return points.filter((item) => item.date >= addDays(today, -365));
}

function investScreen() {
  const book = portfolio();
  const showPnl = ui.investMode === 'pnl';
  const points = historyPoints();
  const series = [{
    color: showPnl ? '#C6A15B' : '#F4E2C4',
    values: points.map((item) => showPnl ? item.mv - item.cost : item.mv)
  }];
  const parts = data.holdings.map((holding, index) => ({
    id: holding.id,
    value: holdingTwd(data, holding),
    color: BAR_COLORS[index % BAR_COLORS.length]
  }));
  return `
    <div class="title-row"><h1>投資</h1><a class="pill" href="#/quotes">更新報價</a></div>
    <p class="small muted">報價是示範用虛構數字，請手動更新。不會連到外部報價伺服器。</p>
    <div class="card card-navy">
      <div class="seg">
        <button data-act="invest-mode" data-mode="pnl" class="${showPnl ? 'on' : ''}">損益</button>
        <button data-act="invest-mode" data-mode="mv" class="${showPnl ? '' : 'on'}">持倉總金額</button>
      </div>
      <div class="hero-num num" style="margin-top:12px">${showPnl ? m(book.pnl) : m(book.mv)}</div>
      <div class="muted">${showPnl ? `報酬率 ${book.pct.toFixed(2)}%` : `未實現損益 ${m(book.pnl)}（${book.pct.toFixed(2)}%）`}</div>
      ${lineChart(series)}
      <div class="chips">${['WTD', 'MTD', 'YTD', '1Y'].map((key) => `<button class="chip ${ui.range === key ? 'on' : ''}" data-act="range" data-id="${key}">${key === '1Y' ? '近一年' : key}</button>`).join('')}</div>
    </div>
    <div class="card">
      <h2>配置</h2>
      <div class="pair-col">${donut(parts, '持倉', w(book.mv))}</div>
      ${data.holdings.map((holding, index) => `<a class="acct" href="#/holding-form/${holding.id}"><i class="swatch" style="background:${BAR_COLORS[index % BAR_COLORS.length]}"></i><span class="grow">${esc(holding.name)}<div class="small muted">${esc(holding.symbol)}・${holding.market === 'US' ? '美股' : '台股'}・${holding.shares} 股</div></span><b class="num">${m(holding.shares * holding.price, holding.currency)}</b></a>`).join('') || '<p class="muted">尚無持倉。</p>'}
      <a class="btn btn-line" href="#/holding-form/new">新增持股</a>
    </div>
    <form id="fx-form" class="card">
      <h2>美元匯率</h2>
      <label class="field">1 美元兌台幣<input name="usdTwd" inputmode="decimal" value="${esc(String(data.settings.usdTwd))}"></label>
      <label class="field">1 人民幣兌台幣<input name="cnyTwd" inputmode="decimal" value="${esc(String(data.settings.cnyTwd))}"></label>
      <button class="btn btn-navy" type="submit">儲存匯率</button>
    </form>
    <div class="links"><a href="#/bonds">債券</a><a href="#/spread">實質利差</a><a href="#/pledge">股票質押</a><a href="#/cashflow">現金流</a></div>`;
}

function quoteScreen() {
  return `
    ${backBtn('#/invest')}
    <h1 style="margin:12px 0">更新報價</h1>
    <p class="small muted">輸入每股價格。這是手動報價，不會送出持倉資料。</p>
    <form id="quote-form" class="card">
      ${data.holdings.map((holding) => `<label class="field">${esc(holding.name)}（${holding.currency}）<input name="p-${holding.id}" inputmode="decimal" value="${esc(String(holding.price))}"></label>`).join('') || '<p>尚無持股。</p>'}
      <p id="form-error" class="error"></p>
      <button class="btn btn-navy" type="submit">儲存報價</button>
    </form>`;
}

function holdingForm(route) {
  const holding = data.holdings.find((item) => item.id === route.id) || {
    id: '', symbol: '', name: '', market: 'TW', shares: '', cost: '', price: '', currency: 'TWD', pledgeBroker: ''
  };
  const brokers = [...new Set(data.loans.filter((loan) => loan.collateral === 'stockPledge').map((loan) => loan.broker).filter(Boolean))];
  return `
    ${backBtn('#/invest')}
    <h1 style="margin:12px 0">${holding.id ? '編輯持股' : '新增持股'}</h1>
    <form id="holding-form" data-id="${esc(holding.id)}" class="card">
      <label class="field">名稱<input name="name" required value="${esc(holding.name)}"></label>
      <label class="field">代號<input name="symbol" value="${esc(holding.symbol)}"></label>
      <label class="field">市場<select name="market"><option value="TW" ${holding.market === 'TW' ? 'selected' : ''}>台股</option><option value="US" ${holding.market === 'US' ? 'selected' : ''}>美股</option></select></label>
      <label class="field">幣別<select name="currency">${['TWD', 'USD'].map((ccy) => `<option ${holding.currency === ccy ? 'selected' : ''}>${ccy}</option>`).join('')}</select></label>
      <label class="field">股數<input name="shares" inputmode="decimal" required value="${esc(String(holding.shares))}"></label>
      <label class="field">每股成本<input name="cost" inputmode="decimal" required value="${esc(String(holding.cost))}"></label>
      <label class="field">每股現價<input name="price" inputmode="decimal" required value="${esc(String(holding.price))}"></label>
      <label class="field">質押券商（空白表示未質押）<input name="pledgeBroker" list="brokers" value="${esc(holding.pledgeBroker || '')}"></label>
      <datalist id="brokers">${brokers.map((name) => `<option value="${esc(name)}"></option>`).join('')}</datalist>
      <p id="form-error" class="error"></p>
      <button class="btn btn-navy" type="submit">儲存</button>
      ${holding.id ? `<button class="btn btn-danger" type="button" data-act="ask-delete" data-kind="holding" data-id="${esc(holding.id)}">刪除</button>` : ''}
    </form>`;
}

function bondCard(bond) {
  const metrics = bondMetrics(bond, todayISO(), data.settings.usdTwd);
  const loan = bond.pledgeLoanId ? findLoan(data, bond.pledgeLoanId) : null;
  return `<a class="card" href="#/bond-form/${bond.id}">
    <div class="split"><b>${esc(bond.name)}</b><span class="muted">${loan ? '已質押' : '未質押'}</span></div>
    <div class="meta">
      <div><span>面額</span><b class="num">${m(bond.face, 'USD')}</b></div>
      <div><span>成本 / 市值</span><b class="num">${m(metrics.cost, 'USD')}</b></div>
      <div><span>票面票息</span><b>${rateText(bond.couponRate)}</b></div>
      <div><span>成本票息</span><b>${rateText(metrics.couponOnCost * 100)}</b></div>
      <div><span>購買溢價</span><b>${rateText(metrics.premiumPct)}</b></div>
      <div><span>每年攤銷</span><b class="num">${m(metrics.annualAmort, 'USD')}</b></div>
      <div><span>攤銷後收益</span><b>${rateText(metrics.yieldAfterAmort * 100)}</b></div>
      <div><span>年配息</span><b class="num">${m(metrics.annualCoupon, 'USD')}</b></div>
      <div><span>年配息台幣</span><b class="num">${m(metrics.annualCouponTwd)}</b></div>
      <div><span>匯兌損益</span><b class="num ${metrics.fxPnlTwd >= 0 ? 'pos' : 'neg'}">${m(metrics.fxPnlTwd)}</b></div>
    </div>
    <p class="small muted">到期 ${shortDate(bond.maturity)}・每年配息 ${bond.frequency} 次・購買匯率 ${bond.purchaseFx}</p>
  </a>`;
}

function bondScreen() {
  return `
    ${backBtn('#/invest')}
    <div class="title-row"><h1>美元債券</h1><a class="pill" href="#/spread">利差</a></div>
    <p class="small muted">溢價以直線攤到購買日與到期日之間。數字皆為示範。</p>
    ${data.bonds.map(bondCard).join('') || '<p class="muted">尚無債券。</p>'}
    <a class="btn btn-navy" href="#/bond-form/new">新增債券</a>`;
}

function bondForm(route) {
  const bond = data.bonds.find((item) => item.id === route.id) || {
    id: '', name: '', face: '', purchasePrice: '', purchaseDate: todayISO(), purchaseFx: data.settings.usdTwd,
    couponRate: '', frequency: 2, maturity: '', currentPrice: '', pledgeLoanId: ''
  };
  const loans = data.loans.filter((loan) => loan.collateral === 'bondPledge');
  return `
    ${backBtn('#/bonds')}
    <h1 style="margin:12px 0">${bond.id ? '編輯債券' : '新增債券'}</h1>
    <form id="bond-form" data-id="${esc(bond.id)}" class="card">
      <label class="field">名稱<input name="name" required value="${esc(bond.name)}"></label>
      <label class="field">面額 USD<input name="face" inputmode="decimal" required value="${esc(String(bond.face))}"></label>
      <label class="field">購買價格（面額 100）<input name="purchasePrice" inputmode="decimal" required value="${esc(String(bond.purchasePrice))}"></label>
      <label class="field">目前價格（面額 100）<input name="currentPrice" inputmode="decimal" required value="${esc(String(bond.currentPrice))}"></label>
      <label class="field">購買匯率（台幣 / 美元）<input name="purchaseFx" inputmode="decimal" required value="${esc(String(bond.purchaseFx))}"></label>
      <label class="field">票面利率 %<input name="couponRate" inputmode="decimal" required value="${esc(String(bond.couponRate))}"></label>
      <label class="field">每年配息次數<select name="frequency">${[1, 2, 4].map((n) => `<option value="${n}" ${Number(bond.frequency) === n ? 'selected' : ''}>${n} 次</option>`).join('')}</select></label>
      <label class="field">購買日<input type="date" name="purchaseDate" required value="${esc(bond.purchaseDate)}"></label>
      <label class="field">到期日<input type="date" name="maturity" required value="${esc(bond.maturity)}"></label>
      <label class="field">質押貸款<select name="pledgeLoanId"><option value="">未質押</option>${loans.map((loan) => `<option value="${loan.id}" ${bond.pledgeLoanId === loan.id ? 'selected' : ''}>${esc(loan.name)}</option>`).join('')}</select></label>
      <p id="form-error" class="error"></p>
      <button class="btn btn-navy" type="submit">儲存</button>
      ${bond.id ? `<button class="btn btn-danger" type="button" data-act="ask-delete" data-kind="bond" data-id="${esc(bond.id)}">刪除</button>` : ''}
    </form>`;
}

function spreadScreen() {
  const today = todayISO();
  const loans = data.loans.filter((loan) => loan.collateral === 'bondPledge');
  const cards = loans.map((loan) => {
    const bonds = data.bonds.filter((bond) => bond.pledgeLoanId === loan.id);
    if (!bonds.length) return `<div class="card"><b>${esc(loan.name)}</b><p class="muted">還沒有債券指定這筆質押。</p></div>`;
    const book = portfolioSpread(bonds, loan.annualRate, today, data.settings.usdTwd);
    const gaps = bonds.map((bond) => ({ bond, ...maturityGap(loan.endDate, bond.maturity) }));
    const warn = gaps.filter((item) => item.loanEndsFirst);
    return `<div class="card">
      <div class="muted">${esc(loan.name)}・貸款利率 ${rateText(loan.annualRate)}</div>
      <div class="hero-num num ${book.spreadAfterAmort >= 0 ? 'pos' : 'neg'}">${rateText(book.spreadAfterAmort * 100)}</div>
      <div class="muted">實質利差（攤銷後收益 − 貸款利率）</div>
      <div class="meta">
        <div><span>票面平均票息</span><b>${rateText(book.couponOnFace * 100)}</b></div>
        <div><span>成本票息</span><b>${rateText(book.couponOnCost * 100)}</b></div>
        <div><span>攤銷後收益</span><b>${rateText(book.yieldAfterAmort * 100)}</b></div>
        <div><span>攤銷前利差</span><b>${rateText(book.spreadOnCost * 100)}</b></div>
      </div>
      ${loan.currency !== 'USD' ? '<p class="small">貸款幣別與債券不同，利差只比較年利率。</p>' : '<p class="small muted">債券與這筆質押都是美元，利差是年利率相減。</p>'}
      ${warn.map((item) => `<div class="banner banner-alert">${esc(item.bond.name)} 到期 ${shortDate(item.bond.maturity)}，貸款本金 ${shortDate(loan.endDate)} 就到期，早了 ${item.gapDays} 天。屆時要轉貸、賣債或自備資金。</div>`).join('')}
      ${bonds.map((bond) => {
        const one = spreadMetrics(bond, loan.annualRate, today, data.settings.usdTwd);
        return `<div class="acct"><span class="grow">${esc(bond.name)}<div class="small muted">單券攤銷後利差 ${rateText(one.spreadAfterAmort * 100)}</div></span></div>`;
      }).join('')}
    </div>`;
  }).join('');
  const loose = data.bonds.filter((bond) => !bond.pledgeLoanId).map(bondCard).join('');
  return `${backBtn('#/invest')}<h1 style="margin:12px 0">實質利差</h1>${cards || '<p class="muted">尚未建立債券質押貸款。</p>'}${loose ? `<h2>未質押</h2>${loose}` : ''}`;
}

function loanProgress(loan) {
  const base = Number(loan.originalPrincipal) || Number(loan.principal) || 1;
  const paid = Math.max(0, base - Number(loan.principal));
  return Math.max(0, Math.min(1, paid / base));
}

function loanScreen() {
  return `
    ${backBtn('#/overview')}
    <div class="title-row"><h1>貸款</h1><a class="pill" href="#/loan-form/new">新增</a></div>
    ${data.loans.map((loan) => {
      const ratio = loanProgress(loan);
      const preview = loan.nextDue ? previewInstallment(loan, TAIWAN_HOLIDAYS) : null;
      return `<a class="card" href="#/loan/${loan.id}">
        <div class="split"><b>${esc(loan.name)}</b><span class="tag">${collateralName(loan.collateral)}</span></div>
        <div class="hero-num num" style="font-size:28px">${m(loan.principal, loan.currency)}</div>
        <div class="small muted">剩餘本金・已還 ${Math.round(ratio * 100)}%</div>
        <div class="track" style="margin:8px 0"><span style="width:${Math.round(ratio * 100)}%"></span></div>
        <div class="small muted">已繳 ${loan.paidPeriods || 0} / ${loan.totalPeriods || '—'} 期・${REPAY[loan.repayment] || ''}・${rateText(loan.annualRate)}</div>
        <div class="small muted">${preview ? `下次 ${shortDate(loan.nextDue)}${preview.rolled ? `，順延至 ${shortDate(preview.payDate)}` : ''}` : ''}</div>
      </a>`;
    }).join('') || '<p class="muted">尚無貸款。</p>'}
    <div class="links"><a href="#/pledge">維持率</a><a href="#/timeline">時程</a><a href="#/help">欄位說明</a></div>`;
}

function loanDetail(route) {
  const loan = findLoan(data, route.id);
  if (!loan) return `<p>找不到貸款。</p>`;
  const ratio = loanProgress(loan);
  const preview = loan.nextDue ? previewInstallment(loan, TAIWAN_HOLIDAYS) : null;
  const lastRate = (loan.rateHistory || []).slice().sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  const room = loan.collateral === 'revolving' ? Math.max(0, (loan.creditLimit || 0) - loan.principal) : 0;
  return `
    ${backBtn('#/loans')}
    <div class="title-row"><h1>${esc(loan.name)}</h1><a class="pill" href="#/loan-form/${loan.id}">編輯</a></div>
    <div class="card">
      <div class="muted">${collateralName(loan.collateral)}・${esc(loan.lender || '')}${loan.broker ? `・${esc(loan.broker)}` : ''}</div>
      <div class="hero-num num">${m(loan.principal, loan.currency)}</div>
      <div class="track"><span style="width:${Math.round(ratio * 100)}%"></span></div>
      <div class="meta">
        <div><span>已還比例</span><b>${Math.round(ratio * 100)}%</b></div>
        <div><span>已繳期數</span><b>${loan.paidPeriods || 0} / ${loan.totalPeriods || '—'}</b></div>
        <div><span>年利率</span><b>${rateText(loan.annualRate)}</b></div>
        <div><span>上次調整</span><b>${lastRate ? shortDate(lastRate.date) : '—'}</b></div>
        <div><span>計息</span><b>${METHOD[loan.method] || ''}</b></div>
        <div><span>還款方式</span><b>${REPAY[loan.repayment] || ''}</b></div>
        <div><span>下次繳款日</span><b>${loan.nextDue ? shortDate(loan.nextDue) : '—'}</b></div>
        <div><span>入帳日</span><b>${preview ? shortDate(preview.payDate) : '—'}</b></div>
        <div><span>寬限到</span><b>${loan.graceEnd ? shortDate(loan.graceEnd) : '無'}</b></div>
        <div><span>本金到期</span><b>${loan.endDate ? shortDate(loan.endDate) : '未訂'}</b></div>
      </div>
      ${preview?.rolled ? `<div class="banner banner-info">原繳款日 ${shortDate(preview.dueDate)} 遇週末或假日，預設入帳日順延到 ${shortDate(preview.payDate)}。</div>` : ''}
      ${preview?.inGrace ? `<div class="banner banner-warn">這一期還在寬限期，預填只繳利息 ${m(preview.interest, loan.currency)}。</div>` : ''}
      ${loan.collateral === 'revolving' ? `<p>額度 ${m(loan.creditLimit, loan.currency)}，可用 ${m(room, loan.currency)}</p><a class="btn btn-line" href="#/draw/${loan.id}">動用額度</a>` : ''}
      <div class="btn-row" style="margin-top:12px">
        <a class="btn btn-navy" href="#/pay/${loan.id}">繳貸款</a>
        <a class="btn btn-line" href="#/interest/${loan.id}">繳利息</a>
      </div>
    </div>
    <div class="card">
      <h2>利率歷史</h2>
      ${(loan.rateHistory || []).slice().sort((a, b) => (a.date < b.date ? 1 : -1)).map((row) => `<div class="acct"><span class="grow">${shortDate(row.date)}</span><b>${rateText(row.rate)}</b></div>`).join('') || '<p class="muted">尚無調整紀錄。</p>'}
      <form id="rate-form" data-id="${esc(loan.id)}">
        <label class="field">生效日<input type="date" name="date" required value="${todayISO()}"></label>
        <label class="field">新年利率 %<input name="rate" inputmode="decimal" required value="${esc(String(loan.annualRate))}"></label>
        <button class="btn btn-line" type="submit">加入利率調整</button>
      </form>
    </div>`;
}

function loanForm(route) {
  const existing = findLoan(data, route.id);
  const loan = existing || {
    id: '', name: '', collateral: 'mortgage', lender: '', broker: '', currency: 'TWD',
    originalPrincipal: '', principal: '', annualRate: 2, contractRate: 2, method: 'div12',
    repayment: 'equalPayment', startDate: todayISO(), endDate: '', graceEnd: '',
    nextDue: todayISO(), prevDue: addMonths(todayISO(), -1), totalPeriods: 240, paidPeriods: 0,
    debitAccountId: data.accounts.find((account) => account.currency === 'TWD')?.id || '', creditLimit: ''
  };
  const panel = (id, html) => `<div data-panel="${id}" ${loan.collateral === id ? '' : 'hidden'}>${html}</div>`;
  return `
    ${backBtn(loan.id ? `#/loan/${loan.id}` : '#/loans')}
    <h1 style="margin:12px 0">${loan.id ? '編輯貸款' : '新增貸款'}</h1>
    <form id="loan-form" data-id="${esc(loan.id)}" class="card">
      <label class="field">名稱<input name="name" required value="${esc(loan.name)}"></label>
      <label class="field">擔保類型<select name="collateral">${COLLATERALS.map((item) => `<option value="${item.id}" ${loan.collateral === item.id ? 'selected' : ''}>${item.name}</option>`).join('')}</select></label>
      <label class="field">貸款機構<input name="lender" value="${esc(loan.lender || '')}"></label>
      ${panel('stockPledge', `<label class="field">券商（維持率依這個名稱對持股）<input name="broker" value="${esc(loan.broker || '')}"></label>`)}
      <label class="field">幣別<select name="currency">${['TWD', 'USD', 'CNY'].map((ccy) => `<option ${loan.currency === ccy ? 'selected' : ''}>${ccy}</option>`).join('')}</select></label>
      ${panel('revolving', `<label class="field">循環額度<input name="creditLimit" inputmode="decimal" value="${esc(String(loan.creditLimit || ''))}"></label>`)}
      <label class="field">原始本金<input name="originalPrincipal" inputmode="decimal" required value="${esc(String(loan.originalPrincipal))}"></label>
      <label class="field">剩餘本金<input name="principal" inputmode="decimal" required value="${esc(String(loan.principal))}"></label>
      <label class="field">目前年利率 %<input name="annualRate" inputmode="decimal" required value="${esc(String(loan.annualRate))}"></label>
      <label class="field">初貸利率 %（合約月付用目前剩餘本金重算，此欄供紀錄）<input name="contractRate" inputmode="decimal" value="${esc(String(loan.contractRate || loan.annualRate))}"></label>
      <label class="field">計息<select name="method"><option value="div12" ${loan.method === 'div12' ? 'selected' : ''}>年利率 ÷ 12</option><option value="actual365" ${loan.method === 'actual365' ? 'selected' : ''}>Actual/365</option></select></label>
      <label class="field">還款方式<select name="repayment"><option value="equalPayment" ${loan.repayment === 'equalPayment' ? 'selected' : ''}>本息平均</option><option value="equalPrincipal" ${loan.repayment === 'equalPrincipal' ? 'selected' : ''}>本金平均</option><option value="interestOnly" ${loan.repayment === 'interestOnly' ? 'selected' : ''}>只繳息</option></select></label>
      <label class="field">總期數<input name="totalPeriods" inputmode="numeric" value="${esc(String(loan.totalPeriods || ''))}"></label>
      <label class="field">已繳期數<input name="paidPeriods" inputmode="numeric" value="${esc(String(loan.paidPeriods || 0))}"></label>
      <label class="field">起始日<input type="date" name="startDate" value="${esc(loan.startDate || '')}"></label>
      <label class="field">本金到期日<input type="date" name="endDate" value="${esc(loan.endDate || '')}"></label>
      <label class="field">寬限期結束（空白表示沒有）<input type="date" name="graceEnd" value="${esc(loan.graceEnd || '')}"></label>
      <label class="field">下次繳款日<input type="date" name="nextDue" value="${esc(loan.nextDue || '')}"></label>
      <label class="field">上一繳款日<input type="date" name="prevDue" value="${esc(loan.prevDue || '')}"></label>
      <label class="field">預設扣款帳戶<select name="debitAccountId">${accountOptions(loan.debitAccountId)}</select></label>
      <p class="small muted">繳款時仍可改扣款帳戶。預填金額用剩餘本金、剩餘期數與目前利率重算。</p>
      <p id="form-error" class="error"></p>
      <button class="btn btn-navy" type="submit">儲存貸款</button>
      ${loan.id ? `<button class="btn btn-danger" type="button" data-act="ask-delete" data-kind="loan" data-id="${esc(loan.id)}">刪除貸款</button>` : ''}
    </form>`;
}

function loanPicker(kind) {
  const title = kind === 'interest' ? '選擇要繳利息的貸款' : '選擇要繳款的貸款';
  const hash = kind === 'interest' ? '#/interest/' : '#/pay/';
  return `${backBtn('#/loans')}<h1 style="margin:12px 0">${title}</h1>${data.loans.map((loan) => `<a class="card" href="${hash}${loan.id}"><b>${esc(loan.name)}</b><div class="small muted">${collateralName(loan.collateral)}・剩餘 ${m(loan.principal, loan.currency)}・下次 ${loan.nextDue ? shortDate(loan.nextDue) : '未訂'}</div></a>`).join('')}`;
}

function payScreen(route, kind) {
  const loan = findLoan(data, route.id);
  if (!loan) return loanPicker(kind);
  if (!loan.nextDue) return `<p>請先在貸款資料填下次繳款日。</p>`;
  const preview = previewInstallment(loan, TAIWAN_HOLIDAYS);
  const ccy = loan.currency;
  const interest = roundCcy(preview.interest, ccy);
  const principal = kind === 'interest' ? 0 : roundCcy(preview.principal, ccy);
  const total = roundCcy(interest + principal, ccy);
  return `
    ${backBtn(`#/loan/${loan.id}`)}
    <h1 style="margin:12px 0">${kind === 'interest' ? '繳利息' : '繳貸款'}・${esc(loan.name)}</h1>
    <form id="pay-form" data-loan="${esc(loan.id)}" data-kind="${kind}" class="card">
      ${preview.rolled ? `<div class="banner banner-info">原繳款日 ${shortDate(preview.dueDate)} 是週末或假日，已順延到 ${shortDate(preview.payDate)}。日期仍可改。</div>` : ''}
      ${preview.inGrace ? '<div class="banner banner-warn">寬限期內預填本金為 0。若銀行已開始攤還，直接改金額即可。</div>' : ''}
      <p class="small muted">${METHOD[loan.method]}・${preview.repayment === 'interestOnly' ? '只繳息' : REPAY[preview.repayment]}・計息 ${preview.days} 天・利率 ${rateText(preview.rate)}</p>
      <label class="field">扣款帳戶<select name="accountId">${accountOptions(loan.debitAccountId, ccy)}</select></label>
      <label class="field">入帳日<input type="date" name="date" value="${esc(preview.payDate)}"></label>
      <label class="field">總額<input name="amount" inputmode="decimal" value="${fieldAmount(total, ccy)}"></label>
      <label class="field">利息<input name="interest" inputmode="decimal" value="${fieldAmount(interest, ccy)}"></label>
      <label class="field">本金<input name="principal" inputmode="decimal" value="${fieldAmount(principal, ccy)}"></label>
      <label class="field">備註<input name="note" value="${esc(loan.name)}${kind === 'interest' ? ' 繳利息' : ' 繳貸款'}"></label>
      <label class="check"><input type="checkbox" name="counts" checked> 計入已繳期數</label>
      <label class="check"><input type="checkbox" name="advance" checked> 下次繳款日往後一個月</label>
      <p id="form-error" class="error"></p>
      <button class="btn btn-navy" type="submit">記入並減少本金</button>
      <button class="btn btn-line" type="button" data-act="pay-recalc">重新試算</button>
    </form>`;
}

function drawScreen(route) {
  const loan = findLoan(data, route.id);
  if (!loan) return loanPicker('loan');
  const room = Math.max(0, (loan.creditLimit || 0) - loan.principal);
  return `
    ${backBtn(`#/loan/${loan.id}`)}
    <h1 style="margin:12px 0">動用額度</h1>
    <form id="draw-form" data-loan="${esc(loan.id)}" class="card">
      <p>可用 ${m(room, loan.currency)}，已動用 ${m(loan.principal, loan.currency)}</p>
      <label class="field">入帳帳戶<select name="accountId">${accountOptions(loan.debitAccountId, loan.currency)}</select></label>
      <label class="field">金額<input name="amount" inputmode="decimal" required></label>
      <label class="field">日期<input type="date" name="date" value="${todayISO()}"></label>
      <label class="field">備註<input name="note" value="${esc(loan.name)} 動用"></label>
      <p id="form-error" class="error"></p>
      <button class="btn btn-navy" type="submit">動用</button>
    </form>`;
}

function pledgeScreen() {
  const rows = pledgeStatus(data);
  return `
    ${backBtn('#/overview')}
    <h1 style="margin:12px 0">股票質押維持率</h1>
    <p class="small muted">維持率 = 擔保市值 ÷ 借款本金。低於 166% 要補擔保或還本金；140% 以下視為接近 130% 追繳線。</p>
    ${rows.map((row) => `<div class="card">
      <div class="split"><h2>${esc(row.broker)}</h2><span class="tag tag-${row.level}">${row.level === 'alert' ? '危險' : row.level === 'warn' ? '注意' : '安全'}</span></div>
      <div class="hero-num num">${Number.isFinite(row.ratioPct) ? `${row.ratioPct.toFixed(1)}%` : '—'}</div>
      <div class="meta">
        <div><span>擔保市值</span><b class="num">${m(row.collateral)}</b></div>
        <div><span>借款本金</span><b class="num">${m(row.principal)}</b></div>
        <div><span>${row.additionalBorrow > 0 ? '約尚可再借' : '回到 166% 可借上限'}</span><b class="num">${m(row.level === 'ok' ? row.additionalBorrow : row.maxBorrow)}</b></div>
        <div><span>需補擔保市值</span><b class="num">${m(row.topUpCollateral)}</b></div>
        <div><span>或償還本金</span><b class="num">${m(row.repayPrincipal)}</b></div>
      </div>
      <div class="track" style="margin-top:10px"><span style="width:${Math.max(0, Math.min(100, row.ratioPct / 2))}%;background:${row.level === 'alert' ? '#d4534a' : row.level === 'warn' ? '#c6a15b' : '#2f7d5b'}"></span></div>
      <p class="small muted">持股：${row.holdings.map((item) => esc(item.name)).join('、') || '尚未指定'}</p>
    </div>`).join('') || '<p class="muted">沒有股票質押貸款。新增貸款時選「股票質押」，並讓持股的券商名稱一致。</p>'}`;
}

function incomeMonthly(type) {
  return (data.incomes || []).filter((item) => item.type === type && item.enabled !== false).reduce((sum, item) => sum + (Number(item.monthly) || 0), 0);
}

function cashRows() {
  const coupons = data.bonds.reduce((sum, bond) => sum + bondMetrics(bond, todayISO(), data.settings.usdTwd).annualCouponTwd, 0) / 12;
  const incomes = [
    { key: 'salary', monthly: incomeMonthly('salary'), enabled: ui.toggles.salary },
    { key: 'dividend', monthly: incomeMonthly('dividend'), enabled: ui.toggles.dividend },
    { key: 'rent', monthly: incomeMonthly('rent'), enabled: ui.toggles.rent },
    { key: 'coupon', monthly: coupons, enabled: ui.toggles.coupon }
  ];
  const loans = data.loans.map((loan) => ({
    ...loan,
    toTwd: loan.currency === 'USD' ? data.settings.usdTwd : loan.currency === 'CNY' ? data.settings.cnyTwd : 1
  }));
  const loanRows = projectMonths(loans, todayISO().slice(0, 7), 36);
  return { rows: projectCashflow({ loanRows, incomes }), coupons };
}

function cashflowScreen() {
  const { rows, coupons } = cashRows();
  const labels = [
    ['salary', '薪資'],
    ['dividend', '股息'],
    ['rent', '租金'],
    ['coupon', '債息']
  ];
  const sum = (key) => rows.reduce((total, row) => total + row[key], 0);
  return `
    ${backBtn('#/overview')}
    <h1 style="margin:12px 0">36 個月現金流</h1>
    <p class="small muted">每月收入減去預計貸款支出。只繳息的貸款在到期當月計入剩餘本金，所以線圖會有高峰。債息用目前匯率把年票息平均到每個月。</p>
    <div class="chips">${labels.map(([key, name]) => `<button class="chip ${ui.toggles[key] ? 'on' : ''}" data-act="toggle-income" data-key="${key}">${name}</button>`).join('')}</div>
    <div class="card">
      ${lineChart([
        { color: '#1B3348', values: rows.map((row) => row.netWith) },
        { color: '#C6A15B', values: rows.map((row) => row.netWithout) }
      ])}
      <p class="small"><i class="swatch" style="background:#1B3348"></i> 含債息　<i class="swatch" style="background:#C6A15B"></i> 不含債息</p>
      <div class="meta">
        <div><span>第 1 個月淨額</span><b class="num">${m(rows[0]?.netWith || 0)}</b></div>
        <div><span>不含債息</span><b class="num">${m(rows[0]?.netWithout || 0)}</b></div>
        <div><span>36 個月合計</span><b class="num">${m(sum('netWith'))}</b></div>
        <div><span>不含債息合計</span><b class="num">${m(sum('netWithout'))}</b></div>
        <div><span>每月債息</span><b class="num">${m(coupons)}</b></div>
        <div><span>第 1 個月貸款</span><b class="num">${m(rows[0]?.totalTwd || 0)}</b></div>
      </div>
    </div>
    <form id="income-form" class="card">
      <h2>每月收入假設</h2>
      ${(data.incomes || []).map((item) => `<div class="acct"><span class="grow">${esc(item.name)}<div class="small muted">${esc(INCOME_NAME[item.type] || item.type)}</div></span><b class="num">${m(item.monthly)}</b><button type="button" data-act="ask-delete" data-kind="income" data-id="${esc(item.id)}">刪</button></div>`).join('') || '<p class="muted">尚未設定。債息由債券自動計算。</p>'}
      <label class="field">名稱<input name="name" required placeholder="示範薪資"></label>
      <label class="field">類型<select name="type"><option value="salary">薪資</option><option value="dividend">股息</option><option value="rent">租金</option><option value="other">其他</option></select></label>
      <label class="field">每月金額 TWD<input name="monthly" inputmode="decimal" required></label>
      <button class="btn btn-navy" type="submit">加入</button>
    </form>`;
}

function timelineScreen() {
  const today = todayISO();
  const events = [];
  for (const loan of data.loans) {
    if (loan.graceEnd && loan.graceEnd >= today) {
      const grace = graceComparison(loan);
      events.push({
        date: loan.graceEnd,
        title: `${loan.name} 寬限期結束`,
        text: `結束前每月約 ${money(grace.before, loan.currency, hide())}，之後約 ${money(grace.after, loan.currency, hide())}。`
      });
    }
    if (loan.endDate && loan.endDate >= today) {
      const bonds = data.bonds.filter((bond) => bond.pledgeLoanId === loan.id && maturityGap(loan.endDate, bond.maturity).loanEndsFirst);
      events.push({
        date: loan.endDate,
        title: `${loan.name} 到期還本`,
        text: `剩餘本金 ${money(loan.principal, loan.currency, hide())}。${bonds.length ? `早於 ${bonds.map((bond) => bond.name).join('、')} 到期。` : ''}`
      });
    }
    if (loan.nextDue && loan.nextDue >= today && loan.nextDue <= addDays(today, 90)) {
      const preview = previewInstallment(loan, TAIWAN_HOLIDAYS);
      events.push({
        date: preview.payDate,
        title: `${loan.name} 下次繳款`,
        text: `${money(roundCcy(preview.payment, loan.currency), loan.currency, hide())}${preview.rolled ? `（自 ${shortDate(preview.dueDate)} 順延）` : ''}`
      });
    }
  }
  for (const bond of data.bonds) {
    if (bond.maturity >= today) {
      events.push({ date: bond.maturity, title: `${bond.name} 到期`, text: `面額 ${money(bond.face, 'USD', hide())}` });
    }
  }
  events.sort((a, b) => (a.date < b.date ? -1 : 1));
  return `
    ${backBtn('#/overview')}
    <h1 style="margin:12px 0">未來時程</h1>
    ${events.map((event) => `<div class="card"><div class="split"><b>${esc(event.title)}</b><span class="muted">${countdown(event.date, today)}</span></div><div class="small muted">${shortDate(event.date)}</div><p>${esc(event.text)}</p></div>`).join('') || '<p class="muted">沒有即將到來的事件。</p>'}`;
}

function helpScreen() {
  const sections = [
    ['資料存在哪裡', '帳本、持倉、貸款與 PIN 雜湊只寫在這台瀏覽器的 localStorage，不上傳。清除瀏覽器資料或換裝置就會消失，請用設定裡的 JSON 備份。此公開網站內建的數字全部標成示範資料。'],
    ['隱藏金額', '總覽右上角可把金額顯示成 ****。比例與維持率仍看得到，方便確認有沒有低於門檻。'],
    ['記帳', '支出、收入、轉帳、換匯、餘額調整共用一個數字鍵。分類有兩層，例如飲食底下的早餐、午餐。帳戶是美元或人民幣時，金額就用該幣別。換匯會同時減轉出帳戶、加轉入帳戶。'],
    ['貸款欄位', '剩餘本金是尚未償還的金額。已還比例用原始本金減剩餘本金。已繳期數在每次勾選「計入已繳期數」時加一。下次繳款日是合約日；若落在週末或內建假日，繳款畫面會把入帳日順延到下一個營業日，仍可手改。'],
    ['計息', '年利率 ÷ 12：利息 = 剩餘本金 × 年利率 ÷ 12。Actual/365：利息 = 剩餘本金 × 年利率 × 實際天數 ÷ 365。天數為上一繳款日到這次合約繳款日。'],
    ['還款方式', '本息平均用年金公式，以剩餘本金、剩餘期數與目前年利率重算固定月付，利息先扣、差額當本金。本金平均每期本金約為原始本金除以總期數。只繳息的本金預填 0。三個金額都可以改成銀行實際扣款，儲存後本金減少「本金」那一欄。'],
    ['寬限期', '寬限結束日以前，預填只繳利息。時程頁會列出寬限結束，並比較結束前與結束後的每月金額。'],
    ['利率歷史', '每一筆調整都留著生效日。試算使用繳款日當天已生效的利率。'],
    ['擔保類型', '房貸、信貸、循環型額度、股票質押、債券質押、車貸。循環額度可隨時動用，可用額度 = 額度減已動用。'],
    ['股票質押', '維持率 = 同一券商名稱下的持股市值 ÷ 借款本金。低於 166% 顯示注意，並計算要補多少市值或還多少本金才回到 166%。140% 以下用紅色，表示接近 130% 的常見追繳參考。'],
    ['債券', '成本 = 面額 × 購買價 ÷ 100。購買溢價 = 成本 − 面額。每年攤銷 = 溢價 ÷（購買日到到期日的年數）。成本票息 = 年票息 ÷ 成本。攤銷後收益 =（年票息 − 每年攤銷）÷ 成本。折價買進時攤銷為負，收益會高於成本票息。匯兌損益 = 目前市值（美元）×（目前匯率 − 購買匯率）。'],
    ['實質利差', '實質利差 = 攤銷後收益 − 質押貸款年利率。另外也列出還沒攤銷的成本票息利差。若貸款本金到期早於債券到期，會出現警告。'],
    ['36 個月現金流', '收入可分別開關薪資、股息、租金、債息。貸款支出含寬限前後的變化；只繳息貸款在到期當月把剩餘本金算進去。兩條線分別是含債息與不含債息的淨額。'],
    ['假日', '週六、週日，以及元旦、和平紀念日、兒童節、勞動節、國慶日會順延。農曆春節等請對照當年行事曆，必要時手動改入帳日。']
  ];
  return `${backBtn('#/settings')}<h1 style="margin:12px 0">說明</h1><div class="card">${sections.map(([title, body]) => `<details><summary>${title}</summary><p>${body}</p></details>`).join('')}</div>`;
}

function settingsScreen() {
  return `
    <div class="title-row"><h1>設定</h1></div>
    <div class="card">
      <p>${data.demo ? '現在載入的是虛構示範資料，不是真實財務。' : '目前沒有載入示範資料。'}</p>
      <button class="btn btn-line" data-act="toggle-hide">${hide() ? '顯示金額' : '隱藏全部金額'}</button>
      <a class="btn btn-line" href="#/help" style="display:block;text-align:center;margin-top:8px;text-decoration:none">貸款與利息說明</a>
      <a class="btn btn-line" href="#/accounts" style="display:block;text-align:center;margin-top:8px;text-decoration:none">帳戶</a>
    </div>
    <form id="fx-form" class="card">
      <h2>匯率</h2>
      <label class="field">美元 / 台幣<input name="usdTwd" inputmode="decimal" value="${esc(String(data.settings.usdTwd))}"></label>
      <label class="field">人民幣 / 台幣<input name="cnyTwd" inputmode="decimal" value="${esc(String(data.settings.cnyTwd))}"></label>
      <button class="btn btn-navy" type="submit">儲存</button>
    </form>
    <div class="card">
      <h2>螢幕鎖</h2>
      <p class="small muted">${data.settings.pinHash ? '已設定 4 位數 PIN。雜湊存在這台裝置。' : '尚未設定。設定後，下次開啟要輸入 PIN。'}</p>
      <a class="btn btn-navy" href="#/pin-set" style="display:block;text-align:center;text-decoration:none">${data.settings.pinHash ? '更換 PIN' : '設定 PIN'}</a>
      ${data.settings.pinHash ? '<button class="btn btn-danger" data-act="ask-delete" data-kind="pin" data-id="pin">移除 PIN</button>' : ''}
    </div>
    <div class="card">
      <h2>備份</h2>
      <p class="small muted">匯出 JSON 存在你自己的檔案裡。匯入會覆蓋這台裝置目前的資料。</p>
      <button class="btn btn-navy" data-act="export">匯出備份</button>
      <label class="btn btn-line" style="display:block;text-align:center;margin-top:8px">匯入備份<input id="import-file" type="file" accept="application/json" hidden></label>
      <p id="form-error" class="error"></p>
    </div>
    <div class="card">
      <h2>示範資料</h2>
      <button class="btn btn-danger" data-act="ask-delete" data-kind="demo" data-id="clear">清除示範資料</button>
      <button class="btn btn-line" data-act="ask-delete" data-kind="loaddemo" data-id="load">重新載入示範資料</button>
    </div>`;
}

function accountScreen() {
  return `${backBtn('#/settings')}<div class="title-row"><h1>帳戶</h1><a class="pill" href="#/account-form/new">新增</a></div>
    ${data.accounts.map((account) => `<a class="card" href="#/account-form/${account.id}"><div class="split"><b>${esc(account.name)}</b><span>${account.currency}</span></div><div class="num">${m(account.balance, account.currency)}</div></a>`).join('')}`;
}

function accountForm(route) {
  const account = findAccount(data, route.id) || { id: '', name: '', type: 'bank', currency: 'TWD', balance: 0 };
  return `${backBtn('#/accounts')}<h1 style="margin:12px 0">${account.id ? '編輯帳戶' : '新增帳戶'}</h1>
    <form id="account-form" data-id="${esc(account.id)}" class="card">
      <label class="field">名稱<input name="name" required value="${esc(account.name)}"></label>
      <label class="field">類型<select name="type">${[['bank', '銀行'], ['invest', '投資'], ['cash', '現金'], ['ewallet', '行動支付'], ['credit', '信用卡']].map(([id, name]) => `<option value="${id}" ${account.type === id ? 'selected' : ''}>${name}</option>`).join('')}</select></label>
      <label class="field">幣別<select name="currency">${['TWD', 'USD', 'CNY'].map((ccy) => `<option ${account.currency === ccy ? 'selected' : ''}>${ccy}</option>`).join('')}</select></label>
      ${account.id ? `<p class="small muted">目前餘額 ${m(account.balance, account.currency)}。若要改餘額，請用記帳的餘額調整。</p>` : '<label class="field">起始餘額<input name="balance" inputmode="decimal" value="0"></label>'}
      <p id="form-error" class="error"></p>
      <button class="btn btn-navy" type="submit">儲存</button>
      ${account.id ? `<button class="btn btn-danger" type="button" data-act="ask-delete" data-kind="account" data-id="${esc(account.id)}">刪除</button>` : ''}
    </form>`;
}

function dots(count) {
  return `<div class="dots">${[0, 1, 2, 3].map((index) => `<i class="${index < count ? 'on' : ''}"></i>`).join('')}</div>`;
}

function lockScreen() {
  return `<div class="lock"><div class="privacy" style="color:rgba(255,255,255,.7)">只存在這台裝置</div><h1 style="margin-top:28px">輸入 PIN</h1>${dots(ui.pin.length)}<p>${esc(ui.pinError)}</p><div class="keypad">${pinKeys()}</div></div>`;
}

function pinSetScreen() {
  const title = ui.pinStage === 'second' ? '再輸入一次' : '設定 4 位數 PIN';
  return `<div class="lock">${backBtn('#/settings')}<h1>${title}</h1>${dots(ui.pin.length)}<p>${esc(ui.pinError)}</p><div class="keypad">${pinKeys()}</div></div>`;
}

function pinKeys() {
  return ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '刪']
    .map((key) => key ? `<button type="button" class="key" data-act="pin-key" data-key="${key === '刪' ? 'bs' : key}">${key}</button>` : '<span></span>')
    .join('');
}

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`family-finance:${text}`));
  return [...new Uint8Array(buf)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function onClick(event) {
  const node = event.target.closest('[data-act]');
  if (!node) return;
  const act = node.dataset.act;
  if (act === 'toggle-hide') {
    data.settings.hideAmounts = !data.settings.hideAmounts;
    persist();
    render();
  } else if (act === 'slice') {
    ui.slice = ui.slice === node.dataset.slice ? '' : node.dataset.slice;
    ui.expanded[node.dataset.slice] = true;
    render();
  } else if (act === 'expand') {
    ui.expanded[node.dataset.id] = !ui.expanded[node.dataset.id];
    render();
  } else if (act === 'go-loans') {
    location.hash = '#/loans';
  } else if (act === 'month') {
    const route = routeOf();
    const next = addMonths(`${monthOf(route)}-01`, Number(node.dataset.dir)).slice(0, 7);
    ui.month = next;
    if (route.screen === 'ledger' || route.screen === 'report') location.hash = `#/${route.screen}/${next}`;
    else render();
  } else if (act === 'filter-type') {
    ui.typeFilter = node.dataset.id;
    render();
  } else if (act === 'open-entry') {
    ui.entry = null;
    ensureEntry();
    if (location.hash === '#/entry') render();
    else location.hash = '#/entry';
  } else if (act === 'go') {
    location.hash = node.dataset.href;
  } else if (act === 'entry-type') {
    captureEntry();
    ui.entry.type = node.dataset.type;
    ui.entry.categoryId = '';
    ui.entry.parentId = node.dataset.type === 'income' ? 'i-salary' : 'p-food';
    if (node.dataset.type === 'income') ui.entry.categoryId = 'i-salary';
    render();
  } else if (act === 'entry-parent') {
    captureEntry();
    ui.entry.parentId = node.dataset.id;
    const kids = data.categories.filter((item) => item.parentId === node.dataset.id);
    ui.entry.categoryId = kids.length ? '' : node.dataset.id;
    render();
  } else if (act === 'entry-cat') {
    captureEntry();
    ui.entry.categoryId = node.dataset.id;
    render();
  } else if (act === 'key') {
    pressKey(node.dataset.key);
  } else if (act === 'back') {
    location.hash = node.dataset.fallback || '#/overview';
  } else if (act === 'txn-type') {
    const txn = data.txns.find((item) => item.id === routeOf().id);
    if (!txn) return;
    const nextType = node.dataset.type;
    const patch = { type: nextType };
    if (nextType === 'income' && !data.categories.some((item) => item.id === txn.categoryId && item.kind === 'income')) patch.categoryId = 'i-other';
    if (nextType === 'expense' && !data.categories.some((item) => item.id === txn.categoryId && item.kind === 'expense')) patch.categoryId = 'c-food-other';
    updateTxn(data, txn.id, patch);
    persist();
    render();
  } else if (act === 'ask-delete') {
    const messages = {
      txn: '刪除這筆紀錄？相關餘額與貸款本金會一起調回來。',
      holding: '刪除這筆持股？',
      bond: '刪除這檔債券？',
      loan: '刪除這筆貸款？已記入的繳款紀錄會留在帳本。',
      account: '刪除這個帳戶？',
      income: '刪除這筆收入假設？',
      pin: '移除 PIN？',
      demo: '清除這台裝置上的資料，並回到空白帳本？示範數字會消失。',
      loaddemo: '重新載入虛構示範資料？這會覆蓋目前帳本。'
    };
    ui.modal = { text: messages[node.dataset.kind] || '確定？', confirm: node.dataset.kind === 'loaddemo' ? '載入' : '清除', kind: node.dataset.kind, id: node.dataset.id };
    render();
  } else if (act === 'modal-cancel') {
    ui.modal = null;
    render();
  } else if (act === 'modal-ok') {
    confirmModal();
  } else if (act === 'invest-mode') {
    ui.investMode = node.dataset.mode;
    render();
  } else if (act === 'range') {
    ui.range = node.dataset.id;
    render();
  } else if (act === 'toggle-income') {
    ui.toggles[node.dataset.key] = !ui.toggles[node.dataset.key];
    render();
  } else if (act === 'pay-recalc') {
    const form = document.getElementById('pay-form');
    const loan = findLoan(data, form?.dataset.loan);
    if (!loan) return;
    const preview = previewInstallment(loan, TAIWAN_HOLIDAYS);
    const interest = roundCcy(preview.interest, loan.currency);
    const principal = form.dataset.kind === 'interest' ? 0 : roundCcy(preview.principal, loan.currency);
    form.interest.value = fieldAmount(interest, loan.currency);
    form.principal.value = fieldAmount(principal, loan.currency);
    form.amount.value = fieldAmount(roundCcy(interest + principal, loan.currency), loan.currency);
    form.date.value = preview.payDate;
    showError('');
  } else if (act === 'export') {
    exportBackup();
  } else if (act === 'pin-key') {
    onPin(node.dataset.key);
  }
}

function pressKey(key) {
  ensureEntry();
  captureEntry();
  const account = findAccount(data, ui.entry.accountId);
  const digits = (account?.currency || 'TWD') === 'TWD' ? 0 : 2;
  let value = String(ui.entry.amount || '0');
  if (key === 'bs') value = value.length <= 1 ? '0' : value.slice(0, -1);
  else if (key === '.') {
    if (digits === 0 || value.includes('.')) return;
    value += '.';
  } else if (value === '0') value = key;
  else value += key;
  const frac = value.split('.')[1];
  if (frac && frac.length > digits) value = value.slice(0, -1);
  if (value.length > 12) return;
  ui.entry.amount = value;
  const amt = document.getElementById('amt');
  if (amt) amt.textContent = ui.entry.type === 'adjust' ? fieldAmount(num(value), account?.currency || 'TWD') : pretty(value);
  const hint = document.querySelector('#entry-form .small.muted');
  if (hint && ui.entry.type === 'adjust' && account) hint.textContent = `目前 ${money(account.balance, account.currency, hide())}，差額 ${money(num(value) - account.balance, account.currency, hide())}`;
}

function confirmModal() {
  const modal = ui.modal;
  ui.modal = null;
  if (!modal) return;
  if (modal.kind === 'txn') removeTxn(data, modal.id);
  else if (modal.kind === 'holding') data.holdings = data.holdings.filter((item) => item.id !== modal.id);
  else if (modal.kind === 'bond') data.bonds = data.bonds.filter((item) => item.id !== modal.id);
  else if (modal.kind === 'loan') data.loans = data.loans.filter((item) => item.id !== modal.id);
  else if (modal.kind === 'income') data.incomes = data.incomes.filter((item) => item.id !== modal.id);
  else if (modal.kind === 'account') {
    const used = data.txns.some((txn) => txn.accountId === modal.id || txn.toAccountId === modal.id);
    if (used) {
      ui.modal = null;
      persist();
      render();
      toast('這個帳戶已有紀錄，不能刪');
      return;
    }
    data.accounts = data.accounts.filter((item) => item.id !== modal.id);
  } else if (modal.kind === 'pin') {
    data.settings.pinHash = '';
    sessionStorage.removeItem('ff-ok');
  } else if (modal.kind === 'demo') {
    data = createEmptyData();
  } else if (modal.kind === 'loaddemo') {
    data = createDemoData();
    ui.entry = null;
  }
  persist();
  const next = {
    txn: `#/ledger/${ui.month || todayISO().slice(0, 7)}`,
    holding: '#/invest',
    bond: '#/bonds',
    loan: '#/loans',
    account: '#/accounts',
    demo: '#/settings',
    loaddemo: '#/overview',
    pin: '#/settings'
  }[modal.kind];
  toast('已更新');
  if (next && location.hash !== next) location.hash = next;
  else render();
}

function onInput(event) {
  if (event.target.id === 'q') {
    ui.query = event.target.value;
    ui.focus = 'search';
    render();
    return;
  }
  const form = event.target.form;
  if (!form || form.id !== 'pay-form') return;
  const loan = findLoan(data, form.dataset.loan);
  if (!loan) return;
  const interest = num(form.interest.value);
  const principal = num(form.principal.value);
  if (event.target.name === 'amount') form.principal.value = fieldAmount(Math.max(0, num(form.amount.value) - interest), loan.currency);
  else if (event.target.name === 'interest' || event.target.name === 'principal') form.amount.value = fieldAmount(interest + principal, loan.currency);
}

function onChange(event) {
  if (event.target.matches('#entry-form select, #entry-form input')) {
    captureEntry();
    if (event.target.name === 'accountId' || event.target.name === 'toAccountId') {
      ui.entry.rate = '';
      ui.entry.toAmount = '';
      render();
    }
  }
  if (event.target.name === 'collateral' && event.target.form?.id === 'loan-form') {
    const value = event.target.value;
    event.target.form.querySelectorAll('[data-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.panel !== value;
    });
  }
  if (event.target.id === 'import-file' && event.target.files?.[0]) importBackup(event.target.files[0]);
  if (event.target.dataset && event.target.dataset.act === 'filter-account') {
    ui.accountFilter = event.target.value;
    render();
  }
}

function onSubmit(event) {
  event.preventDefault();
  const form = event.target;
  if (form.id === 'entry-form') saveEntry(form);
  else if (form.id === 'txn-form') saveTxn(form);
  else if (form.id === 'pay-form') savePay(form);
  else if (form.id === 'draw-form') saveDraw(form);
  else if (form.id === 'loan-form') saveLoan(form);
  else if (form.id === 'rate-form') saveRate(form);
  else if (form.id === 'bond-form') saveBond(form);
  else if (form.id === 'holding-form') saveHolding(form);
  else if (form.id === 'quote-form') saveQuotes(form);
  else if (form.id === 'fx-form') saveFx(form);
  else if (form.id === 'income-form') saveIncome(form);
  else if (form.id === 'account-form') saveAccount(form);
}

function saveEntry(form) {
  captureEntry();
  const entry = ui.entry;
  const account = findAccount(data, entry.accountId);
  if (!account) return showError('請選擇帳戶');
  const amount = num(entry.amount);
  const txn = {
    id: uid(), type: entry.type, date: entry.date || todayISO(), note: entry.note || '',
    accountId: entry.accountId, currency: account.currency, categoryId: entry.categoryId || '',
    amount, toAccountId: entry.toAccountId || '', toAmount: 0, rate: 0, principalPart: 0
  };
  if (entry.type === 'expense' || entry.type === 'income') {
    if (amount <= 0) return showError('請輸入金額');
    if (!entry.categoryId) return showError('請選擇分類');
  } else if (entry.type === 'transfer') {
    const target = findAccount(data, entry.toAccountId);
    if (!target || target.id === account.id) return showError('請選擇另一個帳戶');
    if (target.currency !== account.currency) return showError('不同幣別請用換匯');
    if (amount <= 0) return showError('請輸入金額');
    txn.toAmount = amount;
  } else if (entry.type === 'fx') {
    const target = findAccount(data, entry.toAccountId);
    if (!target || target.id === account.id) return showError('請選擇轉入帳戶');
    if (target.currency === account.currency) return showError('相同幣別請用轉帳');
    const rate = num(form.rate.value);
    const toAmount = num(form.toAmount.value);
    if (amount <= 0 || rate <= 0 || toAmount <= 0) return showError('請填金額與匯率');
    txn.rate = rate;
    txn.toAmount = toAmount;
  } else if (entry.type === 'adjust') {
    txn.amount = amount - account.balance;
    if (!txn.amount) return showError('餘額沒有改變');
  }
  commitTxn(data, txn);
  persist();
  ui.entry = null;
  toast('已記入帳本');
  location.hash = `#/ledger/${txn.date.slice(0, 7)}`;
}

function saveTxn(form) {
  const id = form.dataset.id;
  const txn = data.txns.find((item) => item.id === id);
  if (!txn) return;
  const patch = {
    amount: num(form.amount.value),
    note: form.note.value,
    date: form.date.value,
    accountId: form.accountId.value
  };
  if (form.categoryId) patch.categoryId = form.categoryId.value;
  if (form.principalPart) patch.principalPart = num(form.principalPart.value);
  if (form.interestPart) patch.interestPart = num(form.interestPart.value);
  const account = findAccount(data, patch.accountId);
  if (account) patch.currency = txn.currency || account.currency;
  updateTxn(data, id, patch);
  persist();
  toast('已儲存');
  location.hash = `#/ledger/${patch.date.slice(0, 7)}`;
}

function savePay(form) {
  const loan = findLoan(data, form.dataset.loan);
  const account = findAccount(data, form.accountId.value);
  if (!loan || !account) return showError('請選擇扣款帳戶');
  if (account.currency !== loan.currency) return showError('扣款帳戶幣別要和貸款相同');
  const amount = num(form.amount.value);
  const interest = num(form.interest.value);
  const principal = num(form.principal.value);
  const tol = loan.currency === 'TWD' ? 1 : 0.05;
  if (amount <= 0) return showError('請輸入金額');
  if (interest < 0 || principal < 0) return showError('金額不能是負的');
  if (Math.abs(amount - (interest + principal)) > tol) return showError('總額要等於利息加本金');
  if (principal - loan.principal > tol) return showError('本金超過剩餘本金');
  commitTxn(data, {
    id: uid(),
    type: form.dataset.kind === 'interest' ? 'interest' : 'loanPay',
    date: form.date.value || todayISO(),
    amount, interestPart: interest, principalPart: principal,
    accountId: account.id, loanId: loan.id, currency: loan.currency,
    categoryId: form.dataset.kind === 'interest' ? 'c-interest' : 'c-loanpay',
    note: form.note.value, countsPeriod: form.counts.checked, advanceDue: form.advance.checked
  });
  persist();
  toast('已記入，本金已更新');
  location.hash = `#/loan/${loan.id}`;
}

function saveDraw(form) {
  const loan = findLoan(data, form.dataset.loan);
  const account = findAccount(data, form.accountId.value);
  const amount = num(form.amount.value);
  if (!loan || !account) return;
  if (account.currency !== loan.currency) return showError('帳戶幣別要和額度相同');
  const room = Math.max(0, (loan.creditLimit || 0) - loan.principal);
  if (amount <= 0) return showError('請輸入金額');
  if (amount - room > (loan.currency === 'TWD' ? 1 : 0.01)) return showError('超過可用額度');
  commitTxn(data, {
    id: uid(), type: 'draw', date: form.date.value || todayISO(), amount,
    accountId: account.id, loanId: loan.id, currency: loan.currency, note: form.note.value,
    categoryId: '', principalPart: 0, countsPeriod: false, advanceDue: false
  });
  persist();
  toast('已動用');
  location.hash = `#/loan/${loan.id}`;
}

function saveLoan(form) {
  const annualRate = num(form.annualRate.value);
  const loan = {
    id: form.dataset.id || uid(),
    name: form.name.value.trim() || '未命名貸款',
    collateral: form.collateral.value,
    lender: form.lender.value.trim(),
    broker: form.broker ? form.broker.value.trim() : '',
    currency: form.currency.value,
    originalPrincipal: num(form.originalPrincipal.value),
    principal: num(form.principal.value),
    annualRate,
    contractRate: num(form.contractRate.value) || annualRate,
    method: form.method.value,
    repayment: form.repayment.value,
    totalPeriods: Math.round(num(form.totalPeriods.value)),
    paidPeriods: Math.round(num(form.paidPeriods.value)),
    startDate: form.startDate.value,
    endDate: form.endDate.value,
    graceEnd: form.graceEnd.value,
    nextDue: form.nextDue.value,
    prevDue: form.prevDue.value,
    debitAccountId: form.debitAccountId.value,
    creditLimit: form.creditLimit ? num(form.creditLimit.value) : 0,
    rateHistory: []
  };
  if (!loan.nextDue) return showError('請填下次繳款日');
  const previous = findLoan(data, loan.id);
  loan.rateHistory = previous?.rateHistory ? previous.rateHistory.map((row) => ({ ...row })) : [];
  const latest = loan.rateHistory.slice().sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  if (!latest) loan.rateHistory.push({ date: loan.startDate || todayISO(), rate: annualRate });
  else if (Number(latest.rate) !== annualRate) loan.rateHistory.push({ date: todayISO(), rate: annualRate });
  if (previous) Object.assign(previous, loan);
  else data.loans.push(loan);
  persist();
  toast('已儲存貸款');
  location.hash = `#/loan/${loan.id}`;
}

function saveRate(form) {
  const loan = findLoan(data, form.dataset.id);
  if (!loan) return;
  const rate = num(form.rate.value);
  loan.rateHistory = loan.rateHistory || [];
  loan.rateHistory.push({ date: form.date.value, rate });
  loan.annualRate = rate;
  persist();
  toast('已加入利率');
  render();
}

function saveBond(form) {
  const bond = {
    id: form.dataset.id || uid(),
    name: form.name.value.trim() || '未命名債券',
    face: num(form.face.value),
    purchasePrice: num(form.purchasePrice.value),
    currentPrice: num(form.currentPrice.value),
    purchaseFx: num(form.purchaseFx.value),
    couponRate: num(form.couponRate.value),
    frequency: Number(form.frequency.value) || 2,
    purchaseDate: form.purchaseDate.value,
    maturity: form.maturity.value,
    pledgeLoanId: form.pledgeLoanId.value
  };
  if (!bond.maturity || !bond.purchaseDate) return showError('請填購買日與到期日');
  if (bond.maturity <= bond.purchaseDate) return showError('到期日要晚於購買日');
  const index = data.bonds.findIndex((item) => item.id === bond.id);
  if (index >= 0) data.bonds[index] = bond;
  else data.bonds.push(bond);
  persist();
  toast('已儲存債券');
  location.hash = '#/bonds';
}

function saveHolding(form) {
  const holding = {
    id: form.dataset.id || uid(),
    name: form.name.value.trim() || '未命名',
    symbol: form.symbol.value.trim(),
    market: form.market.value,
    currency: form.currency.value,
    shares: num(form.shares.value),
    cost: num(form.cost.value),
    price: num(form.price.value),
    pledgeBroker: form.pledgeBroker.value.trim()
  };
  if (holding.shares < 0 || holding.price < 0) return showError('股數與價格不能是負的');
  const index = data.holdings.findIndex((item) => item.id === holding.id);
  if (index >= 0) data.holdings[index] = holding;
  else data.holdings.push(holding);
  touchHistory();
  persist();
  toast('已儲存持股');
  location.hash = '#/invest';
}

function saveQuotes(form) {
  data.holdings.forEach((holding) => {
    const value = form[`p-${holding.id}`];
    if (value) holding.price = num(value.value);
  });
  touchHistory();
  persist();
  toast('報價已更新');
  location.hash = '#/invest';
}

function touchHistory() {
  const mv = Math.round(data.holdings.reduce((sum, holding) => sum + holdingTwd(data, holding), 0));
  const cost = Math.round(data.holdings.reduce((sum, holding) => sum + holdingCostTwd(data, holding), 0));
  const today = todayISO();
  data.priceHistory = data.priceHistory || [];
  const last = data.priceHistory[data.priceHistory.length - 1];
  if (last && last.date === today) { last.mv = mv; last.cost = cost; }
  else data.priceHistory.push({ date: today, mv, cost });
  data.quoteUpdatedAt = today;
}

function saveFx(form) {
  const usd = num(form.usdTwd.value);
  const cny = num(form.cnyTwd.value);
  if (usd <= 0 || cny <= 0) return showError('匯率要大於 0');
  data.settings.usdTwd = usd;
  data.settings.cnyTwd = cny;
  persist();
  toast('匯率已更新');
  render();
}

function saveIncome(form) {
  data.incomes = data.incomes || [];
  data.incomes.push({
    id: uid(), name: form.name.value.trim() || '收入', type: form.type.value,
    monthly: num(form.monthly.value), enabled: true
  });
  persist();
  form.reset();
  render();
}

function saveAccount(form) {
  const id = form.dataset.id;
  if (id) {
    const account = findAccount(data, id);
    if (!account) return;
    account.name = form.name.value.trim() || account.name;
    account.type = form.type.value;
    account.currency = form.currency.value;
  } else {
    data.accounts.push({
      id: uid(), name: form.name.value.trim() || '新帳戶', type: form.type.value,
      currency: form.currency.value, opening: num(form.balance.value), balance: num(form.balance.value)
    });
  }
  persist();
  toast('已儲存帳戶');
  location.hash = '#/accounts';
}

function exportBackup() {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'family-finance-backup.json';
  link.click();
  URL.revokeObjectURL(link.href);
  toast('已下載備份');
}

function importBackup(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const next = JSON.parse(String(reader.result));
      if (!isState(next)) {
        showError('這個檔案不是家計備份');
        return;
      }
      data = next;
      if (!Array.isArray(data.incomes)) data.incomes = [];
      if (!Array.isArray(data.priceHistory)) data.priceHistory = [];
      persist();
      toast('已匯入');
      location.hash = '#/overview';
    } catch (err) {
      showError('檔案讀取失敗');
    }
  };
  reader.readAsText(file);
}

async function onPin(key) {
  ui.pinError = '';
  if (key === 'bs') ui.pin = ui.pin.slice(0, -1);
  else if (ui.pin.length < 4) ui.pin += key;
  if (ui.pin.length < 4) {
    render();
    return;
  }
  const route = routeOf();
  if (route.screen === 'pin-set') {
    if (ui.pinStage !== 'second') {
      ui.pinFirst = ui.pin;
      ui.pin = '';
      ui.pinStage = 'second';
      render();
      return;
    }
    if (ui.pin !== ui.pinFirst) {
      ui.pin = '';
      ui.pinStage = 'first';
      ui.pinFirst = '';
      ui.pinError = '兩次不一樣，請重設';
      render();
      return;
    }
    data.settings.pinHash = await sha256(ui.pin);
    ui.pin = '';
    ui.pinStage = 'first';
    sessionStorage.setItem('ff-ok', '1');
    persist();
    toast('已設定 PIN');
    location.hash = '#/settings';
    return;
  }
  const hash = await sha256(ui.pin);
  if (hash === data.settings.pinHash) {
    sessionStorage.setItem('ff-ok', '1');
    ui.pin = '';
    render();
  } else {
    ui.pin = '';
    ui.pinError = 'PIN 不對';
    render();
  }
}

function init() {
  const stored = load();
  data = isState(stored) ? stored : createDemoData();
  if (!Array.isArray(data.incomes)) data.incomes = [];
  if (!Array.isArray(data.priceHistory)) data.priceHistory = [];
  if (!isState(stored)) persist();
  const app = document.getElementById('app');
  app.addEventListener('click', onClick);
  app.addEventListener('input', onInput);
  app.addEventListener('change', onChange);
  app.addEventListener('submit', onSubmit);
  window.addEventListener('hashchange', render);
  if (!location.hash) location.hash = '#/overview';
  else render();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
}

init();
