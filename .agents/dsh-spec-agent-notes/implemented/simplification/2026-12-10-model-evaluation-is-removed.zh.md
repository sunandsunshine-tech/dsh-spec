# Agent Note: 模型评测已移除

Status: implemented

[English](2026-12-10-model-evaluation-is-removed.md) | 中文

## Problem

仓库曾维护一套模型评测机制，其目的是证明技能文本产生了预期行为。一次运行依赖 Codex CLI（命令行界面），即 `CODEX_BIN` 与隔离的 `CODEX_HOME`，以及带 tmpfs 配额的 bubblewrap、持有提供方凭据的宿主侧代理和默认 30 分钟的截止时间；随后由评审人对照场景断言为保留的响应与产物评分。

该语料包含 123 个行为场景、134 个触发探针与 154 次保留运行，分布在 5,082 个文件中（13.1 MB 的已跟踪内容，工作树中约 29 MB）。运行器与策略模块共 4,315 行，绑定场景、证据与运行器安全的测试共 12,460 行。技能文本改动要等待模型运行与评审人评分，而当前性规则会在场景、输入或承载行为的技能文件发生改动时使证据失效。该实现是 Codex 专用的，其核心主张——一次保留运行演示了一种行为——由评审人认证，无法独立核验。这笔反复出现的成本拖慢了技能改动，却没有改变这些改动所做的决定。

## Decision

仓库不再承载模型评测机制。`tests/skill-evals/` 已不存在，其中包括 Codex 运行器（`run-model-eval.mjs`）、其沙箱与代理模块、`runner-safety.mjs`、`evidence-policy.mjs`、各技能的 `evals/evals.json` 清单与触发语料、评测 fixture（测试前置数据），以及保留的 `evidence/` 树。

为该机制而设的验证测试同样不存在：`tests/skill-scenarios.test.ts`、`tests/runner-safety.test.ts`、`tests/evidence-policy.test.ts`、仅用于评测的浏览器采集与发布 fixture 控制，以及它们的暂存与证据根目录辅助函数。确定性覆盖仍保留在保护已交付行为的地方：浏览器 GIF 编码器测试、真实媒体场景与 fixture Git 进程组测试。`waitForProcessGone` 位于 `tests/helpers/process.ts`，供仍然需要它的翻译测试使用。

周边基础设施不再点名该机制：`scripts/verify-corpus.ts` 没有评测树的翻译排除项，`vite.config.ts` 与 `.gitignore` 没有评测相关模式，`tests/repository-shape.test.ts` 没有评测根目录断言。`tests/AGENTS.md` 只描述仍然存在的测试。

锻造流程不要求任何评测产物。锻造出的技能不携带开发期的评测场景，不携带记录下来的触发评测，也不携带 `evals/evals.json`。description 的质量依据来源的实际角色、触发时机、对象与排除项，以及锻造出的技能正文所提供的边界来评判。技能改动是否可接受，由确定性门禁与常规评审决定。

原本拥有被移除证据模型的记录已归档：[模型证据只证明它实际检验的行为](../../archived/testing/2026-11-23-model-evidence-binds-changed-behavior.zh.md)、[模型证据运行器将模型输出视为不可信内容](../../archived/testing/2026-11-24-model-evidence-runner-bounds-hostile-output.zh.md)与[证据跟随变更主张](../../archived/testing/2026-11-25-evidence-follows-the-change-claim.zh.md)。其他引用保留模型运行的活动记录保有其记载的设计决定；这些引用是历史出处，不是当前的验证。

## Alternatives considered

**保留运行器但停止运行它。** 休眠的运行器仍然需要 Codex、沙箱与代理配置、保留的语料和证据测试，而且会让下一次技能改动重新承担同样的成本。移除该机制比保留一个不再使用的机制更便宜。

**用与提供方无关的运行器替换 Codex。** 模型提供方并不是唯一的成本：沙箱、凭据代理、截止时间、输出边界、证据格式与评审人评分全都还在。替换只是把维护转移到别处，而不是移除它；也没有证据表明换一个提供方会改变技能决策。

**保留场景但丢弃保留证据。** 场景是模型运行的输入；没有运行，它们什么也决定不了。没有保留的响应与产物，评审人就无法核验该主张，因此这保留了昂贵的那一部分，却移除了可评审的那一部分。

**只保留触发评测。** 选择探针比行为场景便宜，但它们仍然需要已安装的技能，并且每次修改 description 都要重复调用模型。锻造流程可以从来源判断同一个触发边界，而 description 的漂移仍属于评审的职责。

**只在 CI 中运行该机制。** CI 会依赖模型提供方、沙箱和凭据，一个缓慢、昂贵且特定于提供方的步骤会变成必需的门禁。仓库的确定性门禁已经覆盖机械约定。

## Consequences

- 技能文本改动不再等待 Codex、bubblewrap、凭据代理或 30 分钟的截止时间。
- 仓库失去保留的行为模型证据。提示词或 description 改动依据其来源边界、确定性检查与评审来评判，而不是依据记录下来的模型运行。
- 已跟踪的树减少 5,082 个文件（13.1 MB 的内容），并同时减少 4,315 行运行器代码与 12,460 行评测测试代码。功能套件不再包含模型运行器与证据策略用例。
- 重新引入模型评测的决定必须指明一个不依赖提供方的运行器、一种允许每次技能编辑都运行一次的成本，以及一条该运行确实会改变的决定规则。恢复已删除的 Codex 专用运行器并不满足这一条件。

## Testing

- `pnpm test` 覆盖其余功能套件，包括浏览器 GIF 编码器与 fixture 隔离。
- `pnpm run test:browser-gif` 使用本机 `ffmpeg` 与 `ffprobe` 覆盖保留的真实媒体场景。
- `pnpm run check:corpus` 覆盖技能语料、笔记树与维护中的翻译配对。
- `pnpm run check:static` 覆盖格式、lint 与类型。
- `pnpm run skill:verify-bundles` 确认已交付的脚本 bundle 仍与其来源一致。
- 在仓库中搜索 `tests/skill-evals`、`run-model-eval` 与 `model-eval`，不会返回任何源码、测试、脚本或配置引用；其余匹配是点名被移除机制的决策记录。
