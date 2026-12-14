# Agent Note: Dependabot 通过 GitHub 的 web-flow 账号提交

Status: implemented

[English](2026-12-14-dependabot-commits-through-github-web-flow.md) | 中文

## 问题

Dependabot 的 action 版本更新又一次过不了 DCO 门禁，原因有两个，彼此独立。

`git interpret-trailers --parse` 会把 `---` 行当作 Git 的提交信息分隔线，因此对于在最后一段之后含有这一行的信息，它报告没有任何 trailer。Dependabot 的正文总在 `updated-dependencies` 块之前包含这一行，于是位于其后的固定 `Signed-off-by` trailer 对门禁不可见。每一条引用了 `---` 分隔线的提交都有同样的问题，这使得一行可写的正文内容决定了签署是否会被看到。

GitHub 通过它自己的 `web-flow` 账号创建 pull request 提交，因此它报告的 committer 是 `User`，绝不会是该机器人。[固定地址记录](2026-10-13-dependabot-signs-with-a-fixed-address.zh.md)要求 `committer.type === 'Bot'`，而这是任何 Dependabot 提交都不携带的事实，因此它新增的豁免永远无法命中。

## 决策

门禁用 `git interpret-trailers --no-divider --parse` 解析最终 trailer 块，因此提交正文中的 `---` 行仍然是正文文本。

写明列入白名单机器人的提交，可以按两种 GitHub 侧形态中的任一种被接受，而两种形态都要求 `commit.verification.verified`：

- GitHub 把 committer 解析为该提交点名的机器人，与之前相同；
- 列入白名单的机器人是提交的作者，GitHub 把该作者解析为该机器人，并把 committer 解析为它自己的 `web-flow` 账号。

第二种形态保持狭窄，因为只有 GitHub 才会把提交归属到 `web-flow`：本地创建的提交以作者本身作为 committer，因此 fork 的贡献者无法造出这种形态；而通过 GitHub 界面提交的人，其身份是作者，而不是机器人。规则仍然是一次只允许一个列入白名单的机器人，与之前完全一致；一条使用 Dependabot 作者地址、但其 GitHub 作者账号是别人的提交，仍然会失败。

## 曾考虑的替代方案

**接受机器人作为作者时的任何 `User` committer。** 少一个条件，但一条以机器人名义在本地提交的伪造提交就会通过，而这正是 committer 解析要抓的情形。

**保留严格的 committer 规则，逐条手工落地每次版本更新。** 门禁不动，但每周的通道保持红色，而那条新增豁免、本意是终止手工操作的记录也会继续名不副实。

**仅信任签署 trailer。** trailer 可由贡献者写入，因此它无法证明是谁创建了提交。

**把 `web-flow` 加入白名单机器人。** 它不是本仓库接受的机器人身份；被接受的身份是创作该提交的应用，而 `web-flow` 只说明 GitHub 把它写了下来。

**只修复分隔线问题。** 它是真实缺陷，这一点照旧修复，但仅靠 committer 规则仍会拦下每一条 Dependabot 提交。

## 后果

- Dependabot 的版本更新以通过状态到达，并携带门禁仍然要求人类提供的那份签署完成合并。
- 任何提交正文中的 `---` 行都不再隐藏它的 trailer 块，因此分隔线无法决定门禁读取哪些签署。
- 门禁还会向 GitHub 查询作者归属：每条声称机器人身份的提交要查询五次，而不是三次。
- 一条通过作者地址声称机器人身份、但其 GitHub 作者账号并非该机器人的提交会失败，即使存在一份已验证的签名。
- 2026-10-13 记录保留签署比较与豁免的理由；本记录负责账号归属的形态。

### 测试

`tests/dco.test.ts` 覆盖 Dependabot 带有 `---` 分隔线的真实信息形状、分隔线所在信息不含任何签署的情形、对 web-flow committer 的接受、GitHub 把作者解析为另一账号时的拦下，以及签名未经 GitHub 核验时的拦下。在改动落地之前，门禁已针对它所解锁的那个实际 pull request 运行过。
