# Agent Note: Assisted-by 指明 agent 与模型

Status: implemented

[English](2026-12-01-assisted-by-names-agent-and-model.md) | 中文

## 问题

Git 把 `Assisted-by:` 当作普通的 trailer 键接受，却不赋予其值任何含义。若没有仓库规则，这个 trailer 就会记录 harness、不带版本信息的产品、模型或工作流角色。这种歧义使机械检查无法区分身份与叙述，无法对重复出现的 subagent 去重，也无法说明贡献者必须披露什么。

现有的外部策略并未消除这项选择。[Linux 7.2](https://docs.kernel.org/7.2/process/coding-assistants.html) 要求使用 `AGENT_NAME:MODEL_VERSION`；[Linux 7.3](https://docs.kernel.org/7.3/process/coding-assistants.html) 将其缩减为 `LLM`，Linux 后来还[取消了这项 trailer 要求](https://github.com/torvalds/linux/commit/1e035297ffdadf2184c3c773b8c098e372324aaf)。[Mesa](https://docs.mesa3d.org/submittingpatches.html) 要求使用不带版本的 `LLM` 值，并规定不要宣传模型；[LLVM](https://llvm.org/docs/AIToolPolicy.html) 则让工具名保持自由格式。因此，本仓库声明自己的约定，而不把某个项目的局部选择呈现为普遍规则。

## 决策

每条由 AI（人工智能）协助的提交都按以下规范形式，记录对已提交改动或其决策有实质贡献的每个不同 AI agent/model 组合：

```text
Assisted-by: <agent-name> (<model-id>)
```

`<agent-name>` 指明运行模型的产品或 harness，例如 `OpenAI Codex`。`<model-id>` 是该运行时报告的模型标识符，作为不透明标识符原样保留，而不是按语义版本解析。运行时未提供模型标识符时使用 `unknown`；不得猜测。

每个不同的 agent/model 组合只记录一行，不论它被多少个会话、分支提交或 subagent 使用。任务角色、工具名、上下文拓扑、会话数量和评审说明属于 PR（Pull Request）的 [AI Usage 一节](../../../../skills/dsh-spec-pr-description/references/ai-usage.md)，而不属于 trailer。

每条规范的 `Assisted-by:` 行都采用精确的键拼写，并与人类的 `Signed-off-by:` 共用同一个连续的最终 trailer 块。区间门禁会拦下空值、已识别的格式占位符、仅含不可见字符的身份、非规范键、最终块之外的值，以及在忽略 Unicode 格式字符后对 agent 名称进行 ASCII 不区分大小写比较时重复的最终块身份。它校验规定的值形状与位置；agent 名称是否实际指明 harness，仍由评审判断，门禁也无法证明运行时标识符属实，或推断缺少 trailer 就意味着没有 AI 参与。

历史值保持不变，因为它们是不可变的提交元数据。该规则适用于门禁接纳的提交，包括每个已落地的 squash 提交，且不会改写既有历史。

供人阅读的规则与示例位于 [`CONTRIBUTING.md`](../../../../CONTRIBUTING.md)。根目录的 [`AGENTS.md`](../../../../AGENTS.md) 承载操作性表述。[把仓库公开](2026-09-24-opening-this-repository.zh.md)拥有允许并披露 AI 协助的更广决策；[squash 提交主题由非合并提交数量决定](2026-11-26-squash-subjects-follow-the-non-merge-commit-count.zh.md)则在其主题应用点上应用 trailer 规则。

## 验证

| 要求 | 证据 |
|---|---|
| 最终块中的规范 agent/model 组合会通过 | `node --test tests/dco.test.ts` |
| 不同的 agent/model 组合会通过，而同一个 agent/model 组合出现两次会失败 | `node --test tests/dco.test.ts` |
| 接受 `unknown`，无需捏造模型标识符 | `node --test tests/dco.test.ts` |
| 空值、已识别的占位符、仅含不可见字符、仅角色、尾部叙述和多词模型值会因未满足规定的形状而失败 | `node --test tests/dco.test.ts` |
| 非规范的键拼写会失败 | `node --test tests/dco.test.ts` |
| 最终块之外的规范头部行会失败 | `node --test tests/dco.test.ts` |

## 曾考虑的替代方案

**保留自由格式的值。** 这能保留所有历史拼写，但门禁无法区分 agent 名称与角色，也无法强制落实「必须写明机器」的既定要求。它落选，是因为仓库需要稳定的身份形状。

**采用 Linux 7.2 的 `AGENT_NAME:MODEL_VERSION`。** 它一度是最清晰的已发布格式，但 Linux 7.3 取代了它，后来 Linux 又移除了这项要求。它落选，是因为这会绑定到已过时的约定，同时不主张存在稳定的外部权威。

**采用 Mesa 不带版本的 `LLM`。** 它简单，并能避免披露模型。它落选，是因为本仓库有意记录参与的 agent/model 组合；不带版本的标记无法区分不同的参与系统。

**把角色、工具和会话拓扑放进 trailer。** 这能描述更多工作流，但会使 trailer 变成叙述性文本、变得不稳定，且难以跨提交比较。PR 的 AI Usage 一节已经负责这些细节。

**规范化别名，或猜测缺失的模型。** 这会生成看起来更整齐的值，代价是归因一个运行时并未报告的模型。它落选，是因为 `unknown` 更诚实，而模型标识符是不透明的。

## 后果

- 贡献者得到一种规范的身份形状；运行时隐藏模型时，也有有效的回退方式。
- 同一个 agent/model 组合被重复使用时，会折叠成一条 trailer；不同的参与系统仍可区分。
- 门禁现在强制检查键拼写、值形状、最终块位置和重复身份，同时把真实性与完整性留给评审。
- 既有提交历史保持可读且不变；新的提交区间与已落地的 squash 提交必须满足这项规范。
