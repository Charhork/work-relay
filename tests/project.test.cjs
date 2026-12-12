const test = require('node:test')
const assert = require('node:assert/strict')
const Relay = require('../skills/work-relay/scripts/relay.cjs')
const { summarize, page } = require('../skills/work-relay/scripts/project.cjs')
const card = (id, tasks = []) => ({ id, name: id, description: '用户能完成的操作', tasks })
const link = (id = 'api', scope = ['首屏', '末页']) => ({ id, version: 'v2', scope })
const project = (features) => ({
  title: '分页',
  description: '用户端',
  modules: [{ id: 'search', domain: '查询', name: '搜索', description: '查找项目', features }],
})
const task = (id = 'api', extra = {}) => ({
  id,
  name: '内部任务名称',
  version: 'v2',
  verified: ['首屏', '末页'],
  owner: '开发者',
  state: 'done',
  criteria: '内部验收条件',
  proof: '内部结果',
  publicEvidence: '通过了边界测试',
  ...extra,
})
const board = (...items) => ({ title: '开发版', items })
const state = (m) => m.modules[0].features[0].status

test('完整功能目录包括规划、未关联、任务缺失和部分通过；按功能计数', () => {
  const f = project([
    card('未关联'),
    { ...card('尚未开始'), planned: true },
    card('联验', [link('missing')]),
    card('首屏', [link('api', ['首屏'])]),
    card('完整分页', [link()]),
  ])
  const m = summarize(f, board(task('api', { verified: ['首屏'] }), task('other')))
  assert.deepEqual(
    m.modules[0].features.map((x) => x.status),
    ['unlinked', 'planned', 'missing', 'done', 'partial'],
  )
  assert.deepEqual([m.passed, m.total, m.unmapped], [1, 5, 1])
})
test('同任务重复关联去重，只有所有切片与每个依赖任务通过才算整项通过', () => {
  const f = project([card('列表', [link('api', ['首屏']), link('api', ['末页']), link('ui')])])
  const m = summarize(f, board(task(), task('ui', { state: 'review' })))
  assert.equal(m.modules[0].features[0].tasks.length, 2)
  assert.equal(m.passed, 0)
  assert.equal(summarize(f, board(task(), task('ui'))).passed, 1)
  assert.equal(summarize(f, board(task('api', { verified: ['首屏'] }), task('ui'))).passed, 0)
})
test('旧版本、缺证据、上游阻塞、重开复查都不能算当前版本完成', () => {
  const f = project([card('查询', [link()])])
  for (const [delta, result] of [
    [{ version: 'v1' }, 'outdated'],
    [{ version: '' }, 'missing'],
    [{ proof: '' }, 'check'],
    [{ publicEvidence: '' }, 'unpublished'],
    [{ pending: true }, 'check'],
    [{ verified: [] }, 'check'],
  ]) {
    assert.equal(state(summarize(f, board(task('api', delta)))), result)
  }
  const m = summarize(f, board(task('api', { needs: ['server'] }), task('server', { state: 'doing' })))
  assert.equal(state(m), 'block')
  assert.deepEqual(m.modules[0].features[0].tasks[0].waiting, ['server'])
})
test('目录与进度独立；同一记录修订后，关联功能重新汇总', () => {
  const base = Relay.read(board(task()))
  const f = project([card('列表', [link()])])
  assert.equal(summarize(f, base).passed, 1)
  const next = Relay.revise(base, board(task('api', { base: '新提交' })), { reason: '修复' })
  assert.equal(summarize(f, next).passed, 0)
  assert.equal(summarize(f, next).revision, 2)
})
test('用户页不内嵌开发路径、原始日志、命令、负责人和历史', () => {
  const f = project([card('列表', [link()])])
  const data = board(
    task('api', {
      verify: '内部测试命令',
      output: '内部位置',
      writes: ['private/file'],
      publicEvidence: '公开内容</script><img>',
    }),
  )
  const html = page(summarize(f, data))
  for (const internal of [
    '内部任务名称',
    '内部测试命令',
    '内部位置',
    'private/file',
    '内部结果',
    '开发者',
    '内部验收条件',
    '</script><img>',
  ])
    assert(!html.includes(internal))
  assert(html.includes('公开内容'))
})
test('目录中重复编号、缺失关联模块、空范围与冲突版本会明确报错', () => {
  for (const f of [
    project([card('a'), card('a')]),
    project([card('a', [link('api', [])])]),
    project([card('a', [link(), { ...link(), version: 'v1' }])]),
  ])
    assert.throws(() => summarize(f, board()))
  const f = project([])
  f.modules[0].related = ['bad']
  assert.throws(() => summarize(f, board()), /关联模块/)
})
test('开发图谱的版本、公开证据和验收范围可以往返', () => {
  const item = task('api', { verified: ['首屏', '首屏'], publicEvidence: '已核实首屏' })
  const d = Relay.read(board(item))
  assert.deepEqual(d.items[0].verified, ['首屏'])
  assert.deepEqual(Relay.read(JSON.parse(JSON.stringify(d))), d)
  assert.match(Relay.markdown(d), /已核实首屏/)
})
