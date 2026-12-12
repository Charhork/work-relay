// Shared by the offline page and the command line generator.
const Relay = (() => {
  const states = {
    todo: '待开始',
    offered: '待接手',
    accepted: '已接手',
    doing: '进行中',
    wait: '待确认',
    review: '待复核',
    done: '已完成',
  }
  const labels = { ...states, block: '受阻', check: '待复查' }
  const fields = [
    'owner',
    'base',
    'verify',
    'version',
    'publicEvidence',
    'due',
    'proof',
    'criteria',
    'next',
    'output',
    'reviewer',
    'review',
    'delivery',
    'updated',
    'ico',
  ]
  const text = (x, field) => {
    if (x === undefined) return ''
    if (typeof x !== 'string') throw Error(field + ' 应为文字')
    return x.trim()
  }
  function required(x, key) {
    const v = text(x, key)
    if (!v) throw Error('缺少 ' + key)
    return v
  }
  function parseDate(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
    const ms = Date.parse(date + 'T00:00:00Z')
    if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== date)
      throw Error('日期无效 ' + date)
    return ms
  }
  function today() {
    const now = new Date()
    return new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  }
  function graph(items) {
    const byId = new Map(items.map((n) => [n.id, n]))
    const children = new Map(items.map((n) => [n.id, []]))
    const depth = new Map(),
      degrees = new Map(),
      order = []
    for (const n of items) {
      for (const id of n.needs) {
        if (!byId.has(id)) throw Error(n.name + ' 缺少前置事项 ' + id)
        children.get(id).push(n.id)
      }
      degrees.set(n.id, n.needs.length)
      if (!n.needs.length) order.push(n.id)
    }
    for (const id of order) {
      const n = byId.get(id)
      depth.set(
        id,
        n.needs.reduce((d, x) => Math.max(d, depth.get(x) + 1), 0),
      )
      for (const next of children.get(id)) {
        degrees.set(next, degrees.get(next) - 1)
        if (!degrees.get(next)) order.push(next)
      }
    }
    if (order.length !== items.length)
      throw Error(
        '存在循环依赖，请检查 ' +
          items
            .filter((n) => !depth.has(n.id))
            .map((n) => n.name)
            .join('、'),
      )
    function downstream(ids) {
      const seen = new Set(ids)
      for (const id of seen) for (const next of children.get(id) || []) seen.add(next)
      return [...seen].filter((x) => !ids.includes(x))
    }
    return { byId, order, children, depth, downstream }
  }
  function snapshot(raw) {
    if (!raw || !Array.isArray(raw.items)) throw Error('需要包含 items 数组的开发记录')
    if (raw.format !== undefined && raw.format !== 1) throw Error('无法读取此数据格式版本')
    const revision = raw.revision ?? 1
    if (!Number.isSafeInteger(revision) || revision < 1) throw Error('revision 应为正整数')
    const ids = new Set()
    const items = raw.items.map((item) => {
      const id = required(item?.id, 'id'),
        name = required(item.name, 'name')
      if (ids.has(id)) throw Error('重复编号 ' + id)
      ids.add(id)
      const state = item.state ?? 'todo'
      if (typeof state !== 'string' || !Object.hasOwn(states, state)) throw Error(name + ' 的进度无效')
      const needs = item.needs ?? []
      if (
        !Array.isArray(needs) ||
        needs.some((v) => typeof v !== 'string') ||
        needs.length !== new Set(needs).size
      )
        throw Error(name + ' 的 needs 应为无重复的编号数组')
      const verdict = text(item.verdict, 'verdict')
      if (!['', 'pass', 'revise'].includes(verdict)) throw Error(name + ' 的复核结论无效')
      const paths = item.writes ?? []
      if (!Array.isArray(paths)) throw Error(name + ' 的 writes 应为相对文件路径数组')
      const writes = [
        ...new Set(
          paths.map((raw) => {
            const path = required(raw, 'writes')
              .replaceAll('\\', '/')
              .replace(/^(\.\/)+/, '')
            if (
              !path ||
              /^(\/|[a-z]:)/i.test(path) ||
              path.split('/').some((x) => !x || x === '..' || x === '.') ||
              /[\r\n*?]/.test(path)
            )
              throw Error(name + ' 的 writes 请逐个填仓库相对文件路径')
            return path
          }),
        ),
      ]
      const verified = item.verified ?? []
      if (!Array.isArray(verified)) throw Error(name + ' 的 verified 应为已验范围数组')
      const n = {
        id,
        name,
        state,
        needs: [...needs],
        verdict,
        writes,
        verified: [...new Set(verified.map((v) => required(v, 'verified')))],
      }
      for (const f of fields) n[f] = text(item[f], f)
      if (n.updated && parseDate(n.updated) === null) throw Error('updated 需要 YYYY-MM-DD 日期')
      parseDate(n.due)
      if (item.pending !== undefined && typeof item.pending !== 'boolean') throw Error('pending 应为布尔值')
      n.pending = !!item.pending
      return n
    })
    graph(items)
    if (
      raw.stages !== undefined &&
      (!Array.isArray(raw.stages) || raw.stages.some((v) => typeof v !== 'string'))
    )
      throw Error('stages 应为文字数组')
    return {
      format: 1,
      title: required(raw.title, 'title'),
      purpose: text(raw.purpose, 'purpose'),
      place: text(raw.place, 'place'),
      stages: raw.stages || [],
      revision,
      items,
    }
  }
  function read(raw) {
    const doc = snapshot(raw)
    if (raw.history !== undefined && !Array.isArray(raw.history)) throw Error('history 应为数组')
    let last = 0
    doc.history = (raw.history || []).map((h) => {
      const before = snapshot(h?.before)
      if (before.revision <= last || before.revision >= doc.revision) throw Error('历史版本顺序无效')
      last = before.revision
      const record = { before, reason: required(h.reason, '变更说明'), at: required(h.at, '变更时间') }
      for (const k of ['changed', 'affected']) {
        if (!Array.isArray(h[k]) || h[k].some((v) => typeof v !== 'string'))
          throw Error('历史记录的 ' + k + ' 无效')
        record[k] = [...h[k]]
      }
      return record
    })
    return doc
  }
  function incomplete(n) {
    return (
      !n.owner ||
      !n.proof ||
      !n.criteria ||
      n.verdict === 'revise' ||
      (n.reviewer && (!n.review || n.verdict !== 'pass'))
    )
  }
  function analyze(doc, asOf = today()) {
    const now = parseDate(asOf)
    if (now === null) throw Error('检查日期应为 YYYY-MM-DD')
    const g = graph(doc.items),
      status = new Map(),
      missing = new Map(),
      issues = []
    const warn = (n, code, message) => issues.push({ id: n?.id || '', code, message })
    if (!doc.items.length) warn(null, 'empty', '还没有事项，先添加一项工作。')
    if (!doc.purpose) warn(null, 'purpose', '补充交付目的与完成条件。')
    if (!doc.place) warn(null, 'place', '补充仓库或工作副本位置。')
    // A completed task can still hold files until the owner explicitly releases them.
    const claims = new Map()
    for (const n of doc.items) {
      for (const path of n.writes) {
        if (!claims.has(path)) claims.set(path, [])
        claims.get(path).push(n)
      }
    }
    for (const [path, tasks] of claims) {
      if (tasks.length < 2 || (tasks[0].owner && tasks.every((t) => t.owner === tasks[0].owner))) continue
      for (const n of tasks) {
        const others = tasks.filter((t) => t !== n && (!n.owner || n.owner !== t.owner))
        warn(
          n,
          'write-conflict',
          path +
            ' 同时登记在 ' +
            others.map((t) => t.id + '（' + (t.owner || '未定') + '）').join('、') +
            '。先协调唯一写入方。',
        )
      }
    }
    const names = new Map()
    for (const id of g.order) {
      const n = g.byId.get(id),
        gaps = n.needs.filter((x) => status.get(x) !== 'done')
      missing.set(id, gaps)
      const stale = n.pending || (n.state === 'done' && incomplete(n))
      const s = gaps.length ? 'block' : stale ? 'check' : n.state
      status.set(id, s)
      const key = n.name.replace(/\s/g, '').toLowerCase()
      if (names.has(key)) warn(n, 'duplicate', '与 ' + names.get(key) + ' 同名，请核对是否重复分工。')
      else names.set(key, n.id)
      if (!n.owner) warn(n, 'owner', '尚未指定负责人。')
      if (n.state === 'offered') warn(n, 'offered', '尚未确认接手。')
      if (!n.criteria) warn(n, 'criteria', '缺少完成条件。')
      if (n.pending) warn(n, 'changed', '要求或前置结果已变更，旧结论待复查。')
      if (n.state === 'done' && incomplete(n))
        warn(n, 'evidence', '请补充负责人、验收条件、验证结果或指定复核人的结论。')
      if (gaps.length && ['doing', 'review', 'done'].includes(n.state))
        warn(n, 'conflict', '前置尚未通过，当前进度需要核实。')
      if (n.owner && n.reviewer === n.owner)
        warn(n, 'self', '负责人和复核人相同，仅算自查。如果要求独立复核，请另行安排。')
      if (n.verdict === 'revise') warn(n, 'revise', '复核要求调整，请按意见补齐后再核对。')
      if (s === 'review' && !n.reviewer) warn(n, 'reviewer', '请安排复核人。')
      if (s !== 'done' && !n.next) warn(n, 'next', '缺少可执行的下一步。')
      const due = parseDate(n.due),
        start = parseDate(n.updated)
      if (s !== 'done' && due !== null && due < now) warn(n, 'overdue', '已过约定日期 ' + n.due + '。')
      if (
        start !== null &&
        ['wait', 'block', 'offered', 'review', 'check'].includes(s) &&
        now - start >= 7 * 86400000
      )
        warn(n, 'stale', '等待已有 ' + Math.floor((now - start) / 86400000) + ' 天未更新，请核对。')
    }
    return { ...g, status, missing, issues, asOf }
  }
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  // Record material changes once. The previous work and its evidence remain recoverable.
  function revise(
    previous,
    draft,
    { reason, scope, ack = [], at = new Date().toISOString(), date = today() } = {},
  ) {
    const before = snapshot(previous),
      next = snapshot(draft)
    const prev = graph(before.items),
      g = graph(next.items)
    const changed = new Set(),
      roots = new Set(),
      direct = new Set()
    const goal = before.purpose !== next.purpose
    if (goal) {
      const targets = scope ?? next.items.map((n) => n.id)
      if (
        !Array.isArray(targets) ||
        (!targets.length && next.items.length) ||
        targets.some((id) => !g.byId.has(id))
      )
        throw Error('请指定受影响的事项')
      for (const id of targets) {
        direct.add(id)
        roots.add(id)
      }
    }
    for (const n of next.items) {
      const old = prev.byId.get(n.id)
      n.pending = !!old?.pending
      if (!old) {
        changed.add(n.id)
        n.updated = n.updated || date
        continue
      }
      if (!eq(n, old)) changed.add(n.id)
      if (['name', 'needs', 'criteria', 'base', 'verify', 'version'].some((k) => !eq(n[k], old[k]))) {
        direct.add(n.id)
        roots.add(n.id)
      }
      if (
        (old.state === 'done' || old.state === 'review') &&
        ['state', 'output', 'proof', 'review', 'reviewer', 'verdict'].some((k) => n[k] !== old[k])
      )
        roots.add(n.id)
      if (
        old.state === 'done' &&
        n.state === 'done' &&
        (n.proof !== old.proof ||
          n.output !== old.output ||
          n.reviewer !== old.reviewer ||
          n.verdict !== old.verdict ||
          !eq(n.verified, old.verified))
      )
        direct.add(n.id)
      if (
        old.owner !== n.owner &&
        n.state !== 'offered' &&
        n.state !== 'todo' &&
        (!n.owner || n.state === old.state)
      )
        throw Error('换人后请先标记待接手，或明确登记新的接手状态。')
    }
    for (const n of before.items)
      if (!g.byId.has(n.id)) {
        changed.add(n.id)
        roots.add(n.id)
      }
    const impacted = new Set([...direct, ...prev.downstream([...roots]), ...g.downstream([...roots])])
    for (const n of next.items) {
      if (
        impacted.has(n.id) &&
        prev.byId.has(n.id) &&
        (!['todo', 'offered', 'accepted'].includes(n.state) || n.proof || n.review)
      )
        n.pending = true
      if (ack.includes(n.id)) {
        if (
          !n.pending ||
          !n.proof ||
          !n.criteria ||
          !n.review ||
          n.review === prev.byId.get(n.id)?.review ||
          n.verdict === 'revise' ||
          (n.reviewer && n.verdict !== 'pass')
        )
          throw Error('复查时请补充依据、完成条件和新的复查意见，有指定复核人时还需明确通过。')
        n.pending = false
        changed.add(n.id)
      }
      if (changed.has(n.id) || n.pending !== prev.byId.get(n.id)?.pending) n.updated = date
    }
    const check = analyze(next, date)
    for (const n of next.items) {
      const old = prev.byId.get(n.id)
      if (ack.includes(n.id) && check.missing.get(n.id).length)
        throw Error('前置事项尚未完成，不能确认复查。')
      if (old && n.state === 'done' && old.state !== 'done' && n.proof === old.proof && !ack.includes(n.id))
        throw Error('请补充本次完成结果或核对依据。')
      if (n.state === 'done' && old?.state !== 'done' && check.status.get(n.id) !== 'done')
        throw Error('完成前请先核实前置、负责人、完成条件、依据和复核意见。')
    }
    if (
      !changed.size &&
      !goal &&
      before.title === next.title &&
      before.place === next.place &&
      eq(before.stages, next.stages)
    )
      return previous
    const record = {
      before,
      at,
      reason: required(reason, '变更说明'),
      changed: [...changed],
      affected: [...impacted].filter((id) => g.byId.has(id)),
    }
    return { ...next, revision: before.revision + 1, history: [...previous.history, record] }
  }
  const line = (s) =>
    s
      .replace(/\s+/g, ' ')
      .replace(/[。；]+$/, '')
      .trim()
  function handoff(doc, g = analyze(doc)) {
    const names = (ids) => ids.map((id) => g.byId.get(id).name).join('、')
    const facts = [],
      actions = [],
      assignments = []
    for (const id of g.order) {
      const n = g.byId.get(id),
        s = g.status.get(id)
      const who = n.owner || '负责人待定'
      assignments.push(
        n.id +
          ' ' +
          n.name +
          '（' +
          who +
          '，' +
          (n.state === 'offered' ? '待接手' : labels[s]) +
          '）' +
          (n.base ? ' 基线 ' + n.base : '') +
          (n.writes.length ? ' 独占 ' + n.writes.join('、') : '') +
          (n.output ? ' 见' + n.output : ''),
      )
      if (s === 'done') facts.push(n.name + (n.reviewer === n.owner ? '已自查，' : '已核对，') + n.proof)
      else if (s === 'block') {
        facts.push(
          n.name + '等待' + names(g.missing.get(id)) + (n.proof ? '，原记录为「' + n.proof + '」' : ''),
        )
        if (n.state === 'offered') actions.push('确认' + who + '是否接手' + n.name)
      } else {
        if (n.proof) facts.push(n.name + '（' + labels[s] + '）记录为「' + n.proof + '」')
        actions.push(
          (s === 'offered' ? '确认' + who + '是否接手' : s === 'review' ? n.reviewer || '复核人待定' : who) +
            (n.due ? '（' + n.due + '）' : '') +
            ' · ' +
            (s === 'check'
              ? '重新核对' + n.name
              : s === 'offered'
                ? n.name + (n.next ? '。安排建议为「' + n.next + '」' : '')
                : n.next || n.name),
        )
      }
      if (n.verify) facts.push(n.id + ' 验证命令「' + n.verify + '」')
      if (n.delivery) facts.push(n.name + '交付记录为「' + n.delivery + '」')
    }
    const conflicts = g.issues.filter((e) => e.code === 'write-conflict')
    if (conflicts.length)
      actions.unshift('先解决写入冲突，' + conflicts.map((e) => e.id + ' ' + e.message).join('；'))
    return [
      '目标｜' + doc.title + '（第 ' + doc.revision + ' 版） ' + (doc.purpose || '目标待确认'),
      '位置与归属｜' + (doc.place || '仓库位置待补') + '。' + assignments.join('；'),
      '依据与缺口｜' + (facts.map(line).join('；') || '暂无已核实依据'),
      '下一步｜' +
        (actions.map(line).join('；') ||
          (doc.items.length ? '核对集成提交、验收与发布状态。' : '先明确分工。')),
    ]
      .map((s) => s.replace(/\s+/g, ' '))
      .join('\n')
  }
  function markdown(doc, g = analyze(doc)) {
    const esc = (s) =>
      s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/([\\\[\]_*|#\x60])/g, '\\$1')
        .replace(/\r?\n/g, ' ')
    const rows = [
      '# ' + esc(doc.title) + ' · 第 ' + doc.revision + ' 版',
      esc(doc.purpose),
      '## 四行交接',
      ...handoff(doc, g).split('\n').map(esc),
      '## 任务与交付',
    ]
    for (const id of g.order) {
      const n = g.byId.get(id)
      rows.push(
        '### ' + esc(n.id + ' · ' + n.name + ' · ' + labels[g.status.get(id)]),
        [
          ['负责人', n.owner],
          ['代码基线', n.base],
          ['采用需求版本', n.version],
          ['已验范围', n.verified.join('、')],
          ['对外验证摘要', n.publicEvidence],
          ['当前独占文件', n.writes.join('、')],
          ['验证命令', n.verify],
          ['约定时间', n.due],
          ['前置', n.needs.join('、')],
          ['完成条件', n.criteria],
          ['改动与产物', n.output || doc.place],
          ['依据', n.proof],
          [n.reviewer && n.owner === n.reviewer ? '自查人' : '复核人', n.reviewer],
          ['复核意见', n.review],
          ['复核结论', n.verdict === 'pass' ? '通过' : n.verdict === 'revise' ? '需调整' : ''],
          ['合入与发布', n.delivery],
          ['下一步', n.next],
        ]
          .map(([k, v]) => '- ' + k + '｜' + esc(v || '未记录'))
          .join('\n'),
      )
    }
    rows.push(
      '## 巡检 · ' + g.asOf,
      g.issues.map((i) => '- ' + esc((i.id ? i.id + ' · ' : '') + i.message)).join('\n') ||
        '本次巡检没有提醒，仍需核对实际 diff 和测试结果。',
      '## 历史',
    )
    for (const h of [...doc.history].reverse())
      rows.push(
        esc(
          h.at +
            ' · 第 ' +
            h.before.revision +
            ' 版之后 · ' +
            h.reason +
            ' · 影响 ' +
            (h.affected.join('、') || '无后续事项'),
        ),
      )
    return rows.join('\n\n') + '\n'
  }
  return { read, snapshot, graph, analyze, revise, states, labels, markdown, handoff, today }
})()
if (typeof module !== 'undefined') module.exports = Relay
