# Lauren Tan (`@poteto`) 方法论总览

> 核心命题：**好的提示词工具不是把一句话扩写成 2,000 字的官僚作文，而是提高「意图清晰度、领域词汇密度、目标高度、硬约束边界与客观实证标准」，并主动删掉会憋死强模型的微观步骤。**

本库整合自 Lauren Tan（`@poteto` / 土豆姐，SpaceX SI Grok Bot 核心工程师、开源 [`pstack`](https://github.com/cursor/plugins/tree/main/pstack) v0.15.51 作者、React Compiler 核心团队成员）的公开仓库、文章、演讲与社区蒸馏项目。

---

## 一、7 层确定性反金字塔（投入优先级）

越靠上的层级越确定、越省 Token、越容易扩展；越靠下的层级越依赖模型自觉。

```text
[最厚 / 最强 / 最省 Token]
  1. Codebase shape    代码库形态：强类型、深模块、清晰边界、删死代码与旧 API
  2. Static analysis   静态分析：类型检查、自定义 Lint（报错信息里直接指明正确替代写法）
  3. Testing           测试：集成/端到端 > 脆弱单测；属性测试、Fuzzing、Expect/Snapshot
  4. Formal methods    形式化方法：关键并发/状态机按需上 TLA+ / Lean 4 / Z3
  5. Runtime           运行时验证：确定性操控 CLI + Feature Map，让 Agent 像用户一样真跑
  6. Feedback loop     反馈环：CI 门禁、密封构建、独立沙箱/云端 VM、Skill 盲测 eval
  7. Agent judgment    最薄一层文本：Rules、Skills、Prompts、人工 Review（只放无法机械化的判断）
[最薄 / 最弱 / 易被忽略]
```

**对「提示词工具」的直接启示**：
- 提示词处于第 7 层，但它可以**主动指挥 AI 往第 1–6 层投资**（例如要求先跑基准、补属性测试、把重复错误转为 Lint/类型、写验证脚本而非空口汇报）。
- 不要替用户生成臃肿的 `AGENTS.md` 或长篇道德劝说；每条输出都应精炼、可证伪、可执行。

---

## 二、五级信任阶梯（先深后广，绝不跳级）

| 等级 | 规模 | 核心动作 | 对应代表技能/指令 |
|---|---|---|---|
| **L1** | 1 个 Agent | 从零开始（`Start with nothing`），先建立单一可信验证闭环 | `/create-verification-skill` · `Prove It Works` |
| **L2** | 1–3 个 Agent | 攻克意图瓶颈：复述对齐、词穷扩容、深化需求 | `/in-your-own-words` · `/reframe` · `/sharpen` |
| **L3** | 持续除草 | 同一错纠两次就固化到代码/类型/Lint；清掉逃生舱注释与过期文档 | `/correct` · `/no-comments` · `/no-prose` |
| **L4** | 并发与通宵 | 独立分支/沙箱防互踩；赛马用 `/arena`，分片用 `/swarm`；离席签通宵契约 | `/figure-it-out` · `/show-me-your-work` · `/ketchup` |
| **L5** | 外循环 Bot 团队 | Bot 常驻聊天/工单/监控，做头一公里分诊与最后一公里交付，人只抽检 | `samwise` · `tibot` · 事件驱动 Routine |

---

## 三、《格鲁夫给经理人的第一课》× Agent 管理

Lauren 在《Loops You Can Trust》和 2026-11-30 推荐帖中，把安迪·格鲁夫（Andy Grove）的 *High Output Management* 完整映射到多 Agent 协作：

1. **找「三分钟鸡蛋」（Limiting Step / 限制步骤）**：写代码像倒咖啡一样廉价，真正的瓶颈是**复现与验证**。先压榨验证闭环，再谈并行并发。
2. **最低价值阶段拦截缺陷**：写码前 10 秒复述目标 > 类型/Lint > 测试 > 人工 PR Review。不要等 Agent 烧掉几万 Token 写出 20 个文件再返工。
3. **配对指标防虚荣**：数量指标（PR 数、速度）必须配对质量指标（回滚率、实证产物）。例如团队单月 11,000 PR 必须同时看 `~0.5%` 回滚率，以及其中新功能占比不到 20%。
4. **管理杠杆率（Managerial Leverage）**：在聊天窗口里手把手纠偏是低杠杆甚至负杠杆；写成 Skill / CLI / Lint / 测试是一次投入百次复利的高杠杆。
5. **动态抽检（Variable Inspection）**：`Delegation without follow-through is abdication.`（没有跟进的授权就是失职。）用自动化门禁 + `decisions.tsv` 决策日志 + 随机深读 transcript 替代逐行审批。
6. **事前决策六问**：启动长任务或通宵运行前，写清：做什么决定、何时决定、谁拍板、先问谁、谁有否决权、事后通知谁。
7. **TRM（任务相关成熟度）三挡调速**：
   - **低 TRM**（陌生仓库 / 高风险 / 无测试）：先只读摸底（`/how` `/why`）、缩小单步范围、强结构指令、人工紧盯验证。
   - **中 TRM**（有基础测试、边界磨合中）：双向沟通、复述对齐、原型对比、遇到重复坑顺手 `/correct`。
   - **高 TRM**（验证闭环与护栏完备）：下达目标 + 硬约束 + 通宵契约，次日晨间审计与抽检。
8. **培训是持续流程**：Agent 是「拥有失忆症的聪明新员工」。把踩坑沉淀成 Skill、Playbook、Evals 和仓库护栏，而不是出事才临时救火。

---

## 四、四个贯穿始终的提示词公理

1. **代码库就是记忆（Your Codebase Is Memory）**：Agent 只看得到它打开的文件，会照抄最近的例子。临时 hack 和「解释 workaround 的注释」会像杂草一样被指数级复制；因此 `quick fixes considered harmful`，能修根因就别贴创可贴。
2. **词汇即能力（Vocabulary Is Capability）**：`you can only ask for what you can imagine`。一个精确的行业术语（如 `coyote time`、`progressive disclosure`、`linearizability`、`vacuously true`）就是一个高密度意图压缩包，胜过三段模糊描述。
3. **警惕「知识诅咒」（Don't Stop the Model from Cooking）**：不要手把手教强模型每一步 `How`，也不要硬写一长串 Skill 调用顺序或先入为主的归因猜测。给足 **Intent（目标与判据）+ Raw Context（一手材料）+ Real Constraints（真硬约束）**，把探索空间留给模型。
4. **验证是唯一护城河（Empirical Verification First）**：没有外部客观证据（真实运行输出、前后对比基准、用户视角交互、反例、形式化证明）的「妄想式目标」只会逼模型撒谎或凑数；没有验证的提速数字都是幻觉。

---

## 五、给下一阶段「提示词转化工具」的 6 条设计准则

当用户输入一段原始、模糊、保守或啰嗦的提示词时，我们的工具应该：

1. **先诊断再改写**：识别用户提示词的症结（意图模糊 / 词汇匮乏 / 目标太保守 / 缺实证 / 管太细 / AI 味重 / 缺自治契约），而不是套用一个万能长模板。
2. **默认保留精炼（Anti-Bloat）**：转化后的提示词必须可直接复制使用，删掉废话、吹捧、多余步骤和抽象装腔词。
3. **做深不做大（Deeper, Not Bigger）**：沿用户原有目标轴线深化，**禁止擅自塞入无关功能需求或范围膨胀**。
4. **目标加压必配护栏**：只要启用 `100x / delusional` 升级，就强制绑定「基线测量 + 只读既有测试/硬不变量 + 允许诚实报告物理上限」。
5. **主动暴露「不确定的决策」**：工具可以自动补全专业术语、验证标准、方法论；但产品品味与偏好取舍必须留给用户确认，必要时先输出 1 个关键反问或「复述对齐句」。
6. **双输出模式（可读 + 教学）**：除了给一段「一键复制的升级版提示词」，顺手用 2–4 行告诉用户「改了什么、删了什么、新引入了哪几个高杠杆术语」，让用户越用越强。
