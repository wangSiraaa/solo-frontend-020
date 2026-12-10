import {
  BATCH_COUNT, PROC_COUNT, batches, processes,
  SEALED, duplicateName, cellKey, isSealed, findBatch, findProc
} from './data.js';

const STORE_KEY = 'review-vouchers-v1';
const $ = sel => document.querySelector(sel);

const grid = $('#grid'), gridHead = $('#gridHead'), gridBody = $('#gridBody'),
  gridCols = $('#gridCols'), live = $('#live'), voucherPanel = $('#voucherPanel');

// ---- 持久化（凭条）。新用户无任何历史缓存时为空。 ----
function loadVouchers() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || []; }
  catch { return []; }
}
let vouchers = loadVouchers();
const signedKeys = new Set(vouchers.map(v => cellKey(v.batchId, v.procId)));
function saveVouchers() {
  // 新用户无凭条时不落盘，保持无历史缓存的干净状态。
  if (!vouchers.length) {
    localStorage.removeItem(STORE_KEY);
    $('#voucherCount').textContent = '0';
    return;
  }
  localStorage.setItem(STORE_KEY, JSON.stringify(vouchers));
  $('#voucherCount').textContent = vouchers.length;
}

// ---- 选中身份：只认 (batchId, procId) 复合键，与滚动位置/标题折叠/视口尺寸无关。 ----
const selected = { batchId: 1, procId: 1 };

function announce(msg) {
  live.textContent = msg;
  live.classList.add('show');
  clearTimeout(announce._t);
  announce._t = setTimeout(() => live.classList.remove('show'), 2200);
}

// ---- 一次性构建宽表（60 行 × 48 列 = 2880 个单元）。 ----
function buildGrid() {
  let cols = '<col class="batch-col">';
  let head = '<tr><th class="sticky" scope="col">批号</th>';
  processes.forEach(p => {
    cols += '<col class="proc-col">';
    head += '<th scope="col" title="' + p.code + ' ' + p.name + '">'
      + '<span class="code">' + p.code + '</span>'
      + '<span class="pname">' + p.name + '</span></th>';
  });
  gridCols.innerHTML = cols;
  gridHead.innerHTML = head + '</tr>';

  const rows = [];
  for (const b of batches) {
    let html = '<tr><th class="sticky" scope="row">' + b.code + '</th>';
    for (const p of processes) {
      const sealed = isSealed(b.id, p.id);
      const cls = ['cell'];
      if (sealed) cls.push('sealed');
      if (signedKeys.has(cellKey(b.id, p.id))) cls.push('signed');
      html += '<td class="' + cls.join(' ') + '" data-batch="' + b.id + '" data-proc="' + p.id + '">'
        + '<button type="button" class="cell-btn" data-batch="' + b.id + '" data-proc="' + p.id + '"'
        + ' aria-label="' + b.code + ' ' + p.code + ' ' + p.name + (sealed ? '（已封存）' : '') + '">'
        + '<span class="dot"></span><span class="clabel">' + p.code + '</span></button></td>';
    }
    rows.push(html + '</tr>');
  }
  gridBody.innerHTML = rows.join('');
}

function cellEl(batchId, procId) {
  return gridBody.querySelector('td[data-batch="' + batchId + '"][data-proc="' + procId + '"]');
}

function renderSelection(scrollIntoView) {
  gridBody.querySelectorAll('td.selected').forEach(td => td.classList.remove('selected'));
  const td = cellEl(selected.batchId, selected.procId);
  if (!td) return;
  td.classList.add('selected');
  if (scrollIntoView) td.scrollIntoView({ block: 'nearest', inline: 'nearest' });

  const b = findBatch(selected.batchId), p = findProc(selected.procId);
  const sealed = isSealed(selected.batchId, selected.procId);
  $('#selBatch').textContent = b.code;
  $('#selProc').textContent = p.code + '（工序号 ' + p.id + '）';
  $('#selName').textContent = p.name;
  $('#selSeal').hidden = !sealed;
  $('#detailBtn').disabled = false;
  $('#signBtn').disabled = sealed;
  $('#signBtn').textContent = sealed ? '已封存·禁止重签' : '签复查单（Enter）';
  grid.setAttribute('aria-activedescendant', 'cell-' + selected.batchId + '-' + selected.procId);
  td.id = 'cell-' + selected.batchId + '-' + selected.procId;
}

function selectCell(batchId, procId, scrollIntoView) {
  selected.batchId = Math.min(BATCH_COUNT, Math.max(1, batchId));
  selected.procId = Math.min(PROC_COUNT, Math.max(1, procId));
  renderSelection(scrollIntoView);
  const b = findBatch(selected.batchId), p = findProc(selected.procId);
  announce('已选中 ' + b.code + ' / ' + p.code + ' ' + p.name);
}

// ---- 键盘办理：方向键移动复合身份，Enter 办理，绝不按视口坐标取格。 ----
grid.addEventListener('keydown', e => {
  const step = {
    ArrowRight: [0, 1], ArrowLeft: [0, -1],
    ArrowDown: [1, 0], ArrowUp: [-1, 0]
  }[e.key];
  if (e.key === 'Home') { selectCell(1, 1, true); e.preventDefault(); return; }
  if (e.key === 'End') { selectCell(selected.batchId, PROC_COUNT, true); e.preventDefault(); return; }
  if (e.key === 'Enter' || e.key === ' ') { requestSign(); e.preventDefault(); return; }
  if (!step) return;
  const [db, dp] = step;
  let nb = selected.batchId + db, np = selected.procId + dp;
  if (np < 1 || np > PROC_COUNT) { nb += np < 1 ? -1 : 1; np = np < 1 ? PROC_COUNT : 1; }
  if (nb < 1 || nb > BATCH_COUNT) return;
  selectCell(nb, np, true);
  e.preventDefault();
});

// 鼠标点选只更新身份，办理仍走同一状态通道。
gridBody.addEventListener('click', e => {
  const btn = e.target.closest('.cell-btn');
  if (!btn) return;
  selectCell(Number(btn.dataset.batch), Number(btn.dataset.proc), false);
  grid.focus();
});

// ---- 位置跳转：只改滚动容器，选中身份保持不动。 ----
function jumpTo(edge) {
  const maxLeft = grid.scrollWidth - grid.clientWidth;
  grid.scrollLeft = edge === 'end' ? maxLeft : 0;
  renderSelection(true);
}
$('#jumpEnd').addEventListener('click', () => jumpTo('end'));
$('#jumpStart').addEventListener('click', () => jumpTo('start'));

// 折叠长标题只切表头样式类，列顺序与列身份不变。
$('#toggleTitles').addEventListener('click', e => {
  const collapsed = grid.classList.toggle('titles-collapsed');
  e.currentTarget.setAttribute('aria-pressed', String(collapsed));
  renderSelection(false);
});

// ---- 通用模态框。 ----
function openModal(innerNodes) {
  const mask = document.createElement('div');
  mask.className = 'modal-mask';
  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.append(...innerNodes);
  mask.appendChild(modal);
  document.body.appendChild(mask);
  const close = () => {
    mask.remove();
    // 模态期间焦点会移到内部按钮；关闭后统一把键盘操作焦点交回宽表，
    // 保证方向键/Enter 仍驱动表格的复合身份，而不是落在工具条按钮上。
    grid.focus({ preventScroll: true });
  };
  mask.addEventListener('click', e => { if (e.target === mask) close(); });
  modal.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  return { mask, modal, close };
}
function h(tag, props, ...children) {
  const el = document.createElement(tag);
  Object.entries(props || {}).forEach(([k, v]) => {
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el[k] = v;
  });
  children.flat().forEach(c => el.append(c.nodeType ? c : document.createTextNode(c)));
  return el;
}

// ---- 明细：封存记录同样可查。按需动态加载 detail.js。 ----
$('#detailBtn').addEventListener('click', async () => {
  const { batchId, procId } = selected;
  const data = await (await import('./detail.js')).loadDetail(batchId, procId);
  const kv = h('div', { class: 'kv' },
    ...data.rows.flatMap(([k, v]) => [h('span', { class: 'muted' }, k), h('strong', {}, v)]));
  const { modal, close } = openModal([
    h('h2', {}, data.title), kv
  ]);
  modal.append(h('div', { class: 'modal-actions' }, h('button', {
    type: 'button', onClick: () => { close(); grid.focus(); }
  }, '关闭')));
  modal.querySelector('button').focus();
});

// ---- 签复查单：按需动态加载 review.js；封存记录在 UI 与资源层双重拦截。 ----
async function requestSign() {
  const { batchId, procId } = selected;
  if (isSealed(batchId, procId)) {
    announce('该记录已封存，只可查阅明细，不能重签');
    return;
  }
  let review, reviewMod;
  try {
    reviewMod = await import('./review.js');
    review = await reviewMod.openReview(batchId, procId);
  } catch (err) { announce(err.message); return; }

  const b = findBatch(batchId), p = findProc(procId);
  const reviewer = h('input', { type: 'text', placeholder: '复查人工号/姓名', required: true });
  const note = h('textarea', { rows: 3, placeholder: '复查备注（可选）' });
  const { modal, close } = openModal([
    h('h2', {}, review.title),
    h('p', { class: 'muted' }, '身份以批号 ' + b.code + ' + 工序号 P'
      + String(p.id).padStart(2, '0') + ' 为准，名称仅作显示。'),
    h('ul', {}, ...review.checklist.map(c => h('li', {}, c))),
    h('label', {}, '复查人', reviewer),
    h('label', {}, '备注', note)
  ]);
  const confirm = h('button', { type: 'button' }, '确认签认');
  const cancel = h('button', { type: 'button', onClick: close }, '取消');
  modal.append(h('div', { class: 'modal-actions' }, cancel, confirm));

  function submit() {
    if (!reviewer.value.trim()) { reviewer.focus(); announce('请填写复查人'); return; }
    const v = reviewMod.buildVoucher(batchId, procId, reviewer.value, note.value);
    vouchers = vouchers.filter(x => !(x.batchId === batchId && x.procId === procId));
    vouchers.push(v);
    signedKeys.add(cellKey(batchId, procId));
    saveVouchers();
    cellEl(batchId, procId).classList.add('signed');
    close();
    announce('复查单已签认，凭条 ' + v.id);
    renderVoucherList();
  }
  confirm.addEventListener('click', submit);
  reviewer.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
  note.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit(); });
  reviewer.focus();
}
$('#signBtn').addEventListener('click', requestSign);

// ---- 凭条面板：重开凭条时认出当班批号与工序并定位回该单元。 ----
function renderVoucherList() {
  const ul = $('#voucherList');
  ul.replaceChildren();
  if (!vouchers.length) {
    ul.append(h('li', { class: 'muted' }, '暂无复查凭条'));
    return;
  }
  for (const v of vouchers) {
    const reopen = h('button', { type: 'button' }, '重开凭条');
    reopen.addEventListener('click', () => {
      selectCell(v.batchId, v.procId, true);
      const { modal, close } = openModal([
        h('h2', {}, '凭条 ' + v.id),
        h('div', { class: 'kv' },
          ...[
            ['当班批号', v.batchCode + '（批号 ' + v.batchId + '）'],
            ['工序编号', v.procCode + '（工序号 ' + v.procId + '）'],
            ['工序名称', v.procName],
            ['复查人', v.reviewer],
            ['签认时间', new Date(v.signedAt).toLocaleString()],
            ['备注', v.note || '—']
          ].flatMap(([k, val]) => [h('span', { class: 'muted' }, k), h('strong', {}, val)])
        )
      ]);
      modal.append(h('div', { class: 'modal-actions' }, h('button', {
        type: 'button', onClick: () => { close(); grid.focus(); }
      }, '知道了')));
      modal.querySelector('button').focus();
      announce('已重开 ' + v.batchCode + ' / ' + v.procCode + ' 的凭条');
    });
    ul.append(h('li', {},
      h('div', { class: 'v-meta' }, v.batchCode + ' · ' + v.procCode + ' ' + v.procName),
      h('div', { class: 'v-sub' }, '凭条 ' + v.id + ' · ' + v.reviewer + ' · '
        + new Date(v.signedAt).toLocaleString()),
      reopen));
  }
}
$('#openVouchers').addEventListener('click', () => {
  voucherPanel.hidden = false;
  renderVoucherList();
});
$('#closeVouchers').addEventListener('click', () => { voucherPanel.hidden = true; });

// ---- 首屏统计与初始化。 ----
function init() {
  buildGrid();
  saveVouchers();
  renderVoucherList();
  renderSelection(false);
  $('#startupStats').textContent =
    BATCH_COUNT + ' 批 × ' + PROC_COUNT + ' 道工序，共 ' + (BATCH_COUNT * PROC_COUNT)
    + ' 个单元；同名工序 ' + duplicateName.map(id => 'P' + String(id).padStart(2, '0')).join('、')
    + '；封存记录 1 条（' + findBatch(SEALED.batchId).code + ' / P'
    + String(SEALED.procId).padStart(2, '0') + '）';
  grid.focus();
}
init();
