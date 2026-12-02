# Agent Note: 把仓库公开

Status: implemented

[English](2026-09-24-opening-this-repository.md) | 中文

## Problem

公开这个仓库要定下一组「改起来很贵」的决定:用哪个许可证、入站贡献带来什么权利、由哪份行为准则代言、AI 协助的贡献披露什么、公开的历史带着谁的身份、pull request 上跑什么、仓库页面摆哪些功能。每个决定都有站得住的答案,而那些答案当时只存在于公开工作自己的规划材料里,不是一份能活过那次会话的记录。

## Decision

**许可证保持 MIT。** 上游与全部 vendored 包都是 MIT,本仓库的抽取物连同 `THIRD_PARTY_NOTICES.md` 与它一致。

**行为准则是 Contributor Covenant 2.1 官方英文原文,不建中文配对。** 以英文原文为准;而配对约定要求两侧同等权威,所以中文一侧要么是第二个权威,要么只是一个指针。本仓库只留指针。

**入站贡献从 day0 起带 DCO。** `CONTRIBUTING.md` 写明 `Signed-off-by` 要求,`scripts/verify-dco.ts` 要求 PR（Pull Request）范围内的每个提交都在最终 trailer 块中至少带一条签署,并且每条展开后的 `Signed-off-by:` 都必须写明提交的作者或 committer。对于声称机器人身份的提交,它还会去 GitHub 核实。[DCO 委托签署必须明示](2026-12-01-delegated-dco-signoff-is-explicit.zh.md)拥有允许 agent 记录人的 DCO trailer 的一次性授权与常设授权。唯一那个 trailer 由 GitHub 固定的机器人,只有在 GitHub 报出「这条提交属于它、且由它签名」之后才被接受。

**允许 AI 贡献,但必须披露。** 贡献用 `Assisted-by:` trailer 声明协助,并且由人继续为改动实际做了什么负责;自主 agent 提交的 PR 需事先获批。历史里本来就在用这个 trailer,政策写下的是既有做法,不是新规矩。[Assisted-by 指明 agent 与模型](2026-12-01-assisted-by-names-agent-and-model.zh.md)拥有规范的值格式及其机械校验。提交主题通过[squash 提交主题由非合并提交数量决定](2026-11-26-squash-subjects-follow-the-non-merge-commit-count.zh.md)应用这项决定，该记录不建立第二套 AI 或 DCO 策略。

**公开的提交身份是 GitHub noreply 地址。** 仓库转公开之前改写每个提交的作者与 committer 邮箱,此时还没有 fork、没有外部 clone、也没有不可变 release;先在账号侧打开邮箱隐私设置,让改写后的身份在下次推送时不被拦回。

**检查 CI 用权限最小的工作流把元数据与代码证据分开。** `.github/workflows/metadata.yml` 与 `.github/workflows/checks.yml` 都在 PR（Pull Request）和 `push: [main]` 上触发,声明只读 contents,需要完整历史时检出开 `fetch-depth: 0`,并把每个第三方 action 钉到全长 commit SHA。`checks.yml` 另外只请求 `actions: read`，用于在某次精确运行尝试中轮询作业。`metadata.yml` 校验 DCO 名册与按模式区分的 DCO 检查结果。规则集直接要求 `metadata`、两个 Node 测试作业上下文与媒体作业上下文。仅修改 PR 标题或正文时，`metadata` 会重跑；所有 `checks` 的 PR 运行共用一个按 PR 划分的并发组，因此仅元数据的运行会等待而不取消代码运行，而携带代码的事件会取消已被取代的工作。每个必需的 `checks` 作业仍发布精确名称，并在跳过代码步骤前镜像所选此前尝试中名为 `code-evidence <base> <head>` 的非必需标记。该标记随 workflow 以 pending 出现，在其精确的 `(run_id, run_attempt)` 中轮询三个实际代码作业，并且仅当三者都成功时才成功。路由器按 `run_started_at` 排列尝试，包括当前运行的较早尝试，并且只读取所选尝试的作业；成功才允许跳过，而失败、取消或等待超时都会按失败处理，标记缺失或起始时间相同时存在歧义则会走完整路径。`checks.yml` 在 Node 24.11.0 与 Node 26 上运行基线同步和完整功能测试套件,只在 Node 26 上运行语料、静态和 bundle 检查,并在独立的 Node 26 作业中运行真实媒体场景。两份 workflow 都会让每个 `main` SHA 拥有独立、不可取消的运行。支持线与构建目标遵循[开发工具链跟随当前 Node 实现](2026-11-20-development-toolchain-tracks-current-node.zh.md)。vendored 依赖快照由另一份 workflow `.github/workflows/vendored.yml` 只在 `push: [main]` 时提交,权限 `contents: write`,不加定时器。

**仓库页面保持最小。** 不加 homepage;Issues 开;Wiki、Discussions 与 Projects 关。

**基线 pin 每次 dsh 发布都跟一次。** 固定一套动作：按 tag 浅克隆、逐个比对移植文件与 `submodules/dsh`、有变化就重搬、更新所记录的 pin，最后跑 provenance 与门禁。

## Alternatives considered

- **改用 Apache-2.0。** 它多出专利授权与 NOTICE、修改标注义务。它输了:本仓库不含专利敏感的代码,而「抽取 + 重对账」的固定动作每重搬一次都要为这项义务买单。
- **给行为准则配中文版。** 它能触达更多读者。它输了:配对约定让两侧同等权威,而官方文本的译本不是。
- **用 CLA 代替 DCO。** 它保留另一条 relicensing 路径。它输了:CLA 要向偶发贡献者索要一轮法务往返,而签名是项目真能检查的那句声明。
- **禁止 AI 协助的贡献。** 它省掉披露问题。它输了:真正要的规则是「有人理解并为改动负责」,披露能达到,而一条无人能执行的禁令达不到。
- **接受现有提交邮箱,或从树快照重建历史。** 两条都免掉改写。接受它输了:改写在任何 fork、clone 与不可变 release 出现之前最便宜;快照重建输了:它丢掉抽取所依赖的可复核历史。
- **不上 CI,或让 vendored 快照定时提交。** 门禁在本地反正都会跑。不上 CI 输了:从不在 PR 上跑的检查,没法设为必需;定时器输了:依赖图谱会在新 advisory 出现时自行重算,而公开仓库的定时 workflow 停活 60 天后会被禁用。
- **打开 Wiki、Discussions、Projects 与 homepage。** 每项都只是一个开关。它们输了:那会开出与仓库内已受门禁管理的文档重复的房间。
- **让 submodule 自动升级。** pin 会跟着 dsh 走。它输了:设计是「钉住 + 人工重抽取」,跟发布走的固定动作才让 provenance 门禁保持意义。

## Consequences

**换来了什么。** 公开的每个决定各有一个落点,后来的维护者拿到的是写明的许可证、披露规则、身份改写与 CI 形状,而不是一份要重新拼出来的对话记录。

**代价是什么。** 改写会换掉全部提交 SHA，已关闭 PR 对旧提交的引用随之失效。

**留给读者什么。** 工作自己排了序：这些决定点名的基线 bump、策略文档、workflow 与脚本在各自所属的状态落地，任何平台行为都不早于授权它的那个状态——可见性切换、rulesets 与发布只在各自的状态、且只在维护者授权后发生。
