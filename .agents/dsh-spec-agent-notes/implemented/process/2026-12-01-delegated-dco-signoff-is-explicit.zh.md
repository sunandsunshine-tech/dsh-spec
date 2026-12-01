# Agent Note: 委托的 DCO 签署必须明示

Status: implemented

[English](2026-12-01-delegated-dco-signoff-is-explicit.md) | 中文

## 问题

由 agent 维护的改动若要求每个提交都由人签署，会造成不必要的阻碍；而 agent 未经人明确选择就添加 `Signed-off-by`，又会使 DCO 声明无法归属。历史签署 trailer 不能确立持续授权，因为它们可能由自动化流程写入、已经过期，或挂在当前作者无法控制的身份上。

## 决策

在 agent 添加 `Signed-off-by:` 之前，仓库会从 PR（Pull Request）的 head 读取 `.github/dco-authors.yml`。名册是严格的 YAML 映射，包含 `version: 1`、`dco: "1.1"` 与 `auto_signoff_signers`。每位签署者只记录 GitHub 数字用户 id、签署者姓名、签署者邮箱与授权日期。模型与 agent 不列入名册；机器参与归 `Assisted-by:` 记录。

签署者姓名与邮箱同时匹配，才构成常设授权，允许 agent 记录 DCO 签署。名册之外的作者或 committer 会面对一个醒目的选择；在人明确选择之前，agent 会停下，不添加 trailer：

- **一次性委托签署。** agent 只为该 PR 记录人的 `Signed-off-by:`，不修改名册，并在 PR 描述中说明这次一次性委托。后续 PR 需要重新选择。
- **常设签署。** agent 将确切身份加入名册，并记录当前的 trailer。此后使用同一签署者姓名与邮箱的 PR 会采用这项常设条目。

一般任务授权、账号所有权、既往的 DCO trailer 与仓库历史，都不代表已经作出上述任一种选择。人仍是 DCO 的主体；agent 只在人明确选择后写入 trailer。

`scripts/dco-authorization.ts check` 会校验名册，`status --name='<name>' --email='<address>'` 则报告常设授权或需要人工授权。CI 会运行结构检查。仓库从 PR 的 head 读取名册，因此首次签署者可以在当前 PR 中选择加入，后续 PR 也能看到合并后的条目。

这是一条指令层面的授权边界，而不是用来防范无视仓库指令的 agent 的安全边界：拥有写权限的 agent 可以修改名册。评审必须拦下未经批准的名册增项；如果信任模型改变，就仍然需要更强、仅限人工的签署途径。

本记录取代了早先关于 agent 绝不替他人签署的表述。[把仓库公开](2026-09-24-opening-this-repository.zh.md)保留采用 DCO、并要求身份必须属于人的决策；本记录负责经委托记录该人所作的认证。

## 验证

| 要求 | 证据 |
|---|---|
| 维护中的名册具有有效结构 | `node --test tests/dco-authorization.test.ts` |
| 精确的签署者姓名和邮箱会解析为常设授权 | `node --test tests/dco-authorization.test.ts` |
| 未列入名册的身份会报告需要人工授权 | `node --test tests/dco-authorization.test.ts` |
| 未知字段、重复身份、无效日期和格式错误的 YAML 都会失败 | `node --test tests/dco-authorization.test.ts` |
| CI 在提交准入前校验名册 | `node --test tests/dco-authorization.test.ts` |
| 名册 CLI（命令行界面）遵循共享的帮助与用法约定 | `node --test tests/cli-contract.test.ts` |

## 曾考虑的替代方案

**要求每个提交的签署都由人撰写。** 这能保留直接认证，但会破坏低干预的 agent 工作流。它落选，因为一次 PR 级选择或常设选择既能授权机械写入 trailer，又能保留人的责任。

**根据某位作者的既往 DCO 提交推断常设授权。** 这无需新增文件。它落选，因为历史不能证明同意，无法表达撤销或授权范围，而且其中有些 trailer 可能是在未经授权的情况下生成的。

**只从基础分支读取名册。** 这构成更强的安全边界，因为当前 PR 无法为自己授权。它落选，因为首次签署者无法在当前 PR 中选择加入，而需要另作一次策略变更。

**在名册中列出每个获授权的 agent 或模型。** 这看起来更严格。它落选，因为 DCO 的主体是人，模型名会频繁变化，而实际的机器参与已经归 `Assisted-by:` 记录。

**将每次一次性授权绑定到树或补丁摘要。** 它能在授权后机械检测内容变化。它落选，因为人的明确选择本就在最终 diff 之后作出，而额外状态会给这套可信 agent 工作流增加不必要的机制。

**移除 DCO。** 这会彻底消除授权问题。它落选，因为本仓库有意把 DCO 用作入站权利安排。

## 后果

- 常设签署者的一次授权即可覆盖 agent 记录的 DCO trailer；一次性签署者只能授权当前 PR。
- agent 必须停下并询问，不能把维护仓库的一般请求当作 DCO 同意。
- 名册改动可供评审，格式错误或重复的条目会在仓库门禁中按失败处理。
- `Assisted-by:` 继续记录实际的 agent/model，而不会成为 DCO 授权字段。
- 仓库指令能防止意外自我授权，却无法阻止无视这些指令的 agent 修改 PR head 上的名册。
