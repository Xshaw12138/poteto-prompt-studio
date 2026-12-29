# 工程原则、技能树与开源生态全景

本文件汇总已归档的 **10 个 GitHub 仓库/模块**，重点拆解 `cursor/plugins/pstack`（`v0.15.51`，commit `2026-12-24`，共 **60 个技能 / 24 条原则 / 22 个剧本**）。机读版原则表见 [`structured/principles.json`](./structured/principles.json)。

---

## 一、`pstack` 24 条核心工程原则（可直接点名纠偏）

### Core 核心设计（10 条）
1. **Laziness Protocol**（懒惰协议）：偏爱删除与最小有效改动，克制新增抽象层和参数透传。
2. **Foundational Thinking**（奠基思维）：写逻辑前先定核心数据结构与类型，区分脚手架与业务功能顺序。
3. **Redesign from First Principles**（第一性重设计）：加新需求时当成第一天就有该需求来重塑结构，不堆补丁。
4. **Attack the Premise**（质疑前提）：同一假设连错两次立即停下，写明假设并直接验证它。
5. **Subtract Before You Add**（先减后加）：先删死代码、多余校验和旧引用，再在更干净底座上新增。
6. **Minimize Reader Load**（最小化读者负担）：数清问题到答案隔了几层、读者脑中要记多少隐藏状态，合并单调用包装层。
7. **Outcome-Oriented Execution**（结果导向执行）：有清晰阶段的重写/迁移直奔终态架构，不留一次性兼容过渡层。
8. **Experience First**（体验优先）：产品/UX 权衡时宁可少做几个打磨到位的，也不堆粗糙功能。
9. **Exhaust the Design Space**（穷尽设计空间）：无先例的新交互/架构先做 2–3 个竞争原型横比再定。
10. **Build the Lever**（造杠杆工具）：非平凡改动优先造可重跑的工具（codemod/脚本/生成器），别手工改。

### Architecture 架构与边界（6 条）
11. **Model the Domain**（领域建模）：用状态机/类型表/reducer 替代散落各地的 `if-else` 和重复形状假设。
12. **Boundary Discipline**（边界纪律）：校验和错误处理集中在系统边界，内部信任强类型、保持核心纯函数。
13. **Type System Discipline**（类型纪律）：让非法状态不可表示，语义化基础类型，入口解析外部数据。
14. **Make Operations Idempotent**（幂等操作）：崩溃、重启、重试后收敛到同一终态。
15. **Migrate Callers Then Delete Legacy APIs**（迁完即删旧）：新旧 API 在同一波内迁完并删除旧的，不养长期兼容层。
16. **Separate Before Serializing Shared State**（先隔离再串行）：并发写入优先消除共享，真是不变量才上锁串行。

### Verification 验证与实证（5 条）
17. **Prove It Works**（证明它真能用）：对照真实产物验真，拒绝「编译过了」和口头自报。
18. **Fix Root Causes**（修根因）：追溯到第一个出错点修，只有合法状态才允许加保护判断。
19. **Sequence Work into Verifiable Units**（拆成可验证单元）：每一步都以通过检查收尾，逐步验证而非最后堆一起查。
20. **Test Behavior, Not Implementation**（测行为不测实现）：断言外部可观察行为，内部重构时测试仍应通过。
21. **Explain the Number**（解释数字）：报告任何数字前先找限制器，排除测量误差、缓存与未执行。

### Delegation 委派与元原则（3 条）
22. **Guard the Context Window**（守卫上下文窗口）：大输出、长文件、扇出搜索丢给子代理，主线程只留摘要。
23. **Never Block on the Human**（不无谓阻塞人类）：可逆操作先做再汇报让人纠偏；不可逆操作必须暂停。
24. **Encode Lessons in Structure**（把教训编进结构）：同一指令写到第二次就上移为 Lint/类型/检查/脚本，不再堆文字。

---

## 二、`pstack` 其余 36 个工作流技能分类

- **入口与引导**：`poteto-mode`（总路由）· `poteto-help` · `setup-pstack` · `automate-me`
- **理解与记忆**：`in-your-own-words`（复述）· `recall`（召回历史）· `how`（机制）· `why`（历史动因）· `teach`（讲透权衡）· `reflect`（沉淀经验）
- **提示词升级**：`reframe`（词汇扩容）· `sharpen`（四维深化）· `unslop`（去 AI 味）· `technical-writing`（Diátaxis 文档标准）· `bro`（说人话）
- **设计与探索**：`architect`（架构立项）· `arena`（同题多模型赛马）· `swarm`（分片并行）· `blast-radius`（影响面评估）· `statechart`（状态机建模+mini-TLC）· `typescript-best-practices` · `make-bot-ui`
- **验证与审查**：`create-verification-skill` · `maintain-verification-skill` · `create-formal-verification-skill` · `maintain-formal-verification-skill` · `benchmark-checklist`（基准七问）· `tdd` · `interrogate`（对抗审）
- **环境治理**：`correct`（重复错转硬约束）· `no-comments`（配 `comment-sicko` 清理注释）· `no-prose`（非结构化文本四步审计与盲测消融）
- **自治与汇报**：`figure-it-out`（大任务自设剧本）· `show-me-your-work`（`decisions.tsv` + 异族审查）· `ketchup`（图文追赶简报）· `ketchup-video`

### 22 个执行剧本（`playbooks/`）
`investigation` · `bug-fix` · `perf-issue` · `hillclimb` · `runtime-forensics` · `trace-forensics` · `feature` · `refactoring` · `prototype` · `visual-parity` · `authoring-a-skill` · `eval` · `babysit` · `shipping` · `autonomous-run` · `autopilot-full` · `autopilot-stack` · `session-pickup` · `pause-safely` · `multi-phase-plan` · `worktree-cleanup` · `opening-a-pr`

---

## 三、本库归档的其余 9 个仓库速览

| 本地归档路径 | 原仓库 | 核心贡献与差异化价值 |
|---|---|---|
| `sources/github/lauren-poteto-rules/` | `unicodef1wn/lauren-poteto-rules` | 面向 Grok Bot / 通用编码 Agent 的 8 条精炼规则 + 6 个正反例（`EXAMPLES.md`），比 `pstack` 更轻量且强调「勿机械照搬 Lauren 个人项目的注释/useEffect 禁令」 |
| `sources/github/poteto-distilled/` | `DeaglePC/poteto-distilled` | 4 大模式蒸馏技能 + N=250 条 X 推文量化指纹 + 12-06 至 12-16 最新动态（速涂最大熵、Super Overlord、28 进阶词）+ 每日自进化协议 |
| `sources/github/poteto-official/how/` | `poteto/how` | 独立开源 `/how` 技能，含 `explainer-prompt.md` / `explorer-prompt.md` / `critic-prompt.md` / `critique-rubric.md` 子代理提示模板 |
| `sources/github/poteto-official/brainmaxxing/` | `poteto/brainmaxxing` | Obsidian 兼容 Markdown 持久化记忆库 + `reflect / ruminate / meditate / plan / review` 学习闭环 |
| `sources/github/poteto-official/verification-skill-example/` | `poteto/verification-skill-example` | 约 30 份 Feature Map 标准样板，展示「行为级、可扫荡、像代码一样维护」的验证技能结构 |
| `sources/github/poteto-official/noodle/` | `poteto/noodle`（文档与技能子集） | Go 编写的「能自己运行的技能」编排器文档与默认技能参考 |
| `sources/github/community-prompts/awesome-100x-prompts/` | `songth1ef/awesome-100x-prompts` | 112 条 `@poteto` 公开提示词多语言索引（含点赞数与原帖链接，按 8 大主题分组） |
| `sources/github/community-prompts/poteto-method/` | `mrtransition/poteto-method` | 中文操作化再组织（「开口 → 派活 → 验收 → 沉淀」），含 P1–P15 中文可抄版与非程序员指南 |
| `sources/github/community-prompts/be-delusional/` | `DannyMac180/skills`（`be-delusional/`） | 把 11-28 妄想型提示词工程化的 4 步改写技能（温和上限 / 数量级杠杆 / 硬不变量 / 证明门槛 + 诚实底线） |
