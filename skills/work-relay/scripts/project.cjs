#!/usr/bin/env node
// A and B write separate files. Only the public projection leaves this process.
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const Relay = require('./relay.cjs')

const required = (value, field) => {
  if (typeof value !== 'string' || !value.trim()) throw Error(field + ' 必须是非空文字')
  return value.trim()
}
function ids(values, field) {
  if (!Array.isArray(values)) throw Error(field + ' 必须是编号数组')
  return [...new Set(values.map((v) => required(v, field)))]
}
function unique(list, key, scope) {
  const seen = new Set()
  for (const item of list) {
    if (seen.has(item[key])) throw Error(scope + ' 编号重复：' + item[key])
    seen.add(item[key])
  }
}
function featureState(states, planned) {
  if (!states.length) return planned ? 'planned' : 'unlinked'
  if (states.every((s) => s === 'done')) return 'done'
  for (const s of [
    'missing',
    'outdated',
    'unpublished',
    'check',
    'block',
    'partial',
    'wait',
    'review',
    'doing',
    'offered',
    'accepted',
  ]) {
    if (states.includes(s)) return s
  }
  return states.includes('done') ? 'partial' : 'todo'
}
// One feature can require several slices from the same task. Never double-count them.
function linkFeature(f, g, linked) {
  const refs = new Map()
  if (f.tasks !== undefined && !Array.isArray(f.tasks)) throw Error('tasks 应为关联数组')
  for (const link of f.tasks ?? []) {
    const id = required(link.id, '任务 ID'),
      version = required(link.version, '目标版本')
    if (refs.has(id) && refs.get(id).version !== version) throw Error(id + ' 在同一功能下不能对应两个版本')
    const scope = ids(link.scope, '验收范围')
    if (!scope.length) throw Error(id + ' 缺少验收范围')
    refs.set(id, { id, version, scope: [...new Set([...(refs.get(id)?.scope || []), ...scope])] })
    linked.add(id)
  }
  const tasks = Array.from(refs.values(), (ref) => {
    const n = g.byId.get(ref.id)
    if (!n)
      return { ...ref, status: 'missing', actual: '', verified: [], waiting: [], evidence: '', updated: '' }
    const matched = n.version === ref.version
    let status = g.status.get(n.id)
    const verified =
      matched && !n.pending && n.proof && n.publicEvidence && status !== 'check' && status !== 'block'
        ? ref.scope.filter((s) => n.verified.includes(s))
        : []
    if (!matched) status = n.version ? 'outdated' : 'missing'
    else if (status === 'done' && !n.publicEvidence) status = 'unpublished'
    else if (status === 'done' && verified.length !== ref.scope.length)
      status = verified.length ? 'partial' : 'check'
    return {
      ...ref,
      status,
      actual: n.version,
      verified,
      waiting: g.missing.get(n.id),
      evidence: n.publicEvidence,
      updated: n.updated,
    }
  })
  tasks.sort((a, b) => b.updated.localeCompare(a.updated))
  return {
    id: required(f.id, '功能 ID'),
    name: required(f.name, '功能名称'),
    description: required(f.description, '功能说明'),
    entry: f.entry ? required(f.entry, '使用入口') : '',
    decision: f.decision ? required(f.decision, '公开决策') : '',
    tasks,
    status: featureState(
      tasks.map((t) => t.status),
      f.planned === true,
    ),
  }
}
function summarize(catalog, board) {
  if (!Array.isArray(catalog?.modules) || !catalog.modules.length) throw Error('项目至少需要一个模块')
  const doc = Relay.read(board)
  const g = Relay.analyze(doc)
  const linked = new Set()
  const modules = catalog.modules.map((m) => {
    const id = required(m.id, '模块 ID')
    if (!Array.isArray(m.features)) throw Error(id + ' 缺少 features 数组')
    const features = m.features.map((f) => linkFeature(f, g, linked))
    return {
      id,
      name: required(m.name, '模块名称'),
      description: required(m.description, '模块说明'),
      domain: required(m.domain, '模块领域'),
      related: ids(m.related ?? [], '关联模块'),
      features,
      passed: features.filter((f) => f.status === 'done').length,
    }
  })
  unique(modules, 'id', '模块')
  for (const m of modules)
    for (const id of m.related) {
      if (id === m.id || !modules.some((other) => other.id === id))
        throw Error(m.name + ' 的关联模块无效：' + id)
    }
  const features = modules.flatMap((m) => m.features)
  unique(features, 'id', '功能')
  return {
    title: required(catalog.title, '项目名'),
    description: required(catalog.description, '项目说明'),
    revision: doc.revision,
    modules,
    total: features.length,
    passed: features.filter((f) => f.status === 'done').length,
    unmapped: doc.items.filter((n) => !linked.has(n.id)).length,
  }
}
const template = fs.readFileSync(path.join(__dirname, 'project.html'), 'utf8')
function page(model, live = false) {
  const data = JSON.stringify({ model, live, generated: new Date().toISOString() }).replace(/</g, '\\u003c')
  return template.replace('@@PROJECT@@', () => data)
}
function readPair(catalog, board) {
  const load = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))
  return summarize(load(catalog), load(board))
}
function serve(catalog, board) {
  // Validate both inputs before announcing the preview.
  readPair(catalog, board)
  const server = http.createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; connect-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    )
    const send = (code, type, body) => {
      res.writeHead(code, { 'Content-Type': type + '; charset=utf-8' })
      res.end(body)
    }
    if (req.headers.host !== '127.0.0.1:' + server.address().port) return send(403, 'text/plain', '仅限本机')
    if (req.method !== 'GET') return send(405, 'text/plain', '只读')
    if (!['/', '/progress.json'].includes(req.url)) return send(404, 'text/plain', '未找到')
    try {
      const model = readPair(catalog, board)
      if (req.url === '/') return send(200, 'text/html', page(model, true))
      return send(200, 'application/json', JSON.stringify(model))
    } catch {
      return send(503, 'text/plain', '请检查模块目录和开发记录。')
    }
  })
  server.listen(0, '127.0.0.1', () => console.log('项目图谱 http://127.0.0.1:' + server.address().port + '/'))
  return server
}
if (require.main === module) {
  try {
    const [catalog, board, output] = process.argv.slice(2)
    if (!catalog || !board || !output)
      throw Error('用法：node project.cjs project.json work-relay.json project.html 或 --live')
    if (output === '--live') serve(catalog, board)
    else {
      const model = readPair(catalog, board)
      fs.writeFileSync(output, page(model), { flag: 'wx' })
      console.log(
        path.resolve(output),
        model.modules.length + ' 个模块，' + model.passed + '/' + model.total + ' 项功能工程验证通过',
      )
    }
  } catch (e) {
    console.error(e.message)
    process.exitCode = 1
  }
}
module.exports = { summarize, page, readPair, serve }
