#!/usr/bin/env node
// No dependencies or network access. The same logic runs in the saved page.
const { readFileSync, writeFileSync, existsSync, mkdirSync } = require('node:fs')
const path = require('node:path')
const Relay = require('./relay.cjs')
const source = (file) => readFileSync(path.join(__dirname, file), 'utf8')
function page(docs) {
  const slots = {
    STYLE: source('style.css'),
    DATA: JSON.stringify(docs).replace(/</g, '\\u003c'),
    CORE: source('relay.cjs'),
    APP: source('view.js'),
  }
  return source('template.html').replace(/@@(STYLE|DATA|CORE|APP)@@/g, (_, name) => slots[name])
}
function main(args) {
  const [input, dest, ...rest] = args
  if (!input || !dest)
    throw Error('用法：node render.cjs 任务.json 输出目录 [--previous 旧版.json --reason 变更说明]')
  const opt = {}
  for (let i = 0; i < rest.length; i += 2) {
    if (!['--previous', '--reason', '--ack', '--scope', '--project'].includes(rest[i]) || !rest[i + 1])
      throw Error('参数或取值不完整')
    opt[rest[i]] = rest[i + 1]
  }
  const load = (file) => JSON.parse(readFileSync(file, 'utf8'))
  let docs
  if (input === '--examples') {
    if (rest.length) throw Error('示例模式无需变更参数')
    docs = ['pagination', 'retry', 'ownership'].map((name) =>
      Relay.read(JSON.parse(source('../examples/' + name + '.json'))),
    )
  } else {
    const raw = load(input)
    if (opt['--previous']) {
      const old = Relay.read(load(opt['--previous']))
      if (raw.revision !== old.revision)
        throw Error('请从上一版 JSON 复制草稿并保留 revision，确认基线后再更新。')
      docs = [
        Relay.revise(old, raw, {
          reason: opt['--reason'],
          scope: opt['--scope']?.split(','),
          ack: opt['--ack']?.split(',') || [],
        }),
      ]
    } else {
      if (Object.keys(opt).some((k) => k !== '--project')) throw Error('更新记录时需要 --previous')
      docs = [Relay.read(raw)]
    }
  }
  const files = { 'work-relay.html': page(docs) }
  if (opt['--project'] || input === '--examples') {
    const Project = require('./project.cjs')
    const overview =
      input === '--examples'
        ? Project.readPair(
            path.join(__dirname, '../examples/project/project.json'),
            path.join(__dirname, '../examples/project/work-relay.json'),
          )
        : Project.summarize(load(opt['--project']), docs[0])
    files['project.html'] = Project.page(overview)
  }
  if (input !== '--examples') {
    const doc = docs[0],
      g = Relay.analyze(doc)
    files['work-relay.json'] = JSON.stringify(doc, null, 2) + '\n'
    files['work-relay.md'] = Relay.markdown(doc, g)
    files['handoff.txt'] = Relay.handoff(doc, g) + '\n'
    console.log(
      '第 ' + doc.revision + ' 版，' + doc.items.length + ' 项工作，' + g.issues.length + ' 条巡检提醒。',
    )
  }
  mkdirSync(dest, { recursive: true })
  for (const name of Object.keys(files))
    if (existsSync(path.join(dest, name))) throw Error(name + ' 已存在，请使用新的输出目录。')
  for (const [name, body] of Object.entries(files)) writeFileSync(path.join(dest, name), body, { flag: 'wx' })
  if (files['project.html']) console.log(path.resolve(dest, 'project.html'))
  console.log(path.resolve(dest, 'work-relay.html'))
}
if (require.main === module) {
  try {
    main(process.argv.slice(2))
  } catch (err) {
    console.error(err.message)
    process.exitCode = 1
  }
}
module.exports = { page }
