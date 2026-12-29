# 诊断与路由矩阵（Diagnostic Routing Matrix）

当用户把一条**原始提示词（Raw Prompt）**输入工具时，转化引擎不要盲目把所有技巧全塞进去，而应按下面的矩阵做**精准诊断 → 算子串联 → 做加法也做减法**。

> 核心原则：**一次解决当前最痛的 1–3 个问题。** 不相关的仪式感只会稀释信号、浪费 Token。

---

## 一、12 类常见症状 → 转化管线

| # | 用户原始提示词症状 | 典型坏例子 | 诊断标签 | 推荐算子管线（有序） | 工具必须补什么 (ADD) | 工具必须删什么 (DELETE) |
|---|---|---|---|---|---|---|
| **S01** | **意图混乱 / 信息超长 / 聊天转述** | 「刚刚开会大家说了……还有上次那个问题，你帮我搞定一下」 | `vague_intent` | `restate-intent` → `strip-curse-of-knowledge` → `unslop-clarity` | 动手前先复述目标/交付物/歧义点并暂停确认 | 冗余寒暄、未证实猜测、混杂的多个无关任务（拆开） |
| **S02** | **感性描述 / 词穷表达** | 「让这个界面更有高级感、更丝滑、更有打击感，别太乱」 | `cant_name_it` | `reframe-vocabulary` → `sharpen-depth` → `unslop-clarity` | 8–12 个精确行业术语 + 跨领域同构 + 用新词重写需求 | 「高级感/好看/顺手/大气」等空洞形容词 |
| **S03** | **需求太浅 / 泛泛而谈** | 「帮我调研一下向量数据库选型」「写个登录方案」 | `shallow_prompt` | `sharpen-depth` → `empirical-proof` → `unslop-clarity` | 专家盲区、一手原始材料、专业工具方法、外部客观证据 | 泛泛要求（「全面介绍」「详细说说」） |
| **S04** | **目标太保守 / 只会微调** | 「帮我稍微优化下性能」「清理一下没用的代码」「补点测试」 | `timid_output` | `delusional-100x` → `empirical-proof` → `unslop-clarity` | 温和上限点破 + 10x–100x/删半/全量杠杆 + 三条硬护栏 | 「稍微」「尽量」「适当」「在不麻烦的前提下」 |
| **S05** | **AI 假完成 / 假提速 / 空口汇报** | 「上次你改好了吗？」「测一下速度快了多少」 | `fake_success` | `empirical-proof` → `unslop-clarity` | `be empirical`、真实运行输出、用户路径、基准七问 | 「确保没问题」「帮我检查一下觉得行不行」 |
| **S06** | **修 Bug 只想打补丁 / 报错糊弄** | 「这里报错了，加个判断跳过就行，最小改动」 | `bandaid_fix` | `root-cause-over-bandaid` → `empirical-proof` → `unslop-clarity` | 先复现 → 查调用链定位第一偏离点 → 根因修复 → 同步骤复测 | 「最小补丁」「加个 try-catch」「我猜是 X 造成的」 |
| **S07** | **同一错误重复犯 / 口头纠偏无效** | 「记住以后不许直接 import 内部文件，我都说三遍了」 | `repeat_mistake` | `environment-hardening` → `unslop-clarity` | 四级上移（架构→类型/指路 Lint→测试→文档）+ 在真实历史错误上验失败 | 重复的警告语气、往 `AGENTS.md` 追加又一条口号 |
| **S08** | **规则文档 / Skill 臃肿变笨** | 「帮我整理优化一下项目里几百行的 AGENTS.md 和 cursor rules」 | `bloated_prose` | `unstructured-text-audit` → `unslop-clarity` | 四步审计（盘点分类→先转代码再删文→三臂盲测消融→按规剪枝） | 仅做文字润色却不删死文本与可强制规则 |
| **S09** | **陌生代码库 / 复杂故障排查** | 「这个模块一直出诡异问题，你帮我进去重构修好」 | `unfamiliar_code` | `restate-intent` → `strip-curse-of-knowledge` → `empirical-proof` | **拆成只读和修改两步**：先机制(`/how`) + 历史(`/why`)，证完根因再动手 | 一步到位「直接进去重构修好」 |
| **S10** | **离席 / 通宵大任务 / 多代理并行** | 「我要睡了，你慢慢帮我把整个迁移做完，做 4 小时」 | `overnight_run` | `deepcoding-frontload` → `overnight-autonomy-contract` → `empirical-proof` | 隔离分支、可执行完成判据、权限预授权、`decisions.tsv`、退出条款 | 「做 4 小时」「有事问我」「自由发挥」 |
| **S11** | **创意设计 / UI / 方案怕千篇一律** | 「帮我设计一个很惊艳的仪表盘首页」 | `default_slop_design` | `max-entropy-exploration` → `reframe-vocabulary` → `unslop-clarity` | 先列并扔掉 10 个默认套路 + 5 个高差异可切换粗糙原型 | 过早要求「最终精致成品」「业界最佳实践」 |
| **S12** | **管太细 / 微观步骤憋死模型** | 「请先打开 A 文件，第 30 行改成 B，再用正则遍历 C，按我这 8 步做」 | `curse_of_knowledge` | `strip-curse-of-knowledge` → `deepcoding-frontload` → `empirical-proof` | 提炼出真正的目标、核心输入材料和硬约束，让模型选最优路径 | 死板的 `How` 微观步骤和硬编码 Skill 顺序 |

### 附加症状

| # | 症状 | 推荐算子 | 说明 |
|---|---|---|---|
| **S13** | **要把复杂实现压缩成规格/提示词** | `distill-to-prompt` → `unslop-clarity` | 适合代码复刻、跨会话交接、系统设计定稿 |
| **S14** | **纯写作 / X 推文 / 文档 / 汇报 AI 味重** | `unslop-clarity`（+ 可选土豆姐 X 语感） | 删 AI 腔、装腔词、破折号、不仅…而且…，换短句与具体事实 |
| **S15** | **用户拿不准「该不该做某功能」** | `max-entropy-exploration`（Demo 优先） | 别写 5 页可行性空谈，先出可点击/可跑原型再聊 |
| **S16** | **并发 / 状态机 / 分布式逻辑复杂** | `deepcoding-frontload` → `delusional-100x`（形式化） | 提取不变量，验证 `safety`、`liveness`、`deadlock freedom`、`vacuously true` |

---

## 二、TRM（任务相关成熟度）自动调挡规则

工具除了判断症状，还应根据用户上下文（是否陌生仓库、是否有测试、风险是否可逆）判断 **TRM 挡位**：

- **低 TRM（高风险 / 陌生 / 无测试 / 不可逆）**：
  - 优先触发 `restate-intent` + 只读排查 + 单步小范围 + 明确人工确认节点。
  - **禁用**直接上 `overnight-autonomy-contract` 或无护栏 `delusional-100x`。
- **中 TRM（已有基础测试，需求/边界在磨合）**：
  - 优先触发 `reframe-vocabulary` / `sharpen-depth` + `root-cause-over-bandaid` + `empirical-proof`。
- **高 TRM（验证闭环完备、硬约束完善、可逆环境）**：
  - 允许触发 `delusional-100x` + `overnight-autonomy-contract` + 并发探索（`/arena` 同题赛马或 `/swarm` 分片并行）。

---

## 三、标准输出结构（Phase 2 工具返回格式建议）

每次用户输入一条原始提示词，工具建议返回以下 4 个紧凑区块（避免废话长文）：

1. **诊断标签（2–3 行）**：命中了哪 1–2 个症状 + 当前估测 TRM + 启用了哪几个算子。
2. **升级版提示词（一键复制代码块）**：精炼、高密度、无 AI 味、含硬护栏和验证判据；如果缺失关键信息，末尾保留清晰的 `[待填: ...]` 占位符，**绝不编造用户的业务数字或测试命令**。
3. **关键改动清单（3–5 条短 bullet）**：
   - `补充了什么`（例如：加入基线对比与只读测试护栏）
   - `删掉了什么`（例如：删掉 4 步微观实现指示与「稍微优化」）
   - `注入了哪几个高杠杆词`（如有）
4. **（可选）发出去前确认的 1 个关键问题**：仅当存在无法靠实验定夺的产品/范围歧义时才输出；无歧义则省略。

---

## 四、工具自身的「防踩坑」刹车规则

1. **不可逆动作绝不自动放权**：涉及花钱、对外发消息、公开发布、生产删库、force-push，任何提示词改写都必须保留人工确认。
2. **绝不凭空编造基线和命令**：不知道用户项目有哪些测试命令时，写「先发现并复用仓库实际的测试/基准命令」，不要瞎编 `npm run bench`。
3. **不要把小任务搞成大工程**：用户只是改个文档错别字，直接简短精确处理（`unslop-clarity`），禁止套 `figure-it-out` 或建验证框架。
4. **区分「赛马」与「分片」**：同一难题做多方案对比用 `arena`（同题并行 + 异族裁判）；大任务拆成互不重叠模块用 `swarm`（分片并行 + 汇总）。
5. **非代码场景同样适用**：写作、研究、产品、运营、数据分析任务同样走本矩阵（把「测试/Lint/基准」映射为「一手出处核查 / 交叉验证 / 反例校验 / 读者可读性实测」）。
