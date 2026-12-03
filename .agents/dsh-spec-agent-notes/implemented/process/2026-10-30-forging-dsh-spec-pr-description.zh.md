# Agent Note: 从上游 dsh-pr-description 技能锻造 dsh-spec-pr-description

Status: implemented

[English](2026-10-30-forging-dsh-spec-pr-description.md) | 中文

## 问题

本包为一般项目中的软件工程交付技能，却没有一项技能负责每个变更请求都携带的那个产物：描述。上游技能 `dsh-pr-description` 陈述的是专门针对 deepseek-harness 仓库的纪律——它自己的 Issue 策略与 Priority 匹配、它的 pull request 模板、它的标签与状态分类、它的文档预算清单、它的 GUI 录制技能、它的翻译术语表、它的 `gh` 与 `.artifacts` 工作流，以及中文默认语言——而本包的交付物必须能在一个不声明其中任何一项的项目中工作。`dsh-spec-pr-description` 为该领域改编这一技能：它保留变更请求描述所承载的义务，并重绑、泛化或消解每一处仓库专有的指涉。

## 决策

本包交付 `dsh-spec-pr-description`，作为对上游 `.agents/skills/dsh-pr-description/SKILL.md` 的改编；来源版本为 `dsh-v0.2.3-alpha.2`（`4b399c39a6d1479cd84ca591b4d7c88e24d38a96`），读取于 2026-11-25。[Agent Skills 索引](https://agentskills.io/llms.txt)、[最佳实践指南](https://agentskills.io/skill-creation/best-practices.md)、[描述指南](https://agentskills.io/skill-creation/optimizing-descriptions.md)和[评估指南](https://agentskills.io/skill-creation/evaluating-skills.md)均于 2026-11-25 阅读。

落地目录包含 `SKILL.md`、`references/ai-usage.md`、`references/default-conventions.md` 与 `THIRD_PARTY_NOTICES`；安装副本镜像到 `.agents/skills/dsh-spec-pr-description/`。根 `THIRD_PARTY_NOTICES.md` 的改编技能段落点名该技能，根 `README.md` 的技能表列出它。

技能把上游机制作为义务保留：描述陈述改动为何存在、改了什么、由什么证明，以及 AI 参与程度。当项目有 Issue 跟踪器，并且有 Issue 跟踪该改动时，Motivation 至少引用一个具体的同项目 Issue。只要缺少任一条件，Motivation 都应明确说明例外；如果跟踪器中无匹配 Issue，还应给出可核验该缺失的搜索或状态；项目约定不得将已有的受跟踪 Issue 变为可选。入口拥有四块内容、测试设计形式、测试条目与 proof 块纪律、以四类为典型示例的一般披露义务、可替换的默认小节结构、创建触发条件、在评审轮次已处理、相关修复已发布且评论已得到答复后的更新触发条件，以及最终回读门禁。默认二级标题顺序是 `Motivation`、`Changes`、`Testing`、`AI Usage`。项目模板拥有实际标题名称、顺序与分组；常驻指令和贡献指南高于冲突的模板。必需内容块按该结构映射；如果某块没有归属，就在最接近的兼容位置补上其默认标题，不能移到不相关的标题下。起草或更新前，入口确定变更请求所声明的 base 修订版本与所描述的 head：创建时，采用即将发布的候选分支或 patchset 的确切 head；更新时，采用托管接口的当前 head。所有 before/after 值、默认值、哈希、计数，以及关于已执行测试的主张，均从这两个状态推导得出；当两个状态记录的是同一条测试命令时，只要其中任一状态的计数或结果发生变化，就同时报告两个状态的计数或结果。发布或更新后，最终回读会核验托管接口上的 head 仍等于所描述的 head，重新计算这些主张，取回实际托管的正文，而不是信任本地草稿；如果 head 发生移动，就触发刷新并再次回读。rebase、stack sync、base retarget 或其他历史重写会改变所描述的范围，即使可见 diff 看起来没有变化；此时描述必须解析新的 base 和 head，重新计算主张，并在将请求标记为 ready 前更新托管正文。无论在默认结构还是项目声明的任何结构下，中间分支、草稿或评审轮次叙述都只能出现在 AI Usage 评审行，不能出现在其他位置。依赖小节以采用项目的 manifest 和调用点为权威，报告模块职责、运行时依赖边与反向边，并保留可选边与仅组合关系。`references/ai-usage.md` 是 AI Usage 模型的唯一所有者：五个级别、五个阶段、5% 倍数评级、决策记录限制、固定于 AI-DECLARATION 0.1.2 的徽章与声明块、更新时机、语言适配、替换与结构校验。入口在写入小节前加载这份 reference，并在最终回读时应用其清单。每个 stack 层只记录本层相对其 base 的工作。项目约定提供取值、形式、位置与示例；它们绝不取消义务。GitHub 的 `--attach` 示例只适用于 github.com 上 `gh` 2.99.0 或更高版本；旧客户端或 GitHub Enterprise 主机应使用其附件界面或项目声明的其他机制。

尚未处理任何评审意见时，review 行使用 AI-DECLARATION 0.1.2 的级别 `none`，决策记录单元格留空；未处理评审意见的说明写在表格之后。

技能消解或重绑仓库专有的指涉：声明路由、标签与 Priority 校验、Project Priority 与 Start Date 机制、文档预算取值、GUI GIF 强制要求、具体工具与产物路径。`references/default-conventions.md` 把描述默认值（Issue 引用、结构、起草命令与披露指针）和可选的跟踪器生命周期示例（标签、Project 字段、状态与日期）分开；后者是项目可以采用的示例，不授权任何跟踪器写入，也不是本技能义务。`user-invocable: false` 无法由本包封闭的 frontmatter 集合承载，并作为偏离记录在技能根 `THIRD_PARTY_NOTICES` 中。

- 该技能不用于提交信息、发布说明、代码审查发现或改动本身；它只陈述变更请求描述的义务，并把项目的跟踪器、模板、工具与语言留给项目自己的声明。
- 交付语言为英文，描述追加中文附加触发语言；记录为英文并配中文配对。
- 技能不要求任何运行时或工具；采用项目声明的工具提供创建与更新。

### 处置摘要

处置摘要按承载、重绑定与消解对来源义务分组，并为每组命名归宿；交付的 `SKILL.md`、两个参考与 notices 是验证锚点。承载：四块内容及其内容要求、带显式例外的受跟踪 Issue 要求、固定英文标签的默认词汇、测试设计形式与测试条目纪律、以四类为示例的一般披露义务、模块职责与依赖边报告、跨 package 调用变化时的有界调用流、创建状态与处理完评审后的更新状态，以及回读义务。AI Usage 模型及其精确校验现在只在 `references/ai-usage.md` 有一个归属；入口拥有写入前加载、回读前加载和 stack 局部记录这三项选择该归属的规则。重绑：小节结构（项目模板优先，缺失块使用默认标题，常驻指南高于冲突模板）、描述语言（现有描述 → 文档 → 请求）、Issue 引用（声明语法、跟踪器惯例形式或具名链接）、正文路径与工具（项目默认值、GitHub 示例）、`--attach` 的客户端与主机前提、披露的形式、取值、位置与示例（项目约定），以及 rebase、stack sync 和 retarget 后的 base/head 重新校验。消解：声明表与缺失路由、标签、Priority、Project 与生命周期的校验要求、文档预算取值、GUI GIF 强制要求、仓库工具与产物路径，以及显式的仓库级 AI 声明规则。新增：把描述默认值与可选跟踪器示例分开的 `default-conventions` reference、保留的 GitHub 示例与附件前提、模块职责与依赖边报告、跨 package 调用的有界调用流、唯一的 AI Usage reference，以及许可证与通知。

## 备选方案

**逐字照搬上游文本。** 它会把某个仓库的跟踪器、标签、模板、工具、预算、录制与语言规则作为要求引入，而其中每一项对采用者都不成立。

**把最新分支修订版本用作 `before`。** 分支提交、草稿或评审轮次状态可能与已声明的 base 不同，因此它会描述编写过程，而不是评审者看到的改动。只有已声明的 base 与当前 head 能提供如实的 before/after 描述。

**要求创建时已有托管接口上的 head。** 新的变更请求在创建前尚无托管接口上的 head，因此这一要求会阻断其既定的创建路径。创建时改用即将发布的确切候选 head，并在发布后核验托管接口上的 head。

**在通用技能内保留一个 dsh 专有小节。** 用某个项目的词汇写成的条件会把那套词汇带进通用技能；机制改为重绑或消解。

**把每个项目取值放进新的声明文件。** 采用者已经有常驻指令与模板；新文件会迫使他们重写已有内容，并维护第二份声明。

**保留声明表作为默认值的协调者。** 它把写作变成声明解析，并让缺失的声明能移除 Issue 关联；现在每个默认值位于其使用点。

**把带中文字面名称的 AI Usage 模型作为要求保留。** 级别与阶段标识符保持英文，描述语言的译名由写作者适配；中文名称对是 reference 中的示例。

**让披露义务取决于声明，或把它们封闭为四类。** 义务属于评审者无法评估的那项决策；四类是典型示例。

**在 `SKILL.md` 与 `references/ai-usage.md` 中重复 AI Usage 细节。** 这份 reference 在写入前本来就必须加载，并拥有最终回读所用的清单；复制一份只会增加上下文并制造第二个所有者，不会提高可发现性。

**为结构要求随附检查脚本。** 本地正文是工作副本，而交付的描述位于项目工具之后；回读验证承载可精确判定的项，且该偏离已被记录。

## 后果

描述是一项已落地的技能，带安装副本、两个 reference、一份技能根通知文件与一条根通知条目；中文记录配对为下一位维护者保留这项决策。默认结构可替换，因此两个采用者可以以不同方式呈现四块内容；项目模板控制实际标题、顺序与分组，AI Usage 小节携带固定的 AI-DECLARATION 块与表格。入口拥有路由与完成条件，`references/ai-usage.md` 拥有模型与回读清单。`user-invocable: false` 未被承载，可选跟踪器生命周期示例不会改变描述约定。七个当前 target-present 行为场景通过 44/44 项评审者核验的断言：`2026-11-25-issue143` 下五个、`2026-11-27-issue181` 下一个、`2026-11-29-issue197` 下一个。其保留运行把当前模板仲裁、`none` 级别、附件前提和重写范围规则绑定到当前场景、输入与安装技能。触发语料记录了其正例提示词与近似边界提示词的实际选择结果。[`declared-base-to-head-only` 模型场景](../../../../tests/skill-evals/dsh-spec-pr-description/evals/evals.json)为 base、中间版本和 head 保留不同取值，并提供一个本地托管接口，因此无需采用 GitHub 命令也能测试完成路径。本记录的中文配对与记录一致。
