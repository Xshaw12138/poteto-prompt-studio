# 提示词模式目录（Prompt Patterns Catalog · 中英对照 + Before/After）

按使用场景整理，包含 Lauren Tan（`@poteto`）原版提示词、实操改造范例与护栏说明。机读完整数据集见 [`structured/patterns.json`](./structured/patterns.json)。

---

## 一、意图对齐与需求澄清

### P01 · 动手前复述目标（`/in-your-own-words`）
- **来源**：`https://x.com/poteto/status/2104833294462607360`（`poteto.fyi` 记载 13,595 赞，Lauren 访谈中最爱的一句话）
- **Before（低效）**：`把这段群聊记录里的需求做了，顺便优化一下相关模块。`
- **After（EN 原版）**：
  ```text
  restate in your own words what you think my goals are and what the problem i'm trying to solve is. don't change any code yet.
  ```
- **After（ZH 升级版）**：
  ```text
  先别动手改任何东西。读完上面的背景后，用你自己的大白话复述：
  1. 我真正想达成的目标是什么、要解决的核心问题是什么；
  2. 给谁交什么成果、对方拿到后要用来做什么；
  3. 指出 1 处最可能被理解成两件事的歧义点，分别说说会交出什么。
  等我确认后再开始。
  ```

### P02 · 语音口述整理 + 反向采访
- **Before**：`我想做个自动化周报工具，你帮我设计一下。`
- **After**：
  ```text
  我想把这个目标交给你，但我还没想清楚怎么准确描述。请你一次只问我一个问题，把我做决策的标准、信息来源、验收方式和需要找我拍板的边界问出来；问完先整理成步骤清单并拿 2 到 3 个具体案例跟我过一遍，确认无误再开始实现。
  ```

### P03 · 跨会话召回（`/recall`）
- **EN 原版**：`/recall the work i did yesterday on virtualization and then read this bug report on slack`
- **适用**：开新会话避免丢失昨天心智模型，或切换上下文前先召回相关决定。

---

## 二、词汇扩容与需求深化

### P04 · 词穷扩容与概念重框（`/reframe`）
- **来源**：`pstack/skills/reframe/SKILL.md` + 2026-12-02 X 帖
- **Before**：`让这个列表滚动和点击更丝滑、更高级一点，也别让界面看起来太乱。`
- **After（升级提示词）**：
  ```text
  我想让这个界面交互更顺手、视觉更克制，但缺乏准确的专业术语。
  先基于现有代码/描述，判断是否存在多种问题歧义；然后给我 8 到 12 个最能改变成品质量的专家术语（如 perceived latency、optimistic UI、progressive disclosure、information scent 等），每个用一句大白话说明它对应我哪句话、有哪些核实过的真实项目/案例、以及我该怎么用它向你提要求。
  再从 2 到 3 个相邻领域借同构解法（写明类比哪里失效），最后用这些新术语重写我的需求。先别改代码。
  ```

### P05 · 四维深化不膨胀（`/sharpen`）
- **来源**：`pstack/skills/sharpen/SKILL.md`
- **Before**：`帮我重写并完善这份 API 设计提示词。`
- **After（EN 原版）**：
  ```text
  I want a deeper version of this task, not a bigger one. Before rewriting it, do four things:
  1. Say what a top professional in this field would do here that I'm not asking for.
  2. Name the rawest material they would start from instead of what has already been digested for me.
  3. Name the specific methods and tools they would use.
  4. Say what, other than you or me, would show the result is right.
  Then rewrite my prompt to ask for exactly that. Ask the agent to prototype any choice an experiment can settle and leave product/preference choices to me.
  ```

---

## 三、妄想型目标与性能/精简突破

### P06 · 100 倍性能优化（带三条硬护栏）
- **来源**：2026-11-28 X 帖（38,237 赞）+ `DannyMac180/skills/be-delusional`
- **Before**：`帮我稍微优化一下这个导出接口，有点慢。`
- **After**：
  ```text
  让 [导出接口/模块] 快 100 倍，或者在不突破真实物理/算法上限的前提下逼近理论极限。
  先采集未改动的基线数据（端到端耗时、CPU/I/O 瓶颈 profile 与错误率）。
  硬约束：现有公开接口契约与输出语义保持不变；既有测试只读禁删改。
  证明标准：交替跑至少 5 轮 A/B 对比并报中位数与区间，回答当前限制器是谁；若达不到 100 倍，用测量与算术证明真实上限并交出已验证的最大提升，禁止编造数字。
  ```

### P07 · 激进减法：删掉一半代码不坏功能
- **Before**：`帮我重构清理一下这个模块，看起来有点冗余。`
- **After**：
  ```text
  在不破坏任何现有用户可见行为的前提下，删掉 [目标模块/仓库] 一半的代码、配置和死分支。
  先以当前全量测试通过状态作为基线，既有测试只读禁删改。
  优先删除单调用者包装层、过期兼容分支和死代码，把改动拆成每步都可独立验证的小单元。
  交付：diff 行数统计、每类删除的理由、全量测试与关键用户路径实跑输出；若因必要业务复杂性达不到 50%，直接说明真实下限。
  ```

### P08 · 历史 Bug 全量属性测试化
- **Before**：`给核心模块多补几个单元测试。`
- **After**：
  ```text
  检查 git 历史里 [目标模块] 修过的所有 bug 与回归提交，把每一类历史缺陷都转成永久性的 property-based test 或回归测试（如适用，跑 1,000+ 组随机输入）。
  验证方式：证明新增测试能真实捕获至少一个已复现的历史缺陷（或等价反例），并确认没有出现空真断言（vacuously true）。
  ```

### P09 · 隐式不变量提取 + 形式化证明或找反例
- **Before**：`检查一下这个并发任务队列有没有边界 bug。`
- **After**：
  ```text
  找出 [状态机/并发队列] 里所有隐式不变量，重点覆盖 safety、liveness、deadlock freedom 和 linearizability。
  对关键路径建轻量状态机模型（如 TLA+ / mini-TLC 或等效检查器），要么在明确假设下证明它们成立，要么给出可复现的最小反例。
  最后明确列出：哪些前提来自模型假设、哪些仍需运行时测试兜底，以及哪些不变量可能因空集而 vacuously true。
  ```

---

## 四、调试、验证与防糊弄

### P10 · 实证魔咒 + 拒绝假完成（`be empirical`）
- **来源**：2026-11-29 X 帖
- **Before**：`修复完成没？确认没问题我就上线了。`
- **After**：
  ```text
  be empirical. prove empirically.
  不要只贴 build passed 或代码推理。按真实用户路径把改动跑一遍，给出「结论 -> 实测命令/真实输出/截图或日志」一一对应表，并明确标出还没验证到的部分；缺环境或材料就直接说缺口。
  ```

### P11 · 复现优先修 Bug（禁止先入为主）
- **来源**：`pstack` 完全指南第二部 + `lauren-poteto-rules`
- **Before**：`我觉得是订阅重复导致通知发了两次，你帮我加个去重补丁吧。`
- **After**：
  ```text
  先别改代码，也别默认接受我的猜测。先用仓库实际运行入口复现「通知发两次」的现象，沿生产者、投递路径和消费者追踪数据流。
  如果能在 main 上复现：定位第一个出错的根因位置（不要加临时去重创可贴掩盖症状），修复后用完全相同的复现步骤再跑一遍，附上前后对比证据。
  无法复现就直接报告缺少的输入、权限或环境。
  ```

### P12 · 搞崩式对抗审查（只收运行实锤）
- **来源**：`mrtransition/poteto-method` P10 + 结合 Lauren 2026-11-03 对「纯抽象对抗 review 浪费 Token」的修正
- **Before**：`帮我 review 一下这次 PR 有什么潜在问题。`
- **After**：
  ```text
  你是独立审查者，不要修改任何文件。试着把这次改动搞崩。
  你列出的每一条问题都必须附上针对真实代码的运行实锤（现象 / 复现命令 / 真实输出片段 / 影响范围）。
  凡是你没实际跑过验证的理论猜测全部删掉。如果确实没查出问题，直接说「没有发现」。
  ```
- **注意**：对**还没写代码的抽象规格文档**不要跑此类对抗 review（会凭空制造假风险浪费 Token）。

### P13 · 真实用户路径走查（含边界态）
- **After**：
  ```text
  不要只看 diff。启动真实应用，按真实用户路径把这个功能从头走到尾：冷启动 -> 正常成功 -> 空态 -> 错误态 -> 取消/超时 -> 刷新持久化，每一步记录实际看到的界面或响应输出。发现问题先完整记录，不要顺手改代码。
  ```

### P14 · 基准七问核查（防假提速）
- **来源**：`pstack/skills/benchmark-checklist/SKILL.md`
- **After**：
  ```text
  在你报告任何提速、降耗或回归数字之前，逐项用实测证据回答：
  1. Why not double? 当前真正的限制器是谁（贴 profile 结果）？
  2. Was it tuned? 对比双方都用了真实生产配置吗？
  3. Did it break limits? 对比硬件/带宽/占比算术，排除缓存或空转吗？
  4. Did it error? 错误率和输出正确性核查了吗？
  5. Does it reproduce? 是否至少交替跑 5 轮 A/B 并报告中位数与区间？
  6. Does it matter? 在端到端真实用户路径里占多大比例？
  7. Did it even happen? 确认代码真在计时段执行完毕，未被惰性求值/超时跳过？
  只要有任一项缺证据，就把结论标为 INCONCLUSIVE。
  ```

---

## 五、架构、探索与系统蒸馏

### P15 · 速涂最大熵探索（防平庸默认模板）
- **来源**：2026-12-16 X 帖（`poteto-distilled` 采集）
- **Before**：`帮我设计一个非常漂亮、现代的 SaaS 仪表盘首页。`
- **After**：
  ```text
  先列出大家设计 [SaaS 仪表盘首页] 最常见的 10 种默认套路，然后把这 10 种全部扔掉。
  做 5 个粗糙但可扔掉的原型，要求离那 10 种默认做法越远越好、彼此差异也越大越好，全放进一个统一切换器里，附上截图方便我从奇怪的点子里挖出有灵气的方向再精修。
  ```

### P16 · 架构立项 + 原型解歧义
- **EN 原版**：`/poteto-mode we need to add rate limiting for external webhooks. /architect this first, and answer any open questions with prototypes. let me review before proceeding.`

### P17 · 可验证的渐进迁移计划
- **EN 原版**：`/poteto-mode create a plan to migrate our entire UI library to StyleX. break the migration into small, verifiable PRs. each PR must have its visual regression tests and live verification steps. i want the final result to be 100% identical compared to the original - bugs included`

### P18 · 系统蒸馏为单段高密度规格
- **来源**：2026-11-08 `tibo.dog` 音频系统帖
- **After**：
  ```text
  把 [现有系统/模块] 蒸馏成一段可直接用于复刻的高密度技术规格提示词。
  按四层写死：运行载体与组件分工 -> 核心数据结构与关键参数 -> 确定性状态/混音/路由规则 -> 明确不做的事（负约束）。删掉所有愿景形容词和空话。
  ```

### P19 · 让 Agent 解释实现权衡（`/teach`）
- **EN 原版**：`/teach me why you implemented it this way and not <other way>. what were the tradeoffs you made and why?`

### P20 · 陌生模块只读摸底（先 `/how` 再 `/why`）
- **EN 原版**：`use /how first to understand how this initialization works. then use /why to figure out why it broke recently. do not edit code yet.`

---

## 六、环境加固、文本审计与多代理自治

### P21 · 把重复错误焊进仓库（`/correct`）
- **来源**：`pstack/skills/correct/SKILL.md`
- **Before**：`记住以后不要再直接引用 internal/ 目录了。`
- **After**：
  ```text
  我总因为同类错误反复纠正 Agent：[描述错误]。请读最近的 git log、回滚记录和 review 评论归类问题，然后按最高有效层级永久杜绝它：
  1. 改架构/数据结构让错误写不出来；
  2. 加类型约束，或加一条报错信息直接点名正确替代写法的 Lint / CI 检查；
  3. 补行为测试；
  4. 只有无法机械化的判断才写极简文档规则。
  证明每一条新检查都会在一个真实历史错误上跑出失败，并在同一个命令里做到本地与 CI 一致。
  ```

### P22 · 四步审计并剪枝非结构化 Agent 文本（`/no-prose`）
- **来源**：2026-12-03 X 帖（`audit-all-unstructured-agent-facing-text-four-step-prompt.md`）
- **核心骨架**：① 盘点全部 `AGENTS.md` / rules / skills / 规格文档及字节数并逐条三分；② 可机械强制项先转代码/类型/Lint/测试验证报错后再删散文；③ 三臂盲测消融（A 全量 / B 仅领域 / C 最小根指令，3 次隔离重复，预注册剪枝线，查 transcript 防偷看，异族模型盲评）；④ 达不到门槛一律删除，复发问题转为测试不加文字。

### P23 · 评论大扫除（`/no-comments`）
- **来源**：2026-10-13 & 2026-11-20 X 帖
- **After**：
  ```text
  审计 [目标目录/本次 diff] 里的所有注释，把每条分类为：同义反复（直接删）、解释 workaround 的借口（先修根因或转为 Lint/测试/类型，再删）、外部不可控限制（保留并附上原因或链接）。如果某类问题反复出现，直接提议把它写成 Lint 规则而不是留注释。
  ```

### P24 · 通宵 / 离席自治契约
- **Before**：`我要睡了，你帮我把这个迁移干 4 小时，有问题随时问我。`
- **After**：
  ```text
  我要离开去睡觉了，可逆操作别停下来问我。
  在基于 <base> 的独立分支/worktree 里完成：<目标>。
  完成判据（done means）：<可运行且能分出成败的检查命令，禁写时长>。
  权限预授权：允许自动提交本地 commit；但遇到 force-push、部署、删生产数据或对外发消息必须暂停。
  审计留痕：每完成一个关键决策或里程碑，追加一行到 decisions.tsv（时间/阶段/决策/理由/证据指针/结果）。
  退出条款：同一卡点连续尝试失败或撞上外部阻塞时停下来，写清已排除的假设和待我拍板的选项。
  ```

### P25 · 并行追赶简报（`/ketchup`）
- **EN 原版**：`/bro catch me up on everything since my last message. for every item waiting on my decision, give me enough context, your recommendation, evidence, and risk so i can decide from this reply alone.`

---

## 七、非代码与通用知识工作场景

### P26 · 调研/选型去二手嚼碎（`/sharpen` + 实证）
- **Before**：`帮我调研对比一下 A 和 B 哪个好。`
- **After**：
  ```text
  我想对比 A 和 B，决定在 [具体场景与约束] 下选哪个。
  先列出一手原始信源（官方文档、源码/基准仓库、发行说明、定价页），不要转述二手博客结论。
  按 [3 到 5 个决定成败的硬维度] 做对照表，每项附可核查出处与日期；明确标出「无法核实」和「取决于我的偏好权衡」的部分，最后给 1 个带条件的推荐。
  ```

### P27 · 伪代码函数式多步流水线（PromptScripting）
- **After**：
  ```text
  summary = summarizeArticle(source, { tone: 'direct', wordLimit: 120 })
  critique = findWeakAssumptions(summary, { maxItems: 3 })
  rewrite(summary, { fix: critique, language: 'zh-CN', banAiSlop: true })
  ```

### P28 · 写作/推文去 AI 味 + 说人话（`/unslop` + `/bro`）
- **Before**：`帮我润色这段文章，让它更专业、更有感染力。`
- **After**：
  ```text
  保留原意，删掉所有 AI 腔和装腔词：去掉破折号、不仅…而且…、强行三连排比、抽象大词（赋能/抓手/底层逻辑/paradigm/leverage/delve）、客服套话和空泛升华结尾。
  换成短直白陈述句、主动语态和具体数字/机制。如果一句话原封不动贴到别的项目里也成立，直接删掉。
  ```

### P29 · 把重复成功对话熬成 `SKILL.md`
- **来源**：`mrtransition/poteto-method` P14 + `brainmaxxing` `/reflect`
- **After**：
  ```text
  这是我过去几次同类任务的记录。提取三样东西：我反复提出的要求、我反复纠正的错误、我认可的最终做法。
  压缩成一份精简 SKILL.md（仅保留会改变决策的句子）：适用场景、触发条件、核心约束、自检清单、常见失败模式。拿不准的句子一律删掉，不要写个人信息。
  ```
