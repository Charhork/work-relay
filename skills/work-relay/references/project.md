# 项目图谱 · 给项目使用者看的入口

先展示整个项目有哪些模块和功能，再回答某项功能能否使用、验证到哪里、还有什么阻塞。完整清单来自项目结构，不能只从在途任务推测。技术人员查代码、文件占用和命令时，另开[开发图谱](map.md)。

## 两个对话各写一份

**规划对话**维护 `project.json`。先看项目介绍、实际导航、路由、模块边界、配置开关、设计约定和原需求。按用户可感知的领域和功能归类，写清用途、入口、当前版本所需的验收范围以及相关任务编号。保留已完成的功能、规划项、没有任务的旧功能。不要把示例目录照搬到真实项目。功能与任务通过编号关联，可多对多。依赖和关联只在有产品或代码依据时填写。

**派发对话**维护 `work-relay.json` 的实际进度。沿用同一份开发看板数据，按真实结果填写采用的需求版本、已验范围和允许公开的验证摘要。每次进度变化更新这份当前记录。使用已有看板时，由 B 统一生成这份投影，避免在项目图谱再维护一份百分比。不要把内部日志、个人信息或未公开的结论放入对外摘要。

## 最小示例

规划侧的目录可以这样写。

```json
{
  "title": "代码检索",
  "description": "按文件或符号查找代码。",
  "modules": [{
    "id": "search", "domain": "代码浏览", "name": "搜索",
    "description": "按关键词浏览匹配结果。",
    "features": [
      {"id":"pages","name":"翻页","description":"加载下一页，末页停止请求。","entry":"搜索 → 结果列表","tasks":[{"id":"API-1","version":"v2","scope":["正常翻页","末页停止"]}]},
      {"id":"saved","name":"保存搜索","description":"保存常用筛选条件。","planned":true},
      {"id":"filters","name":"文件过滤","description":"按文件类型筛选。"}
    ]
  }]
}
```

派发侧的[开发记录](map.md)可包含下面这条任务。只验过正常翻页时，用户看到「部分通过」和仍缺的末页验证。

```json
{
  "title":"搜索开发看板","purpose":"复验用户搜索路径","place":"search-app",
  "items":[{"id":"API-1","name":"验证分页","owner":"接口负责人","state":"done","criteria":"验证正常翻页","proof":"接口契约测试通过","version":"v2","verified":["正常翻页"],"publicEvidence":"翻页用例已通过，末页仍需联验。"}]
}
```

- 模块与功能分别使用全项目唯一的稳定 ID，不随显示名称变化。模块可以用 `related` 列出关联模块的 ID。在功能的可选 `decision` 字段里只写可公开的决定，显示在「进展与决策」中。功能 `tasks` 里，同一个任务在该功能下的版本必须一致，重复范围会合并。
- `version` 是采用的需求版本，`revision` 是整份开发记录的修订次数。验证范围按同名条目精确匹配，`verified` 只填实际通过的部分。
- 所有关联任务都要匹配目标版本，依赖和工程验收通过，且范围齐全、有公开摘要，功能才计入通过数。缺少摘要、证据或关联信息时保留待核对状态。功能的工程通过不代表已发布、已开启或已走完用户验收。
- 统计按功能数计算，包含规划和未关联功能。未关联的任务只显示数量。完成一条共用任务不能独自证明多个功能全部通过。

## 使用方式

以下命令从仓库根目录运行，使用 Node.js 22。安装 Skill 后按实际目录调整脚本路径。

```sh
node skills/work-relay/scripts/project.cjs docs/relay/project.json docs/relay/work-relay.json project.html
node skills/work-relay/scripts/project.cjs docs/relay/project.json docs/relay/work-relay.json --live
```

第一条生成可分享的独立 HTML。文件内含生成时的公开视图，关闭前可另存快照，之后不会跟随开发记录变化。第二条启动本机只读预览，打开终端打印的网址。页面可见时每 3 秒检查两份文件，回到页面时立即检查。更新不会把当前模块和功能重置到首页。读取失败会提示并保留上次结果。按 Ctrl+C 停止。

让两边引用同一对稳定路径。每次修订先用 `render.cjs` 的 `--previous` 生成候选，再核对基线和结果，由派发方将候选 JSON 更新到约定的当前路径。只改另一个输出目录或聊天内容不会触发同步。服务不扫描 Git、Markdown 或聊天，不会替任何人执行命令。

也可用 `node skills/work-relay/scripts/render.cjs docs/relay/work-relay.json out --project docs/relay/project.json` 从同一份进度一次导出两张图。`out/project.html` 是用户图谱；`out/work-relay.html` 为开发图谱，含全部内部记录。公开图只带目录、明确公开的摘要、任务与前置编号、版本、更新日期和相关进度，共享前仍要检查这些字段。
