# 从开发看板生成依赖图

查看整个产品的模块和功能请用[项目图谱](project.md)。两张图共用开发记录，开发图谱包含内部细节。

派发对话维护一个仓库的当前开发记录。规划对话从需求卡提供编号、版本、验收条件和复验结论。已有看板就沿用，图谱是它的可视化快照。若用 JSON 作看板，派发方统一合入变更，其他会话只回传各自的结果。

## 输入示例

```json
{
  "title": "REQ-012 · 搜索结果翻页",
  "purpose": "需求 v2，末页返回 nextCursor: null，页面停止发起请求。",
  "place": "search-app / feature/pagination",
  "items": [
    {"id":"api","name":"实现游标接口","owner":"后端 Agent","state":"doing","base":"feature/pagination","writes":["api/search.ts"],"criteria":"末页显式返回 null","verify":"pnpm test search-api","next":"补空结果与末页契约测试"},
    {"id":"e2e","name":"从搜索页联验","owner":"派发对话","needs":["api"],"criteria":"滚动到末页后不再请求","next":"对照网络记录复验"}
  ]
}
```

[接口与前端并行](../examples/pagination.json) · [请求取消回归](../examples/retry.json) · [共享路由文件冲突](../examples/ownership.json)。这些仓库、路径和命令用于演练，实际使用请从目标仓库取证。

## 生成与修订

以下命令从技能目录运行，使用 Node.js 22。实际使用时将脚本解析到技能安装位置，输入、输出放在项目允许的位置。

```sh
node scripts/render.cjs examples/pagination.json demo-v1
node scripts/render.cjs --examples demos
```

第一条输出 `work-relay.html`、`work-relay.json`、`work-relay.md` 和 `handoff.txt`。第二条分别生成三个开发案例的任务图，以及 Work Relay 项目自身的用户图谱。输出目录有同名文件时停止，保留原成果。

将最新的 `work-relay.json` 复制为草稿，仅修改发生变化的事实，保留编号和原 `revision`。下例假设修改只影响服务端，`T2` 沿用分页案例中的编号。

```sh
node scripts/render.cjs draft.json demo-v2 --previous demo-v1/work-relay.json --reason "增加服务端查询次数限制" --scope T2
```

- `purpose` 改变时默认对全部任务评估影响，`--scope T2,T3` 指定目标变化直接影响的编号。条件、代码基线、验证命令、依赖和已交付结果的变化会单独计算。程序沿变更前后的依赖图标记需复查的工作，保留旧证据。
- 复查完成后，在新草稿写下实际结果与新的 `review`。指定复核人时还需其明确通过，记录 `verdict` 为 `pass`。在下一次修订时用 `--ack T2` 确认复查，前项未通过时不能解除后项复查。多个编号用英文逗号分隔。
- `revision` 是协作记录版本。需求版本写进任务卡与 `purpose`，代码版本写进 `base` 或 `proof`。三者分别核对。两个副本即使版本号相同也要检查分支、提交和在途差异。
- HTML 修改后需另存或导出 JSON。角色筛选只控制显示，所有快照都保留完整历史，分享前检查敏感信息。

## 字段

顶层 `title` 和 `items` 必填。允许从空数组开始。用 `purpose` 记录需求版本和验收目标，`place` 记录仓库与工作副本，`stages` 可选，按依赖深度命名各列。

| 任务字段 | 如何填写 |
| --- | --- |
| `id`、`name` | 必填文字。固定编号和工作包名称，修订不换号。 |
| `needs` | 前置编号数组。只记录真正阻止实施或验收的依赖。禁止环、未知编号和重复引用。 |
| `owner`、`base` | 唯一写入方和分支、提交或可复现快照。尚未确认接手时用 `offered`。 |
| `writes` | 当前独占文件的仓库相对路径数组。每个路径对应一个文件。交还后显式移除，已改文件留在 `output`。 |
| `version`、`verified`、`publicEvidence` | 对应的需求版本、已验范围文字数组、可公开的验证摘要。需要用户图谱时填写，公开摘要不得含内部日志。 |
| `state` | `todo` 待开始、`offered` 待接手、`accepted` 已接手、`doing` 进行中、`wait` 待确认、`review` 待复核、`done` 已完成。受阻与待复查由程序推导。 |
| `criteria`、`verify`、`proof` | 验收条件、可复验命令、该版本的真实结果及未验范围。命令作为文字显示，不会被图谱执行。 |
| `output`、`delivery`、`next` | 改动位置及产物、实际合入与发布状态、下一步。 |
| `reviewer`、`review`、`verdict` | 复核人、意见与结论。明确通过写 `pass`，要求返工写 `revise`。同人只算自测。 |
| `due`、`updated` | 期限与上次变动日期。仅 YYYY-MM-DD 参与日期计算。 |
| `format`、`revision`、`history`、`pending` | 格式版本、记录版本、历史与复查标记，由生成器维护。 |

写入冲突按同一份记录里不同负责人声明的相同文件路径提示。比较时统一斜杠、去掉开头的 `./`，区分大小写。没有目录递归、通配符或跨副本锁。遇到提醒，由派发方先核对实际 diff 和原负责人是否释放，再调整归属。
