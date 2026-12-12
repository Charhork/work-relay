# Work Relay · 双对话协作开发

**在同一个代码仓库里开两个长期 AI 对话。一个和你规划需求，另一个主动接单、派发开发，负责到代码通过工程验收。**

当后端在改接口、前端在联调、测试在复现问题时，你仍然可以留在规划对话里讨论下一条需求。两个对话通过仓库里的需求卡、开发看板和工程回执交换信息，你不用在两边复制提示词和测试日志。

[查看项目功能进度 · HTML](https://github.com/Charhork/work-relay/releases/download/v0.4.1/work-relay-project-0.4.1.html) · [下载 Skill](https://github.com/Charhork/work-relay/releases/download/v0.4.1/work-relay-skill-0.4.1.zip) · [两个对话怎么开](#两个对话怎么开) · [开发任务依赖图](https://github.com/Charhork/work-relay/releases/download/v0.4.1/work-relay-0.4.1.html)

## 架构与工作原理

两个对话各自保留上下文，共用一份项目记录。规划负责**需求验收**，判断用户要的行为是否成立。派发负责**工程验收**，检查实际改动、接入路径和测试结果。

```mermaid
flowchart TB
    U["你 · 讨论目标和取舍"] <--> A["对话 A · 规划与需求验收"]
    A -->|"写入已确认范围、版本、验收条件"| R["需求卡"]
    R -->|"主动读取，按编号去重"| B["对话 B · 派发与工程验收"]
    B -->|"登记文件归属，拆分可并行任务"| D["自己实现，或派给开发 Agent"]
    D -->|"交回 diff、测试和未验项"| B
    B -->|"记录接单、联验和返工结果"| K["开发看板与工程回执"]
    K -->|"按原需求逐项验收"| A
```

| 谁在工作 | 每轮先读什么 | 负责更新什么 |
| --- | --- | --- |
| **A · 规划** | 用户反馈、现有代码、B 的看板和回执 | [需求卡](skills/work-relay/assets/开发协作/需求卡.md)。写入稳定编号、版本、待讨论与可开发范围，验收缺口也写回原卡。 |
| **B · 派发** | A 的新任务和修订、当前工作树、已经接手和待验的工作 | [开发看板与工程回执](skills/work-relay/assets/开发协作/开发看板.md)。登记采用版本、负责人、独占文件、代码基线、测试证据和下一步。 |

**谁派发，谁跟进到验收。** B 可以自己写代码，也可以使用当前工具允许的子 Agent。执行者只改约定的文件，结果交回 B 汇总。B 核对代码和联验结果，有问题就沿原任务返工。A 再按用户路径检查行为，把遗漏的场景补回原卡。

## 为什么分成两个对话

- **产品讨论与代码实现可以同时推进。** A 保留设计取舍和用户反馈，B 处理 diff、测试和排错。还没定下来的想法留在 A，已确认的开发不用等整轮讨论结束。
- **中途改需求时能保住已有工作。** A 把同一任务从 v1 修订为 v2。B 对照当前采用的版本，核实哪些文件和测试受影响，只续派有变化的部分。
- **并行前先划清写入范围。** B 指定共享接口的唯一写入方。其他 Agent 可以用约定的响应样例推进前端或测试，减少同时修改同一文件的机会。
- **工程通过和需求通过各有依据。** B 能证明接口测试通过。A 还要看真实页面是否调用了这个接口、异常路径是否符合原约定。缺少证据时，任务保留待验状态。

## 派发时怎样节省 Token

**B 先判断这次还缺什么，再决定是否启动子代理。** 每多开一个会话，都可能多读一遍背景。把同一段长对话交给三个子代理，即使它们同时完成，也可能花掉更多 Token。

| 时点 | 派发对话 B 怎么做 | 省掉的重复工作 |
| --- | --- | --- |
| 派发前 | 按需求编号、版本、文件和已有证据查重。已知位置的小改动由 B 直接做。需要跨目录检索、独立复验或可独立交付时再拆分。 | 重复接单、为查一个事实启动完整会话 |
| 写任务单 | 工具支持时，新子代理用独立上下文启动，不继承整段对话。给出任务增量、代码基线、允许读写的路径、必要约束和验收方法。共享设计只引用相关章节。 | 每个子代理都重读产品讨论、整份文档和无关模块 |
| 收结果 | 子代理返回结论、`文件:行号` 或符号、验证命令与实际结果、未验范围。长日志留在原处。B 按位置复核关键代码，亲自检查集成入口。 | 把整段日志带回主对话，以及主对话重复走一遍检索过程 |
| 返工或改版 | 原执行者仍掌握相关背景时只补差异。换人时给当前任务单和必要证据。相同代码版本、环境和范围的有效结果可以复用，复验受影响的路径，保留项目规定的全量检查。 | 每次都从头讲需求、重复跑无关检查 |

<details>
<summary>看一条可以直接交给子代理的任务单</summary>

以[搜索分页示例](skills/work-relay/examples/pagination.json)为例。假设接口已按约定返回，页面仍在重复请求，B 可以这样派发。

```text
任务｜REQ-012 v2 / T5。接口末页返回 nextCursor: null，列表滚到底后仍在请求。
范围｜search-app 的 feature/pagination 分支。只改 web/SearchList.vue。
依据｜读 REQ-012 v2 的末页条件和 web/tests/fixtures/pages.ts 的末页样例。接口文件由后端负责。
验收｜运行 pnpm test search-list。检查末页停止请求、快速连点不重复加载、已有结果保留。
回传｜修改位置、实际测试结果、未覆盖场景。若需改接口，指出原因和位置，先交回 B。
```

B 拿到结果后，用真实接口核对浏览器请求次数。若只剩快速连点场景失败，原执行者仍保留上下文，续派只需补一句。

> REQ-012 v2 / T5。末页已通过。快速连点“加载更多”仍发出两次请求，请在原文件范围内修复并复测，回传改动位置和结果。

</details>

**如何判断有没有省下来？** 在验收条件一致的任务上，比较每个通过验收的工作包消耗的总 Token，计入 A、B、所有子代理和返工轮次。有缓存统计时另看未缓存输入，同时核对耗时和漏验情况。只看主对话变短，无法判断整体开销。

## 项目功能进度

[下载并打开功能进度图](https://github.com/Charhork/work-relay/releases/download/v0.4.1/work-relay-project-0.4.1.html)。点击中心项目选模块，再点功能查看[进度与验收范围](docs/project-reader.png)。滚轮缩放，拖拽平移，收起侧栏恢复全图。

[![Work Relay 功能进度。中心项目连接六个模块，每个模块列出功能名称与当前状态。](docs/project-map.png)](https://github.com/Charhork/work-relay/releases/download/v0.4.1/work-relay-project-0.4.1.html)

下载版是离线快照。需要跟随进度更新时，规划对话维护[模块和功能目录](skills/work-relay/examples/project/project.json)，派发对话更新[开发记录](skills/work-relay/examples/project/work-relay.json)。本机预览每 3 秒读取这两份文件，按任务编号、版本和已验范围汇总进度。[接入自己的项目](skills/work-relay/references/project.md)

## 两个对话怎么开

把解压后的 `work-relay` 放进目标项目的 `.agents/skills/`，确认存在 `.agents/skills/work-relay/SKILL.md`。也可以只用[开发协作模板](https://github.com/Charhork/work-relay/releases/download/v0.4.1/work-relay-templates-0.4.1.zip)，让两个对话都读[协作约定](skills/work-relay/assets/开发协作/协作约定.md)。

### 第一个对话 · 规划

> $work-relay 你是这个项目的规划对话。先读项目规则、已有设计和开发进度。优先沿用现有记录，缺少时在 docs/relay/ 初始化协作模板。我会持续在这里和你讨论需求。把确认的部分写成可开发任务，注明版本、边界和验收条件。不要派发或改业务代码。收到工程回执后，按用户路径做需求验收。

### 第二个对话 · 派发

> $work-relay 你是这个项目的派发对话。读取同一份需求卡和开发看板。每轮开始、收到交付和依赖解除时主动检查新任务和修订。在我授权的范围内领取可开发任务，先登记基线、依赖和独占文件，再自行实现或按项目规则并行派发。小任务直接处理。派发时只传必要上下文和验收条件，要求子代理回传可定位的证据，续派只补变化。你负责联调、返工、工程验收和回执。未经授权不要推送或部署。

此后，日常需求继续对 A 说。**B 需要处于运行状态才能主动检查记录。** 如果 B 已停止，恢复时说「按看板接续，先核对在途任务与最新需求版本」即可。文件修改不会自动唤醒对话。不同 Git 工作树里的同名文件也不会自动同步，使用独立副本时须约定共享记录的位置。

## 走一遍代码改动 · 搜索分页

假设接口和页面已经在做，你在 A 里补了一句：

> 最后一页必须返回 `nextCursor: null`。列表滚到底后不要再发请求。

| 时间 | 对话 A · 规划 | 对话 B · 派发 |
| --- | --- | --- |
| 确认改动 | 把 `REQ-012` 升到 v2，补上末页响应和停止请求两项验收条件。 | 核对 v1 的在途改动，沿原编号接续，避免把整个分页功能重派一次。 |
| 并行推进 | 继续讨论下一项需求。 | 后端独占 `api/search.ts`，前端独占 `web/SearchList.vue`，先用 v2 响应样例验证列表。 |
| 代码交回 | 查回执覆盖了哪些条件。 | 核对同一候选版本的接口和页面，验证末页响应及浏览器请求次数。 |
| 复验有缺口 | 如果返回值正确但页面仍重复请求，在原卡附上复现步骤。 | 沿原工作包修复前端，补回归测试，复验后追加回执。 |

![搜索分页示例。接口契约待验证时，前端仍能依据响应样例开发，最终联验等待两条分支](docs/work-map.png)

这是模拟仓库。我们用同一份任务卡和旧回执做了两个独立对话的只读演练。规划侧指出 v1 单测不能证明 v2 的末页行为；派发侧查到了未释放的后端文件，提出先核对在途差异、再续派增量。下方是本项目真正执行过的验证。

## 实际验证 · 两个 Agent 认领同一文件

本次在 [`2fd44aa`](https://github.com/Charhork/work-relay/commit/2fd44aa922f2c0468435aaa468d338278efef61f) 加入了代码基线、独占文件和验证命令。我们在离线页面载入两条同时占用 `src/router.ts` 的任务，检查巡检是否指出冲突双方，再让其中一方移除已释放的路径。测试还确认了**任务标成完成不会自动释放文件**。

![Work Relay 开发验证记录。规则检查和离线图谱验证通过，发布前仍有最终复核](docs/release-check.png)

[验证快照](docs/release-check.json) · [规则测试](tests/relay.test.cjs) · [浏览器实测](tests/browser.py)

## 开发任务依赖图

两个对话只靠 Markdown 就能协作。需要查看依赖和改动影响时，B 把当前看板整理成[结构化记录](skills/work-relay/references/map.md)。[生成器](skills/work-relay/scripts/render.cjs)把数据、规则和页面打包成一个离线 HTML，同时输出 JSON、Markdown 与交接摘要。

- [`graph()`](skills/work-relay/scripts/relay.cjs) 用任务编号和 `needs` 建立依赖图。[`revise()`](skills/work-relay/scripts/relay.cjs) 保留旧快照，沿变更前后的依赖标记待复查项。[`analyze()`](skills/work-relay/scripts/relay.cjs) 核对前置状态、独占路径和验收依据。
- 下载图谱后可切换「规划对话」和「派发对话」视角，或打开「路由改造」案例查看冲突。巡检只比较登记的文件路径，无法锁定 Git 文件或代替实际测试。
- 页面编辑后请另存 HTML 或导出 JSON。筛选只影响显示，导出保留全部角色和历史。跨工具接续前核对分支、提交和未提交改动。

<details>
<summary>从源码生成图谱和复验</summary>

在仓库根目录使用 Node.js 22 运行，无需安装 npm 依赖。输出目录中不能有同名成果。

```sh
node skills/work-relay/scripts/render.cjs --examples demo
node skills/work-relay/scripts/render.cjs docs/release-check.json release-example
node --test tests/*.test.cjs
node skills/work-relay/scripts/project.cjs skills/work-relay/examples/project/project.json skills/work-relay/examples/project/work-relay.json --live
```

最后一条命令启动本机同步预览，按 Ctrl+C 停止。浏览器测试另需 Python、Playwright 和 Chromium。已有 Chrome 时可运行 `python3 tests/browser.py --channel chrome`。项目功能图另用 `python3 tests/project_browser.py --channel chrome` 验证。追加 `--screenshots` 可刷新截图。

</details>

## 最后，换会话时怎么接续

需要换人、换工具或重开长对话时，在原工作包留下这四行。日常接单直接用需求卡与看板。

```text
目标｜需求编号、采用版本、要复验的行为
代码与归属｜分支、提交、未提交差异、占用与已释放文件
证据｜实际运行的命令、结果、未验范围
下一步｜谁从哪个文件、命令或失败场景继续
```

[MIT](LICENSE) · [版本记录](https://github.com/Charhork/work-relay/releases)
