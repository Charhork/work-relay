const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync, writeFileSync, mkdtempSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { execFileSync } = require('node:child_process')
const R = require('../skills/work-relay/scripts/relay.cjs')
const { page } = require('../skills/work-relay/scripts/render.cjs')
const done = (id, needs = []) => ({
  id,
  name: '任务' + id,
  owner: '开发 Agent',
  criteria: '字段与接口契约一致',
  state: 'done',
  needs,
  proof: '契约测试通过',
})
const work = (items) => R.read({ title: '接口联调', purpose: '按契约实现', place: 'src/client.ts', items })
const update = (doc, fn, opt = {}) => {
  const draft = structuredClone(doc)
  fn(draft)
  return R.revise(doc, draft, { reason: '复核变更', date: '2026-12-12', at: '2026-12-12T10:00:00Z', ...opt })
}
test('乱序、独立事项与多重依赖只计算一次', () => {
  const doc = work([done('D', ['B', 'C']), done('C', ['A']), done('A'), done('B', ['A']), done('E')])
  const g = R.analyze(doc)
  assert.equal(g.depth.get('D'), 2)
  assert.deepEqual(new Set(g.downstream(['A'])), new Set(['B', 'C', 'D']))
  assert.equal(g.status.get('D'), 'done')
  assert.equal(R.analyze(work([])).issues[0].code, 'empty')
  assert.equal(R.analyze(work([done('A')])).depth.get('A'), 0)
})
test('拒绝重复编号、悬空引用、循环与损坏的历史', () => {
  assert.throws(() => work([done('A'), done('A')]), /重复编号/)
  assert.throws(() => work([done('B', ['A'])]), /缺少前置/)
  assert.throws(() => work([done('A', ['B']), done('B', ['A'])]), /循环/)
  assert.throws(() => work([{ ...done('A'), state: 'constructor' }]), /进度/)
  assert.throws(() => R.read({ ...work([]), history: [{ before: work([]) }] }), /版本顺序/)
  assert.throws(() => work([{ ...done('A'), due: '2026-02-29' }]), /日期/)
})
test('上游证据变化使传递依赖待复查，独立支线仍通过，历史不丢失', () => {
  const base = work([done('A'), done('B', ['A']), done('C', ['B']), done('D')])
  const doc = update(base, (d) => (d.items[0].proof = '字段已变化'))
  assert.equal(doc.revision, 2)
  assert.deepEqual(doc.history[0].before, R.snapshot(base))
  assert.equal(doc.items[1].proof, base.items[1].proof)
  assert.equal(R.analyze(doc).status.get('A'), 'check')
  assert.equal(R.analyze(doc).status.get('C'), 'block')
  assert.equal(R.analyze(doc).status.get('D'), 'done')
  assert.deepEqual(doc.history[0].affected, ['A', 'B', 'C'])
  assert.throws(() => update(doc, (d) => (d.items[1].review = '先复核 B'), { ack: ['B'] }), /前置/)
  const confirmed = update(doc, (d) => (d.items[0].review = '已复验新字段'), { ack: ['A'] })
  assert.equal(R.analyze(confirmed).status.get('A'), 'done')
  assert.equal(R.analyze(confirmed).status.get('B'), 'check')
  assert.deepEqual(R.read(JSON.parse(JSON.stringify(confirmed))), confirmed)
  assert.strictEqual(
    update(confirmed, () => {}),
    confirmed,
  )
})
test('目标局部变化仅影响选定分支，删除前项也要复查', () => {
  const base = work([done('A'), done('B', ['A']), done('C')])
  const d = update(base, (n) => (n.purpose = '更新打包规范'), { scope: ['B'] })
  assert.deepEqual([...R.analyze(d).status.values()].sort(), ['check', 'done', 'done'])
  const del = update(base, (n) => {
    n.items.shift()
    n.items[0].needs = []
  })
  assert.equal(R.analyze(del).status.get('B'), 'check')
})
test('已有依据的已接手工作改条件后不能用旧结论直接关单', () => {
  const base = work([{ ...done('A'), state: 'accepted' }])
  const changed = update(base, (d) => (d.items[0].criteria = '补测空响应'))
  assert.equal(changed.items[0].pending, true)
  assert.throws(() => update(changed, (d) => (d.items[0].state = 'done')), /完成/)
})
test('换手、无人跟进及待接手被依赖阻塞时如实记录', () => {
  const base = work([
    { ...done('A'), state: 'doing' },
    { ...done('B', ['A']), state: 'offered', owner: '前端 Agent' },
  ])
  assert.match(R.handoff(base), /确认前端 Agent是否接手/)
  assert.equal(R.analyze(base).status.get('B'), 'block')
  for (const who of ['', '后端 Agent'])
    assert.throws(() => update(base, (d) => (d.items[0].owner = who)), /换人/)
  const newOwner = update(base, (d) => Object.assign(d.items[0], { owner: '请求 Agent', state: 'offered' }))
  assert.equal(R.analyze(newOwner).status.get('A'), 'offered')
})
test('未复核、缺证据与明确退回均不计完成，合入和发布不能推断', () => {
  const rows = [
    { ...done('1'), proof: '' },
    { ...done('2'), reviewer: '复验 Agent', review: '需调整', verdict: 'revise' },
    { ...done('3'), reviewer: '复验 Agent', review: '已查看' },
  ]
  assert.deepEqual([...R.analyze(work(rows)).status.values()], ['check', 'check', 'check'])
  assert.equal(R.analyze(work([{ ...rows[2], verdict: 'pass' }])).status.get('3'), 'done')
  assert.doesNotMatch(R.handoff(work(rows)), /已合入|已发布|已核对，/)
})
test('巡检识别同名、无人负责、缺下一步、逾期与七天等待，文字日期不误报', () => {
  const doc = work([
    { ...done('A'), state: 'wait', updated: '2026-12-05', due: '2026-12-10', owner: '' },
    { ...done('B'), state: 'todo', name: '任务 A', due: '周四' },
  ])
  const g = R.analyze(doc, '2026-12-12')
  assert.deepEqual(
    new Set(g.issues.map((e) => e.code)),
    new Set(['owner', 'next', 'overdue', 'stale', 'duplicate']),
  )
  assert.equal(g.issues.filter((e) => e.code === 'overdue').length, 1)
  assert(!R.analyze(doc, '2026-12-11').issues.some((e) => e.code === 'stale'))
})
test('交接严格四行，输出页面转义记录，Markdown 保留依据', () => {
  const text = '文件名</script><img src=x> &\n下一行'
  const d = work([{ ...done('a'), proof: text }])
  assert.equal(R.handoff(d).split('\n').length, 4)
  assert(!page([d]).includes('</script><img'))
  assert(R.markdown(d).includes('文件名&lt;/script>'))
})
test('三份示例的汇总不越过缺失依赖，真实待办可接续', () => {
  const [a, b, c] = ['pagination', 'retry', 'ownership'].map((k) =>
    R.read(require('../skills/work-relay/examples/' + k + '.json')),
  )
  assert.equal(R.analyze(a).status.get('T4'), 'block')
  assert.equal(R.analyze(a).status.get('T5'), 'doing')
  assert.equal(R.analyze(b).status.get('T2'), 'offered')
  assert.match(R.handoff(b), /确认请求 Agent是否接手/)
  assert(R.analyze(c).issues.some((e) => e.code === 'write-conflict'))
})
test('命令行生成、接续、检查基线且不覆盖已有结果', (t) => {
  const tmp = mkdtempSync(join(tmpdir(), 'pytest_relay_'))
  t.after(() => rmSync(tmp, { recursive: true, force: true }))
  const cli = (...args) =>
    execFileSync(process.execPath, [join(__dirname, '../skills/work-relay/scripts/render.cjs'), ...args], {
      stdio: 'pipe',
    })
  const path = join(tmp, 'input.json'),
    out = join(tmp, 'out'),
    prev = join(out, 'work-relay.json')
  writeFileSync(path, JSON.stringify(work([done('a')])))
  cli(path, out)
  const model = JSON.parse(readFileSync(prev, 'utf8'))
  assert.equal(readFileSync(join(out, 'handoff.txt'), 'utf8'), R.handoff(model) + '\n')
  assert.equal(readFileSync(join(out, 'work-relay.md'), 'utf8'), R.markdown(model))
  assert.throws(() => cli(path, out))
  model.items[0].proof = '新依据'
  writeFileSync(path, JSON.stringify(model))
  const dest = join(tmp, 'next')
  cli(path, dest, '--previous', prev, '--reason', '收到新信息')
  const next = JSON.parse(readFileSync(join(dest, 'work-relay.json')))
  assert.equal(next.history.length, 1)
  assert(next.items[0].pending)
  assert.throws(() =>
    cli(path, join(tmp, 'bad'), '--previous', join(dest, 'work-relay.json'), '--reason', '旧底稿'),
  )
})

test('受阻记录保留测试边界，待接手的建议不得当成已分派', () => {
  const doc = R.read(require('../skills/work-relay/examples/retry.json'))
  const summary = R.handoff(doc)
  assert.match(summary, /旧用例只覆盖超时/)
  assert.match(summary, /安排建议为「确认写入权/)
})
test('同人复核只计自查，显示独立复核提醒', () => {
  const doc = work([{ ...done('A'), reviewer: '开发 Agent', review: '本人执行', verdict: 'pass' }])
  assert(R.analyze(doc).issues.some((x) => x.code === 'self'))
  assert.match(R.handoff(doc), /已自查/)
  assert.match(R.markdown(doc), /自查人/)
})

test('文件归属按仓库相对路径比对，改为完成也不自动释放', () => {
  const doc = work([
    {
      ...done('API'),
      owner: 'A',
      writes: ['./src/router.ts', 'src/router.ts'],
      base: 'main @ abc',
      verify: 'node --test',
    },
    { ...done('UI'), owner: 'B', state: 'doing', writes: ['src\\router.ts', 'src/ui.ts'] },
  ])
  const conflicts = (d) => R.analyze(d).issues.filter((x) => x.code === 'write-conflict')
  assert.deepEqual(
    conflicts(doc).map((x) => x.id),
    ['API', 'UI'],
  )
  assert.match(R.handoff(doc), /先解决写入冲突/)
  assert.match(R.markdown(doc), /node --test/)
  const released = update(doc, (d) => (d.items[0].writes = []))
  assert.deepEqual(conflicts(released), [])
  assert.equal(R.analyze(released).status.get('API'), 'done')
  assert.deepEqual(released.history[0].before.items[0].writes, ['src/router.ts'])
  assert.deepEqual(conflicts(work(doc.items.map((n) => ({ ...n, owner: 'A' })))), [])
  for (const path of ['../app.ts', '/src/router.ts', 'src/*.ts'])
    assert.throws(() => work([{ ...done('T'), writes: [path] }]), /相对文件路径/)
})
test('切换候选提交或更改验证命令后，旧证据不能直接复用', () => {
  const d = work([done('A'), done('B', ['A']), done('C')])
  for (const k of ['base', 'verify']) {
    const next = update(d, (x) => (x.items[0][k] = 'changed'))
    const states = R.analyze(next).status
    assert.equal(states.get('A'), 'check')
    assert.equal(states.get('B'), 'block')
    assert.equal(states.get('C'), 'done')
  }
})
