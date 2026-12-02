# Agent Note: 从上游 CI 测试可靠性技能锻造 dsh-spec-ci-test-reliability

Status: implemented

[English](2026-11-20-forging-dsh-spec-ci-test-reliability.md) | 中文

## Problem

技能集合没有处理“单独运行通过，但在 worker 并发、共享主机资源、进程全局修改、平台差异或异步清理下失败”的工作流。面对不稳定测试，Agent 可能在没有确认原因时延长 timeout、增加重试、让整套测试串行或削弱断言。

上游 `dsh-ci-test-reliability` 包含缺失的流程和诊断参考，但它点名单一仓库的测试策略、防御模式文件、测试运行器、CI 提供方、workflow、runner 拓扑和命令选择技能。逐字移植会携带另一个项目的工具链和证据。

## Decision

本包交付 `dsh-spec-ci-test-reliability`，作为面向 CI 或等效测试执行通道中测试的通用化技能。它拥有测试隔离、执行拓扑建模、资源分配、进程全局状态约束、平台语义、确定性测试执行通道耗时的设计、timeout 预算、状态同步、静止清理、回归证明、不稳定掩盖拒绝规则和只读 flaky 诊断。生产环境中的延迟、吞吐、内存和响应性不属于该技能。

快速契约／共享真实资源场景的默认规则位于 `Design the smallest sufficient test`。仅诊断请求只读的规则位于 `Diagnose existing flakes`。执行拓扑章节不再点名任一默认规则，因此每条规则只有一个使用点。

仅诊断请求检查既有 CI 证据，不修改代码、workflow、重跑状态或配置。只有在明确授权修复后，CI 才成为复现环境，而且每次运行只改变一个疑似归属方。只有在同一修订上的失败伴随明确重叠的资源命名空间，并且隔离或缩减拓扑能够把该条件与逻辑缺陷区分开时，才能认定竞争已被测量；仅靠强制重叠 barrier 在无外部负载时复现的失败属于确定性竞争，重试与增大 timeout 都不能修复。入口拥有掩盖性修复拒绝清单，参考只引用该归属方，不维护第二份副本。

该技能把测试设计与命令选择分开。它先陈述使用项目检查选择实践的通用要求，再点名 `dsh-spec-pre-push-checks`：

`(when available, use the dsh-spec-pre-push-checks skill)`

交付目录包含：

- `SKILL.md` —— 可靠测试流程。
- `references/ci-flake-diagnosis.md` —— 证据与诊断流程。
- `THIRD_PARTY_NOTICES` —— 来源关系以及完整的上游与仓库许可证 notices。

该技能不携带脚本，也没有运行时依赖。其决定依赖采用项目的证据，而不是一个能够判断 readiness、因果所有权或充分复现拓扑的工具。

## Source and revision

上游来源基线于 2026-11-23 读取：

- 仓库：`https://github.com/deepseek-ai/deepseek-harness`
- 基线：`dsh-v0.2.3-alpha.2`（`4b399c39a6d1479cd84ca591b4d7c88e24d38a96`），读取于 2026-11-23
- `.agents/skills/dsh-ci-test-reliability/SKILL.md`
- `.agents/skills/dsh-ci-test-reliability/references/ci-flake-diagnosis.md`

## Settings

- 发布授权：维护者已授权把该技能发布到本包，并创建对应子议题与 pull request。
- 交付语言：英文。
- 触发语言：description 追加中文术语。
- 记录语言：英文，附带中文对侧和配对记录。
- 运行时：没有随包可执行文件；示例使用可移植的操作系统和测试运行器概念。
- 评估：开发场景留在 `skills/` 和 `.agents/skills/` 外，只在使用临时技能副本时放入。

## Target rulings

| # | 决定 | 理由 | 回退方式 |
|---|---|---|---|
| R1 | 目标是任何其自动化测试在 CI 或等效测试执行通道中运行的软件项目，而不是单一仓库或语言。 | 本包存在的目的就是避免另一个项目的生态和工具链，同时保留上游技能的 CI 可靠性范围。 | 恢复为单一项目或语言，或移除测试执行通道边界。 |
| R2 | 测试策略、架构和生命周期规则从采用项目的常驻指令（standing instructions）及其点名的文档读取。 | 这些文档才拥有实际约束测试的事实。 | 再次写死来源路径。 |
| R3 | 测试运行器配置、CI workflow、worker 数、job 拓扑和 runner 在影响用例时从项目读取。 | 来源中的 Vitest 和 GitHub Actions 只是实例，不是通用机制。 | 恢复单一测试运行器和 CI 提供方。 |
| R4 | 命令选择与测试设计保持分离。 | 可靠的测试可能搭配不足的出站检查集，而命令选择无法修复不稳定 fixture（测试前置数据）。 | 将命令选择并入本技能。 |
| R5 | 执行拓扑包括用例、文件、worker、独立进程、job 和共享 runner。 | 一个层次的隔离不能保护另一层次共享的资源。 | 无证据地缩小拓扑。 |
| R6 | 获取的资源使用所有者的原子分配器、readiness 信号和静止完成信号。 | check-then-use 分配会与独立使用者竞争。 | 用可用性探测替代原子分配。 |
| R7 | 进程全局值必须区分“原本不存在”，并精确恢复原状态。 | 写入空值或默认值不能恢复不存在的变量或 hook。 | 把所有恢复视为等价。 |
| R8 | 平台拥有的语义是观察结果，而不是精确往返假设。 | 精度、名称大小写、句柄释放和权限因平台而异。 | 用单一平台语义假设所有平台。 |
| R9 | timeout 是点名等待工作的预算，不是同步机制。 | 延长 timeout 可能只是把竞争变慢，没有证明 readiness 或完成。 | 把延长 timeout 当作修复。 |
| R10 | 清理必须等待拥有的完成信号。 | abort、close 或 kill 返回不能证明工作已经停止。 | 把命令返回当作静止。 |
| R11 | 回归需要负向控制和拓扑专属证据。 | 反复运行不能证明重叠，也不能证明目标缺陷会失败。 | 接受重复执行作为充分证据。 |
| R12 | retry 和全局串行化不是默认修复。 | 它们掩盖所有权和拓扑缺陷，并让整套测试承担成本。 | 默认允许掩盖。 |
| R13 | 仅诊断请求保持只读，只分类证据，不改变代码、workflow 或重跑状态。 | 调查权限不包含修复权限。 | 允许诊断触发无关修改。 |
| R14 | 评估清单和 fixture 仅作为开发侧资产。 | 采用者需要运行时指令，而不是本仓库的开发提示和样本失败。 | 把 eval 放入技能交付树。 |
| R15 | 确定性测试执行通道耗时是设计反馈：默认采用快速契约用例加上一个共享的昂贵场景，只在结果可能不同的执行通道重复外部工作。它不是生产性能声明。 | 更长的 timeout 会保留重复 setup 和过宽覆盖，只会让套件更慢、信息更少。 | 把更大的 timeout、生产性能分析或完整的外部工作矩阵当作默认。 |
| R16 | 交付名称是 `dsh-spec-ci-test-reliability`，在本包命名空间下保留上游 `dsh-ci-test-reliability` 名称。 | 来源与安装后的技能保持可识别，不需要第二套命名词汇，且 #131 要求单来源通用化移植保留上游语义词干。 | 改回偏离上游来源的名称。 |
| R17 | 仅诊断工作保持只读。可以检查既有 CI 证据，但代码、workflow、重跑和 CI 配置变更需要明确修复授权；只有获得授权后，CI 才能作为复现环境，且每次运行只改变一个疑似归属方。 | 调查权限不等于修改权限，同时改变多个归属方会破坏因果归因。 | 把诊断当作修复授权，或在只读调查中可变地使用 CI。 |
| R18 | 只有同一修订上存在明确重叠资源命名空间，并由隔离或缩减拓扑把竞争与逻辑缺陷区分开时，才认定竞争已被测量。无外部负载、由 barrier 产生的失败是确定性竞争；重试和增大 timeout 都不能修复。证据不足以区分时保持未解决。 | 拓扑是因果证据，不是最终修复。重试会掩盖两类问题，并让确定性缺陷看起来像偶发失败。 | 仅凭重复执行或负载分类重叠，或没有分离就批准重试。 |
| R19 | 入口拥有完整的掩盖性修复拒绝清单与有界竞争重试例外。诊断参考引用该归属方，只保留诊断专属证据与分类规则。 | 重复清单会漂移，并让一个归属方看起来能推翻另一个；入口同时服务于设计与诊断。 | 恢复第二份掩盖清单，或把决策归属移到参考。 |

## Constraint dispositions

`SK` 是上游 `SKILL.md`；`FD` 是 `references/ci-flake-diagnosis.md`。目标位置是 `skills/dsh-spec-ci-test-reliability/` 中对应的小节。

| # | 来源 | 约束 | 处理 | 目标位置 | 依据 |
|---|---|---|---|---|---|
| S0 | `SK:1–8` | 名称、description、标题与范围：真实 CI 拓扑下的可靠测试；隔离属于本技能，命令选择不属于。 | Adapt | 元数据、标题与开头 | 删除来源产品，保留 CI 语义词干，并把拓扑通用化到 CI 或等效测试执行通道。 |
| S1 | `SK:10–16` | 阅读测试层级、生命周期和 CI 拓扑规则；命令选择分开处理。 | Re-bind | Read the owning rules | 绑定到采用项目的声明和检查选择实践。 |
| S2 | `SK:18–29` | 建模文件、worker、进程和共享 runner；识别资源所有者、分配、就绪、清理和完成；不要串行化整套测试。 | Keep | Model the execution topology | 产品名无需修改，规则本身与框架无关。 |
| S3 | `SK:31–41` | 原子分配端口、临时根目录、命名空间和独占路径；区分稳定标识与临时资源。 | Adapt | Allocate resources atomically | 用可移植的分配行为替代来源 API 示例。 |
| S4 | `SK:43–54` | 把进程全局状态视为独占资源；捕获不存在状态，立即恢复，使用有界作用域和 fallback 拦截。 | Adapt | Contain process-global state | 把仅 JavaScript 的标识替换为跨语言等价物，同时保留示例。 |
| S5 | `SK:56–65` | 尊重平台拥有的精度、环境变量名大小写、句柄释放、权限和信号。 | Keep | Respect platform-owned semantics | 通用平台规则可保留。 |
| S6 | `SK:67–73` | 根据 lane 预算 timeout；同时提高 setup 与 teardown；外层等待大于被测 timeout。 | Keep | Budget timeouts against the lane | 通用测试运行器规则。 |
| S6a | 目标要求 | 过长的确定性测试执行通道耗时属于测试设计问题，而不是 timeout 预算问题；区分慢工作与快速契约，并运行一个共享的代表性昂贵场景。 | Adapt | Design the smallest sufficient test | 防止延长 timeout 掩盖重复 setup 或过宽矩阵，同时保持与生产性能的边界。 |
| S7 | `SK:75–83` | 以 readiness、状态转换、拥有的 promise 和 barrier 同步；timeout 只限制等待；恢复真实时间。 | Adapt | Synchronize on state | 删除 Node/Vitest 词汇，保留规则。 |
| S8 | `SK:85–89` | 获取后立即登记清理，分离所有拥有的资源，并等待静止。 | Keep | Dispose to quiescence | 通用生命周期约定。 |
| S9 | `SK:91–100` | 用失败控制证明目标回归；在相关处证明重叠或跨进程隔离。 | Keep | Prove the intended regression | 通用证据规则。 |
| S10 | `SK:102–116` | 拒绝 timeout、retry、串行化、吞错、弱断言和基于 sleep 的掩盖；保留有界外部提供方重试。 | Keep | Reject flake-masking fixes | 保留明确的外部边界例外。 |
| S11 | `SK:118–120` | 既有 flaky 使用诊断参考；仅诊断保持只读。 | Keep | Diagnose existing flakes | 通用权限边界。 |
| S12 | `SK:122–131` | 用最小聚焦回归和拓扑专属证据验证；只报告观察结果。 | Keep | Validate and report | 通用报告规则。 |
| F0 | `FD:1–11` | 固定修订、workflow 或 job、runner、时间、失败签名和可比较运行；使用 CI 证据。 | Re-bind | Freeze the evidence | 用采用项目的 CI 日志和元数据替代单一 CI 提供方。 |
| F1 | `FD:13–26` | 分别分类资源冲突、生命周期、全局污染、同步、平台、产品并发、外部提供方和 runner 失败。 | Keep | Classify the failure | 类别与产品无关。 |
| F2 | `FD:28–42` | 在最小相关拓扑复现，匹配配置，记录平台限制，并以 barrier 证明竞争。 | Adapt | Reproduce the smallest relevant topology | 用采用项目的运行器和进程替代 Vitest。 |
| F3 | `FD:44–48` | 获得授权后修复分配、readiness、全局状态或 teardown 所有者；把 fixture 数据与资源分配分开。 | Keep | Fix at the owner | 通用所有权规则。 |
| F4 | `FD:50–60` | 只有分类完成、复现或明确限制、负向控制、恢复或清理证据、观察到的检查状态齐全时才结束。 | Adapt | Close the investigation | 用采用项目的 CI 检查状态替代 Actions 状态。 |
| F5 | Issue #235 诊断权限要求 | 既有 CI 证据只读；可变 CI 复现只有明确修复授权后才开始，且每次运行一个疑似归属方。 | Adapt | Freeze the evidence；Reproduce the smallest relevant topology | 区分检查与修改，并保持因果归因（R17） |
| F6 | Issue #235 竞争分类要求 | 竞争需要同一修订的重叠证据以及隔离或缩减证据；强制 barrier 识别确定性竞争，未分离的情况保持未解决。 | Adapt | Classify the failure；Reproduce the smallest relevant topology | 由拓扑区分竞争与逻辑缺陷（R18） |
| F7 | Issue #235 单一归属要求 | 主入口拥有掩盖性修复拒绝清单和有界重试例外；诊断参考引用它，不复述。 | Adapt | Reject flake-masking fixes；references/ci-flake-diagnosis.md | 移除重复决策归属方（R19） |

## Verification anchors

| # | 要求 | 锚点 | 证据 |
|---|---|---|---|
| A0 | 技能符合 Agent Skills 格式，引用只深一层，description 符合包的目录预算。 | Mechanical | skill-spec gate 通过 14 项检查；`SKILL.md` 为 152 行，约 3,029 tokens，description 为 498 字符，正文估计保持在仓库预算内。 |
| A1 | 来源的拓扑、资源、全局状态、平台、timeout、同步、清理、回归和掩盖规则都在。 | Judged | 对照 S0–S12 检查 `SKILL.md` |
| A2 | 诊断保留证据、分类、拓扑限制、所有权和只读权限；CI 复现需要明确修复授权，每次运行一个疑似归属方。 | Judged | 对照 F0–F7 与 R17 检查 `references/ci-flake-diagnosis.md` |
| A3 | 技能不把框架、CI 提供方、来源产品路径或命令写成要求。 | Judged + Mechanical | 人工评审未发现来源产品指称对象；语料的 sibling-reference 门禁通过。 |
| A4 | 推送前关系是可选项，并且只点名机制。 | Mechanical | 语料的 sibling-reference 门禁通过。 |
| A5 | 可运行 fixture 覆盖确定性端口失败、精确全局状态恢复、只读诊断、已测量竞争与确定性竞争的区别，以及重新设计一个缓慢且重复执行昂贵 setup 的套件。 | Mechanical | 仓库测试运行 fixture 的正向与负向控制，并暂存所有声明输入；直接 fixture 保持有界 timeout。 |
| A6 | 场景上的运行时模型行为。 | 判断 + 机械 | 当前 target-present `redesign-slow-repeated-suite` 运行位于 `tests/skill-evals/evidence/2026-11-26-issue-144/dsh-spec-ci-test-reliability/redesign-slow-repeated-suite/`，通过 5/5 项断言，并绑定当前场景、输入与安装技能。较早的 PR116 与 PR121 运行仍是历史证据。 |
| A6a | description 能路由 CI 与等效测试执行通道的可靠性和测试耗时工作，同时不捕获生产性能、覆盖率、文档或视觉评审任务。 | 判断 + 机械 | 当前类型化触发证据位于 `tests/skill-evals/evidence/2026-11-26-issue-144/dsh-spec-ci-test-reliability/trigger/`，通过 8/8：四个预期选中项和四个预期未选中项。每次运行都绑定 surface `72328dc29f5bc516aff27b3f36d8b44c360d18b393bf5f62f39457e5887bb479`、完整触发语料身份 `3c7f5e2f149066d13093d5d3b557c6972f9e45a6b17059c43811b0a2d0fc4ba3` 以及同一个执行身份。#144 之前的 PR126 矩阵仍为历史证据。 |
| A7 | 安装副本、notices、活跃记录树和翻译配对一致。 | Mechanical | 最终功能套件用桩化语料验证编排约定；真实语料由 `pnpm run check:corpus` 步骤拥有。决策记录、配对、notices、格式、静态与 bundle 检查均通过，此处不再复制进程计数。 |
| A8 | 入口独占掩盖性修复拒绝清单与有界重试例外；诊断使用证据与分类，不复述相互竞争的决策清单。 | Mechanical + Judged | 静态扫描比较两文件；评审确认参考点名归属方并保留诊断专属证据规则（R19/F7）。 |
| A9 | 已测量竞争与确定性竞争保持区分：竞争需要重叠加隔离，确定性竞争由无外部负载的强制 barrier 识别，其他情况保持未解决。 | Judged + Mechanical | 诊断 workflow 与可靠性 fixture 矩阵演练三种结果。仅诊断与竞争分类分支尚无专属当前模型证据；当前慢套件运行不覆盖这些分支。 |

## Pages read

读取于 2026-11-26：

- `https://agentskills.io/llms.txt`
- `https://agentskills.io/specification.md`
- `https://agentskills.io/skill-creation/best-practices.md`
- `https://agentskills.io/skill-creation/optimizing-descriptions.md`
- `https://agentskills.io/skill-creation/evaluating-skills.md`

## Alternatives considered

**逐字移植上游技能。** 它落败，因为其中的测试运行器、CI 提供方、仓库文件和命令选择机制都是单一项目的实现。

**把测试可靠性并入 pre-push checks。** 它落败，因为可靠性在设计、修改和诊断测试时使用，而命令选择只在准备推送时发生。

**不携带诊断参考。** 它落败，因为主技能会在激活时携带全部证据和复现细节，而上游已经有清晰的按需读取边界。

**增加扫描测试的脚本。** 它落败，因为因果所有权、充分拓扑、因果重叠和证据质量都需要判断，且来源没有提供精确检查器。

**把所有 retry 都视为无效。** 它落败，因为文档化的瞬时外部提供方可以在该边界使用有界重试。该例外比“用 retry 修复本地 flaky”窄。

**把每个 timeout 分组都乘以三。** 它落败，因为耗时本身已经说明存在重复 setup 或过宽的测试层；更大的预算保留了浪费的设计，并让失败更难诊断。

**让诊断隐含修复权限。** 它落败，因为请求范围决定写权限。除非用户也授权修复，诊断只报告证据和交接。

**在诊断期间把 CI 当作可变复现环境。** 它落败，因为检查不授权重跑 workflow 或修改配置，同时改变多个疑似归属方会破坏归因。可变 CI 复现只有修复授权后才开始。

**把负载下的重复失败当作已测量竞争。** 它落败，因为负载本身没有点名重叠资源，也没有把竞争与逻辑竞争区分开。无外部负载时由强制重叠 barrier 复现的失败属于确定性同步缺陷。

**在诊断参考中保留第二份掩盖修复清单。** 它落败，因为入口与参考可能对重试或 timeout 变更给出不同结论。入口拥有决策规则；参考引用它并保留诊断专属分类。

**把 eval 语料放入技能。** 它落败，因为采用者会收到开发提示和样本失败，而不是运行时能力。

## Consequences

- 本包新增一个面向 CI 或等效测试执行通道的测试设计、评审和 flaky 诊断技能，不依赖测试框架或 CI 提供方。
- 主入口携带运行规则；诊断参考只在已有概率性失败时加载。
- 可运行开发场景覆盖核心行为。PR116 与记录的 PR121 重跑保留其原技能身份和历史来源。
- 当前慢套件行为运行通过 5/5 项断言，并绑定当前场景、输入与安装技能。确定性 fixture 覆盖只读诊断、竞争分离与掩盖规则归属；仅诊断与竞争分类分支尚无专属当前模型证据。当前类型化触发矩阵通过 8/8，并仍绑定其记录的 description。
- 仅诊断请求不能修改代码、workflow、重跑或 CI 配置；获授权的 CI 复现每次只改变一个归属方。
- 只有明确重叠与隔离拓扑才能认定竞争；barrier 产生的竞争仍是确定性缺陷，不能靠重试消除。
- 来源许可证和关系随安装副本一起交付。
- 回退方式是反转实现提交；抽取 submodule 保持不变。
