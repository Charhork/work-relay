'use strict'
const $ = (id) => document.getElementById(id)
const escapeText = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const icons = {
  plus: 'M5 12h14M12 5v14',
  audit: 'M9 18H5V4h14v6M8 8h7M8 12h3M14 17l2.5 2.5 5-6',
  check: 'M20 8a9 9 0 1 0 0 8M20 3v5h-5M12 7v5l3 2',
  offered: 'M3 5h18v14H3zM3 5l9 8 9-8',
  accepted: 'M4 12l6 6L21 6',
  review: 'M10 3a7 7 0 1 0 .01 0M15 15l6 6',
  chevron: 'M6 9l6 6 6-6',
  left: 'M15 18l-6-6 6-6',
  right: 'M9 6l6 6-6 6',
  x: 'M6 6l12 12M6 18L18 6',
  graph: 'M3 8h6v7H3zM15 3h6v6h-6zM15 15h6v6h-6zM9 12h3M15 6h-3v12h3',
  list: 'M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 12h8M8 16h6',
  copy: 'M9 9h12v12H9zM5 15H3V3h12v2',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  focus:
    'M8 3H4a1 1 0 0 0-1 1v4m13-5h4a1 1 0 0 1 1 1v4M3 16v4a1 1 0 0 0 1 1h4m13-5v4a1 1 0 0 1-1 1h-4M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
  edit: 'M4 16 16 4a2.83 2.83 0 0 1 4 4L8 20l-5 1zM14 6l4 4',
  time: 'M12 3a9 9 0 1 0 .01 0M12 7v5l4 2',
  monitor: 'M3 4h18v13H3zM9 21h6M12 17v4',
  done: 'M12 2a10 10 0 1 0 .01 0M7.5 12l3 3 6-6',
  wait: 'M12 2a10 10 0 1 0 .01 0M12 6v6l4 2',
  block:
    'M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2M8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  doing: 'M12 2a10 10 0 1 0 .01 0M12 6v12a6 6 0 0 0 0-12z',
  todo: 'M12 2a10 10 0 1 0 .01 0',
  team: 'M9 3a4 4 0 1 0 .01 0M2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2M16 4a4 4 0 0 1 0 7M17 14a5 5 0 0 1 5 5v2',
  chair:
    'M5 11V6a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v5M7 14h10v-2a2 2 0 0 1 4 0v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 4 0zM6 19v2M18 19v2',
  layout: 'M3 3h18v18H3zM3 10h18M10 10v11',
  box: 'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
  print: 'M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zM17 11.5h1',
  send: 'm3 4 18 8-18 8 3-8zM6 12h15',
  chart: 'M3 3v18h18M8 16V9M13 16V5M18 16v-4',
  flag: 'M5 22V4c5-5 9 5 15 0v11c-6 5-10-5-15 0',
  next: 'M4 12h15M13 6l6 6-6 6',
  stamp: 'M4 4h16v17H4zM8 4V2M16 4V2M8 13l3 3 5-6',
}
function icon(k) {
  return '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="' + icons[k] + '"/></svg>'
}
const original = document.documentElement.cloneNode(true)
document.querySelectorAll('i[data-i]').forEach((el) => (el.outerHTML = icon(el.dataset.i)))

const sets = JSON.parse($('records').textContent).map(Relay.read)
const E = escapeText,
  { states, labels } = Relay
let idx,
  doc,
  g,
  chosen,
  trace = false,
  listing = false,
  visible = new Set(),
  timer,
  adding = false,
  creating = false
const narrow = () => innerWidth < 720
const dirty = new Set()
const item = (id) => g.byId.get(id)
const names = (ids) => ids.map((id) => item(id).name).join('、')
function toast(s) {
  clearTimeout(timer)
  $('toast').textContent = s
  $('toast').hidden = false
  timer = setTimeout(() => ($('toast').hidden = true), 3500)
}
function option(value, label) {
  return '<option value="' + E(value) + '">' + E(label) + '</option>'
}
function badge(id, short = false) {
  const s = g.status.get(id)
  return '<span class="status ' + s + '">' + icon(s) + (short ? '' : labels[s]) + '</span>'
}
function person(n) {
  const who = n.owner || '待定'
  return (
    '<span class="person"><span class="avatar a' +
    (Array.from(who).reduce((a, b) => a + b.codePointAt(0), 0) % 5) +
    '" aria-hidden="true">' +
    E([...who][0]) +
    '</span><span>' +
    E(who) +
    '</span></span>'
  )
}
function changeScene(index, id) {
  idx = index
  doc = sets[idx]
  g = Relay.analyze(doc)
  chosen =
    id ||
    g.order.find((id) => g.status.get(id) === 'wait') ||
    g.order.find((id) => g.status.get(id) !== 'done') ||
    g.order[0]
  $('scenes').innerHTML = sets
    .map((p, i) =>
      option(String(i), p.title + ' · 第 ' + p.revision + ' 版' + (dirty.has(i) ? '（未另存）' : '')),
    )
    .join('')
  $('scenes').value = String(index)
  $('scenes').hidden = sets.length === 1
  document.querySelector('.scene .ico').style.display = sets.length === 1 ? 'none' : ''
  $('role').value = 'all'
  $('people').value = ''
  trace = false
  render()
}
function choose(id, focus = false) {
  chosen = id
  render()
  if (focus && innerWidth <= 1130) $('detail').scrollIntoView({ block: 'nearest' })
  else if (!listing)
    document.querySelector('.node.selected')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}
function matches(n) {
  const who = $('people').value,
    role = $('role').value,
    s = g.status.get(n.id)
  if (who && n.owner !== who && n.reviewer !== who) return false
  switch (role) {
    case 'plan':
      return g.issues.some((e) => e.id === n.id) || ['done', 'review', 'wait', 'check'].includes(s)
    case 'do':
      return s !== 'done' || g.issues.some((e) => e.id === n.id)
    default:
      return true
  }
}
function render(focusFilter = false) {
  $('title').textContent = doc.title
  document.title = doc.title + ' · Work Relay'
  $('purpose').textContent = doc.purpose || '待补充目标'
  $('history').innerHTML = icon('time') + '第 ' + doc.revision + ' 版'
  $('audit').innerHTML = icon('audit') + '巡检 <span class="number">' + g.issues.length + '</span>'
  const who = $('people').value,
    people = new Set(doc.items.flatMap((n) => [n.owner, n.reviewer]).filter(Boolean))
  $('people').innerHTML = option('', '全部人员') + [...people].map((n) => option(n, n)).join('')
  if (people.has(who)) $('people').value = who
  const role = $('role').value
  visible = new Set(g.order.filter((id) => matches(item(id))))
  if (focusFilter && !visible.has(chosen) && visible.size) chosen = [...visible][0]
  const affected = chosen ? g.downstream([chosen]) : []
  if (trace) visible = new Set([chosen, ...affected].filter(Boolean))
  const total = g.order.length,
    done = g.order.filter((id) => g.status.get(id) === 'done').length
  $('count').textContent = done + ' / ' + total + ' 项'
  $('segments').innerHTML =
    total > 32
      ? '<span style="background:linear-gradient(to right,#6457eb ' +
        (100 * done) / total +
        '%,#dfe3ee 0)"></span>'
      : doc.items.map((_, i) => '<span class="' + (i < done ? 'full' : '') + '"></span>').join('')
  $('scope').textContent = trace
    ? '正在追踪选中事项'
    : { plan: '核对需求、待决项与验收证据', do: '跟进接单、依赖和工程验收', all: '' }[role]
  $('mapBtn').setAttribute('aria-pressed', !listing)
  $('listBtn').setAttribute('aria-pressed', listing)
  $('filter').setAttribute('aria-pressed', trace)
  $('filter').disabled = !total
  $('scroller').hidden = listing
  $('table').hidden = !listing
  $('key').hidden = listing
  $('viewMsg').textContent = trace
    ? '影响 ' + affected.length + ' 项后续工作'
    : visible.size === total
      ? total + ' 项工作 · ' + g.order.filter((i) => g.status.get(i) === 'block').length + ' 项受阻'
      : '匹配 ' + visible.size + ' / ' + total + ' 项'
  const header =
    '<div class="thead"><span>事项</span><span>状态</span><span>负责人</span><span>时间</span><span>前置进度</span></div>'
  const body = g.order
    .map((id, i) => {
      if (listing && !visible.has(id)) return ''
      const n = item(id),
        cls = (chosen === id ? ' selected' : '') + (!visible.has(id) ? ' dim' : '')
      const box = '<span class="iconbox">' + icon(Object.hasOwn(icons, n.ico) ? n.ico : 'file') + '</span>'
      const start =
        '<button type="button" aria-pressed="' +
        (chosen === id) +
        '" title="' +
        E(n.name) +
        '" data-node="' +
        E(id) +
        '" class="s' +
        (i % 6) +
        cls
      const date = '<span class="time">' + E(n.due || (listing ? '—' : n.id)) + '</span>'
      if (listing)
        return (
          start +
          ' listrow"><span class="cellTitle">' +
          box +
          E(n.name) +
          '</span>' +
          badge(id) +
          person(n) +
          date +
          '<span class="cellEnd">' +
          (n.needs.length ? n.needs.length - g.missing.get(id).length + ' / ' + n.needs.length : '—') +
          '</span></button>'
        )
      return (
        start +
        ' node"><span class="row split">' +
        box +
        badge(id) +
        '</span><h3>' +
        E(n.name) +
        '</h3><span class="row split">' +
        person(n) +
        date +
        '</span></button>'
      )
    })
    .join('')
  $('table').innerHTML = listing ? header + (body || '<div class="blank">当前范围没有事项</div>') : ''
  const levels = 1 + Math.max(-1, ...g.depth.values())
  $('nodes').innerHTML = listing
    ? ''
    : total
      ? body +
        Array.from(
          { length: levels },
          (_, i) =>
            '<span class="stage"><b>' +
            String(i + 1).padStart(2, '0') +
            '</b>' +
            E(doc.stages[i] || '阶段 ' + (i + 1)) +
            '</span>',
        ).join('')
      : '<div class="blank">从第一件要交付的事开始。<button class="btn" id="first">新增事项</button></div>'
  if ($('first')) $('first').onclick = () => edit(true)
  $('edges').innerHTML = ''
  if (!total || (!visible.size && chosen && !trace)) {
    $('detail').innerHTML =
      '<div class="blank">' +
      (total ? '此视角下没有匹配事项。' : '在上方新增事项，或从项目文件导入。') +
      '</div>'
  } else detail(affected)
  if (!listing) layout()
}
function detail(affected) {
  const n = item(chosen),
    remaining = g.missing.get(chosen),
    s = g.status.get(chosen)
  const links = (a) =>
    a
      .map(
        (id) =>
          '<button class="glink" data-node="' +
          E(id) +
          '"><span class="row">' +
          badge(id, true) +
          E(item(id).name) +
          '</span>' +
          icon('right') +
          '</button>',
      )
      .join('')
  const msg = remaining.length
    ? '等待「' + names(remaining) + '」完成。' + n.next
    : s === 'done'
      ? affected.length
        ? '本项已核对，继续查看后续事项。'
        : '核对集成提交、验收与发布状态。'
      : s === 'check'
        ? '请核对代码、前置任务和验证结果，再记录复查意见。'
        : s === 'offered'
          ? '先确认' + (n.owner || '负责人') + '是否接手。' + n.next
          : n.next || '请补充下一步安排。'
  const rows = [
    ['代码基线', n.base],
    ['当前独占', n.writes.join('、')],
    ['验证命令', n.verify],
    ['需求版本', n.version],
    ['已验范围', n.verified.join('、')],
    ['对外验证摘要', n.publicEvidence],
    ['验收条件', n.criteria],
    ['位置', n.output || doc.place],
    [n.reviewer && n.owner === n.reviewer ? '自查人' : '复核人', n.reviewer],
    ['复核意见', n.review],
    ['复核结论', n.verdict === 'pass' ? '通过' : n.verdict === 'revise' ? '需调整' : ''],
    ['合入与发布', n.delivery],
    ['最近更新', n.updated],
  ]
  let nav = visible.has(chosen) ? [...visible] : g.order
  const ix = nav.indexOf(chosen)
  $('detail').innerHTML =
    '<div class="row split detailhead"><span class="kicker">事项详情</span><div class="row nav"><span class="smallnote">' +
    (ix + 1) +
    ' / ' +
    nav.length +
    '</span><button class="arrow" aria-label="上一项" id="prev">' +
    icon('left') +
    '</button><button class="arrow" aria-label="下一项" id="after">' +
    icon('right') +
    '</button></div></div>' +
    '<div class="intro"><h2 class="title">' +
    E(n.name) +
    badge(chosen) +
    '</h2><div class="row meta">' +
    person(n) +
    '<span class="time">' +
    icon(n.due ? 'time' : 'branch') +
    E(n.due || n.id) +
    '</span></div></div>' +
    '<div class="info"><h3>' +
    icon('file') +
    '验证结果</h3><p>' +
    E(n.proof || '尚未记录') +
    (n.writes.length ? '<br><b>独占文件</b>　' + E(n.writes.join('、')) : '') +
    '</p></div><div class="next"><h3>' +
    icon('next') +
    '下一步</h3><p>' +
    E(msg) +
    '</p></div>' +
    '<div class="links"><h3>' +
    (affected.length ? '影响的后续事项' : '直接依赖') +
    ' <span>· ' +
    (affected.length || n.needs.length) +
    ' 项</span></h3>' +
    (links(affected.length ? affected : n.needs) || '<p class="smallnote">无依赖</p>') +
    '</div>' +
    '<details class="evidence" ' +
    ($('role').value === 'plan' ? 'open' : '') +
    '><summary>代码基线、验证与复核</summary><p>' +
    E(n.id) +
    ' · 原始进度 ' +
    states[n.state] +
    '</p>' +
    rows
      .filter((r) => r[1])
      .map(([k, v]) => '<p><b>' + k + '</b>　' + E(v) + '</p>')
      .join('') +
    (affected.length ? links(n.needs) : '') +
    '</details>' +
    '<div class="controls"><button class="btn" id="edit">' +
    icon('edit') +
    '更新事项</button>' +
    (innerWidth <= 1130
      ? '<button class="btn" id="back">返回' + (listing ? '清单' : '图谱') + '</button>'
      : '') +
    '</div>'
  $('prev').onclick = () => choose(nav[(ix + nav.length - 1) % nav.length])
  $('after').onclick = () => choose(nav[(ix + 1) % nav.length])
  $('edit').onclick = () => edit(false)
  if ($('back'))
    $('back').onclick = () => document.querySelector('.toolbar').scrollIntoView({ block: 'start' })
}
function layout() {
  const el = $('canvas'),
    wrap = $('scroller')
  if (listing || !g.order.length) return
  const vert = narrow(),
    cols = []
  for (const id of g.order) (cols[g.depth.get(id)] ??= []).push(id)
  const rows = Math.max(...cols.map((col) => col.length))
  const width = vert
    ? Math.max(134, Math.min(220, (wrap.clientWidth - 43) / 2))
    : Math.max(148, Math.min(204, wrap.clientWidth * 0.196))
  const padding = vert ? 18 : 24
  const w = Math.max(
    wrap.clientWidth,
    2 * padding + (vert ? rows : cols.length) * (width + (vert ? 14 : 43)) - (vert ? 14 : 43),
  )
  const h = Math.max(wrap.clientHeight, vert ? cols.length * 160 : rows * 180 + 60)
  el.style.width = w + 'px'
  el.style.flex = '0 0 ' + w + 'px'
  el.style.height = h + 'px'
  const along = cols.map((_, i) =>
    cols.length === 1
      ? (vert ? h : w) / 2
      : vert
        ? 78 + ((h - 156) * i) / (cols.length - 1)
        : width / 2 + padding + ((w - width - padding * 2) * i) / (cols.length - 1),
  )
  el.querySelectorAll('.stage').forEach((s, i) => (s.style.left = along[i] + 'px'))
  const coords = new Map()
  el.querySelectorAll('.node').forEach((card) => {
    const id = card.dataset.node,
      d = g.depth.get(id),
      group = cols[d],
      p = group.indexOf(id) - (group.length - 1) / 2
    const x = vert ? w / 2 + p * (width + 14) : along[d],
      y = vert ? along[d] : h / 2 + 16 + p * Math.min((h - 46) / group.length, 265)
    card.style.width = width + 'px'
    card.style.left = x + 'px'
    card.style.top = y + 'px'
    coords.set(id, { x, y, hh: card.offsetHeight / 2 })
  })
  const down = new Set(g.downstream([chosen])),
    colors = ['#b9c3d4', '#b98370', '#6655e2']
  let markup =
    '<defs>' +
    colors
      .map(
        (c, i) =>
          '<marker id="arr' +
          i +
          '" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0L6 3L0 6z" fill="' +
          c +
          '"/></marker>',
      )
      .join('') +
    '</defs>'
  for (const j of g.order)
    for (const i of item(j).needs) {
      const a = coords.get(i),
        b = coords.get(j)
      const x1 = vert ? a.x : a.x + width / 2,
        y1 = vert ? a.y + a.hh : a.y,
        x2 = vert ? b.x : b.x - width / 2 - 4,
        y2 = vert ? b.y - b.hh - 4 : b.y
      const midX = (x1 + x2) / 2,
        midY = (y1 + y2) / 2
      let path =
        'M' +
        x1 +
        ' ' +
        y1 +
        ' C' +
        (vert ? [x1, midY, x2, midY] : [midX, y1, midX, y2]).join(' ') +
        ' ' +
        x2 +
        ' ' +
        y2
      if (g.depth.get(j) - g.depth.get(i) > 1) {
        path = vert
          ? 'M' + x1 + ' ' + y1 + ' v14 H8 V' + (y2 - 14) + ' H' + x2 + ' V' + y2
          : 'M' + x1 + ' ' + y1 + ' h14 V' + (h - 10) + ' H' + (x2 - 14) + ' V' + y2 + ' H' + x2
      }
      const focus = i === chosen || down.has(i) || (!trace && j === chosen),
        hold = g.status.get(i) !== 'done',
        k = focus ? 2 : hold ? 1 : 0
      markup +=
        '<g opacity="' +
        (trace && !focus ? 0.18 : 1) +
        '"><path d="' +
        path +
        '" stroke="' +
        colors[k] +
        '" fill="none" stroke-width="' +
        (focus ? 2 : 1.6) +
        '" stroke-dasharray="' +
        (hold ? '5 4' : 'none') +
        '" marker-end="url(#arr' +
        k +
        ')"/><circle cx="' +
        x1 +
        '" cy="' +
        y1 +
        '" r="3.3" fill="white" stroke="' +
        colors[k] +
        '" stroke-width="1.6"/></g>'
    }
  $('edges').innerHTML = markup
}

function showError(dialog, err) {
  $(dialog).querySelector('.error').textContent = err.message
}
function openDialog(id) {
  $(id).querySelector('.error').textContent = ''
  $(id).showModal()
  $(id).scrollTop = 0
}
function mutate(raw, options, selection) {
  const result = Relay.revise(doc, raw, options)
  if (result === doc) return false
  sets[idx] = result
  dirty.add(idx)
  changeScene(idx, selection)
  $('tip').textContent = '有未另存的修改 · 请从「项目文件」保存当前项目的 HTML 或 JSON。'
  toast('已更新至第 ' + doc.revision + ' 版，刷新前请另存。')
  return true
}
function boxes(id, ids, checked) {
  $(id).innerHTML =
    ids
      .map(
        (k) =>
          '<label><input type="checkbox" value="' +
          E(k) +
          '" ' +
          (checked.includes(k) ? 'checked' : '') +
          '>' +
          E(k + ' · ' + item(k).name) +
          '</label>',
      )
      .join('') || '<p class="smallnote">暂无可选事项</p>'
}
const checked = (id) => [...$(id).querySelectorAll('input:checked')].map((x) => x.value)
const editable = {
  taskName: 'name',
  owner: 'owner',
  base: 'base',
  verify: 'verify',
  version: 'version',
  publicEvidence: 'publicEvidence',
  due: 'due',
  criteria: 'criteria',
  proof: 'proof',
  next: 'next',
  output: 'output',
  reviewer: 'reviewer',
  review: 'review',
  verdict: 'verdict',
  delivery: 'delivery',
}
function edit(add) {
  adding = add
  const n = add ? { state: 'todo', needs: [] } : item(chosen)
  $('editTitle').textContent = add ? '新增事项' : '更新事项 · ' + chosen
  for (const [id, k] of Object.entries(editable)) $(id).value = n[k] || ''
  $('verified').value = (n.verified || []).join('\n')
  $('writes').value = (n.writes || []).join('\n')
  $('state').innerHTML = Object.entries(states)
    .map(([k, v]) => option(k, v))
    .join('')
  $('state').value = n.state
  $('reason').value = ''
  $('ack').checked = false
  $('ackWrap').hidden = !n.pending
  $('more').open = add || n.pending || n.state === 'review' || !!n.reviewer
  const impacts = add ? [] : g.downstream([chosen])
  boxes(
    'needs',
    g.order.filter((id) => add || (id !== chosen && !impacts.includes(id))),
    n.needs,
  )
  $('constraint').textContent = add
    ? '未确认分工时选择「待接手」。'
    : '受阻由前置自动判断，不能直接跳过。完成时请填写测试结果。'
  $('effect').textContent = impacts.length ? '更改要求或已完成的结果可能影响 ' + names(impacts) + '。' : ''
  openDialog('editDialog')
}
$('editForm').onsubmit = (e) => {
  e.preventDefault()
  try {
    let id = chosen
    if (adding) {
      let k = doc.items.length + 1
      while (g.byId.has('T' + k)) k++
      id = 'T' + k
    }
    const n = { ...(adding ? {} : item(id)), id, state: $('state').value, needs: checked('needs') }
    n.verified = $('verified')
      .value.split('\n')
      .map((v) => v.trim())
      .filter(Boolean)
    n.writes = $('writes')
      .value.split('\n')
      .map((v) => v.trim())
      .filter(Boolean)
    for (const [field, key] of Object.entries(editable)) n[key] = $(field).value.trim()
    if (
      n.state === 'done' &&
      !adding &&
      item(id).state !== 'done' &&
      n.proof === item(id).proof &&
      !$('ack').checked
    )
      throw Error('请补充本次完成结果或验证结果。')
    const draft = {
      ...doc,
      items: adding ? [...doc.items, n] : doc.items.map((old) => (old.id === id ? n : old)),
    }
    const change = mutate(
      draft,
      {
        reason: $('reason').value.trim() || (adding ? '新增' : '更新') + '「' + n.name + '」',
        ack: $('ack').checked ? [id] : [],
      },
      id,
    )
    $('editDialog').close()
    if (!change) toast('没有变更')
  } catch (err) {
    showError('editDialog', err)
  }
}
function goal(create) {
  creating = create
  $('goalTitle').textContent = create ? '新建项目' : '编辑需求'
  $('projectName').value = create ? '' : doc.title
  $('purposeInput').value = create ? '' : doc.purpose
  $('place').value = create ? '' : doc.place
  $('goalChanges').hidden = create
  $('why').required = !create
  $('why').value = ''
  if (!create) boxes('affected', g.order, g.order)
  openDialog('goalDialog')
}
$('goalForm').onsubmit = (e) => {
  e.preventDefault()
  try {
    const raw = {
      title: $('projectName').value.trim(),
      purpose: $('purposeInput').value.trim(),
      place: $('place').value.trim(),
    }
    if (creating) {
      const i = sets.push(Relay.read({ ...raw, items: [] })) - 1
      dirty.add(i)
      changeScene(i)
      toast('已新建项目，请添加事项。')
    } else mutate({ ...doc, ...raw }, { reason: $('why').value, scope: checked('affected') }, chosen)
    $('goalDialog').close()
  } catch (err) {
    showError('goalDialog', err)
  }
}
function save(name, body, type) {
  const url = URL.createObjectURL(new Blob([body], { type: type + ';charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 6000)
}
function download(type) {
  const name = doc.title + '-v' + doc.revision + '.' + type
  if (type === 'json') save(name, JSON.stringify(doc, null, 2) + '\n', 'application/json')
  if (type === 'md') save(name, Relay.markdown(doc, g), 'text/markdown')
  if (type === 'html') {
    const root = original.cloneNode(true)
    root.querySelector('#records').textContent = JSON.stringify([doc]).replace(/</g, '\\u003c')
    save(name, '<!doctype html>\n' + root.outerHTML, 'text/html')
  }
  if (type !== 'md') {
    dirty.delete(idx)
    $('scenes').options[idx].textContent = doc.title + ' · 第 ' + doc.revision + ' 版'
  }
  $('tip').textContent = dirty.size
    ? '还有未另存的项目，请切换到对应项目保存。'
    : '离线文件 · 每次修改后请重新另存 HTML 或 JSON。'
  $('panelDialog').close()
  toast('正在导出当前项目，请核对下载文件。')
}
function panel(title, body) {
  $('panelTitle').textContent = title
  $('panelBody').innerHTML = body
  openDialog('panelDialog')
}
function action(id, title, desc) {
  return (
    '<button class="dialogAction" id="' +
    id +
    '"><strong>' +
    title +
    '</strong><span>' +
    desc +
    '</span></button>'
  )
}
$('files').onclick = () => {
  panel(
    '项目文件',
    action('create', '新建项目', '从空白开始，已有项目保留在本页。') +
      action('load', '导入 JSON', '加载为另一个项目，不覆盖当前记录。') +
      '<p class="smallnote">只导出当前项目，包含所有角色与版本记录。共享前请核对历史内容。</p>' +
      action('save', '另存 HTML', '保留离线图谱与全部记录，可继续编辑。') +
      action('json', '导出 JSON', '交给 AI 接续或带到另一台设备。') +
      action('md', '导出 Markdown', '生成含任务、交接、巡检与历史摘要的文档。'),
  )
  $('create').onclick = () => {
    $('panelDialog').close()
    goal(true)
  }
  $('load').onclick = () => $('import').click()
  for (const id of ['save', 'json', 'md']) $(id).onclick = () => download(id === 'save' ? 'html' : id)
}
$('import').onchange = async (e) => {
  const file = e.target.files[0]
  if (!file) return
  try {
    const plan = Relay.read(JSON.parse(await file.text()))
    const index = sets.push(plan) - 1
    $('panelDialog').close()
    changeScene(index)
    toast('已导入，原项目仍可从标题切换。')
  } catch (err) {
    showError('panelDialog', err)
  } finally {
    e.target.value = ''
  }
}
$('audit').onclick = () => {
  g = Relay.analyze(doc)
  render()
  panel(
    '自动巡检 · ' + g.issues.length + ' 条提醒',
    '<p class="smallnote">按 ' +
      g.asOf +
      ' 核对全部事项。检查文件归属、接单、证据、重复任务、依赖和日期。仅完整日期参与逾期判断。</p>' +
      (g.issues
        .map(
          (e) =>
            '<button class="issue" data-issue="' +
            E(e.id) +
            '"><strong>' +
            E(e.id ? item(e.id).name : '项目信息') +
            '</strong><span>' +
            E(e.message) +
            '</span></button>',
        )
        .join('') || '<div class="glow">规则检查未发现提醒。仍需检查代码和测试。</div>') +
      '<p class="smallnote">等待满 7 天且有更新日期时提醒跟进。巡检只比对登记的文件路径，不会锁定 Git 工作区。</p>',
  )
  for (const b of document.querySelectorAll('[data-issue]'))
    b.onclick = () => {
      $('panelDialog').close()
      const id = b.dataset.issue
      if (id) {
        $('role').value = 'all'
        $('people').value = ''
        trace = false
        choose(id, true)
      } else if (!g.order.length) edit(true)
      else goal(false)
    }
}
$('history').onclick = () => {
  const logs = doc.history.map((h, i) => {
    const current = doc.history[i + 1]?.before || doc
    const old = new Map(h.before.items.map((n) => [n.id, n])),
      now = new Map(current.items.map((n) => [n.id, n]))
    const titles = (a) => a.map((id) => (now.get(id) || old.get(id))?.name || id).join('、')
    const changes = h.changed
      .map((id) => {
        const a = old.get(id),
          b = now.get(id)
        if (!a || !b) return '<p>' + E((a ? '移除 ' : '新增 ') + (a || b)?.name) + '</p>'
        const keys = {
          name: '名称',
          needs: '前置',
          state: '进度',
          owner: '负责人',
          base: '代码基线',
          writes: '独占文件',
          verify: '验证命令',
          version: '需求版本',
          verified: '已验范围',
          publicEvidence: '对外验证摘要',
          due: '时间',
          criteria: '完成条件',
          next: '下一步',
          proof: '依据',
          output: '改动与产物',
          reviewer: '复核人',
          review: '复核意见',
          verdict: '复核结论',
          delivery: '交付记录',
          pending: '待复查',
        }
        const fmt = (k, v) =>
          k === 'state' ? states[v] : k === 'pending' ? (v ? '是' : '否') : String(v) || '未填'
        return (
          '<p><b>' +
          E(b.name) +
          '</b></p>' +
          Object.entries(keys)
            .filter(([k]) => String(a[k]) !== String(b[k]))
            .map(([k, t]) => '<p>' + t + '　' + E(fmt(k, a[k])) + ' → ' + E(fmt(k, b[k])) + '</p>')
            .join('')
        )
      })
      .join('')
    const meta = ['title', 'purpose', 'place']
      .filter((k) => h.before[k] !== current[k])
      .map((k) => '<p>' + E(h.before[k]) + ' → ' + E(current[k]) + '</p>')
      .join('')
    return (
      '<section class="log"><b>第 ' +
      h.before.revision +
      ' → ' +
      current.revision +
      ' 版 · ' +
      E(h.at) +
      '</b><p>' +
      E(h.reason) +
      '</p><p>影响　' +
      E(titles(h.affected) || '无关联变化') +
      '</p><details><summary>查看变更明细</summary>' +
      meta +
      changes +
      '</details><button class="linkbutton" data-old="' +
      i +
      '">另存第 ' +
      h.before.revision +
      ' 版 JSON</button></section>'
    )
  })
  panel(
    '版本历史 · 当前第 ' + doc.revision + ' 版',
    logs.reverse().join('') || '<p>暂无变更。更新目标或事项后，会保留上个版本。</p>',
  )
  for (const b of document.querySelectorAll('[data-old]'))
    b.onclick = () => {
      const index = Number(b.dataset.old),
        old = doc.history[index].before
      save(
        old.title + '-v' + old.revision + '.json',
        JSON.stringify({ ...old, history: doc.history.slice(0, index) }, null, 2),
        'application/json',
      )
    }
}
$('handoff').onclick = () => {
  $('memo').value = Relay.handoff(doc, g)
  $('handoffDialog').showModal()
  $('memo').scrollTop = 0
}
$('copy').onclick = async () => {
  const text = $('memo').value
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    $('memo').select()
    if (!document.execCommand('copy')) {
      $('copy').textContent = '请手动复制选中文字'
      return
    }
  }
  $('handoffDialog').close()
  toast('交接文字已复制')
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-node]')
  if (b) {
    const id = b.dataset.node
    if (!visible.has(id) && !trace) {
      $('role').value = 'all'
      $('people').value = ''
    }
    choose(id, true)
    if (e.detail === 0)
      document.querySelector('.node.selected,.listrow.selected')?.focus({ preventScroll: true })
  }
  if (e.target.closest('[data-close]')) e.target.closest('dialog').close()
})
$('mapBtn').onclick = () => {
  listing = false
  render()
}
$('listBtn').onclick = () => {
  listing = true
  render()
}
$('filter').onclick = () => {
  trace = !trace
  if (trace) {
    $('role').value = 'all'
    $('people').value = ''
  }
  render()
}
$('goal').onclick = () => goal(false)
$('add').onclick = () => edit(true)
$('scenes').onchange = () => changeScene(Number($('scenes').value))
$('people').onchange = $('role').onchange = () => {
  trace = false
  render(true)
}
window.addEventListener('beforeunload', (e) => {
  if (dirty.size) {
    e.preventDefault()
    e.returnValue = ''
  }
})
changeScene(0)
new ResizeObserver(layout).observe($('scroller'))
matchMedia('(max-width:1130px)').addEventListener('change', () => render())
