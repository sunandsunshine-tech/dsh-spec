# Agent Note: 抽取基线按 pin 缓存

Status: implemented

[English](2026-12-01-extraction-baseline-is-cached-by-pin.md) | 中文

## 问题

`submodules/dsh` 的基线按 pin 固定，是 DeepSeek Harness 的一份大型快照，但常规仓库操作不会读取它的工作树。受管理 worktree 在启动时并不包含该 submodule，而需要运行功能测试套件的 agent 通常会执行 `git submodule update --init --recursive`。Git 随后会为该 worktree 创建一份独立的 submodule Git 存储，并下载仓库的完整历史。一次观察到的 checkout 下载了 837,226 个对象，形成一个 460.66 MiB 的 pack，检出了 245 MiB 文件，并在经历一次传输重试后耗时 193.5 秒。

同一个仓库还曾有 15 份位于各 worktree 本地的 submodule 存储，总计约 6.2 GiB，彼此之间没有 alternates。因此，尽管[仓库形态测试](../../../../tests/repository-shape.test.ts)只检查 pin 指定的 commit 上是否存在相应路径，这项成本仍被反复支付。该 submodule 是 provenance 来源，不是构建依赖；常规技能编辑、静态检查和语料检查都不会使用它。

## 决策

按每个超级项目和每个 pin 各缓存一次基线对象。只有必须读取上游树的任务才会创建工作树 checkout。

### 共享缓存

`scripts/sync-baseline.ts` 读取索引中 stage 0 的 `160000` gitlink，从匹配的 `.gitmodules` 小节解析 submodule URL，并把深度为 1 的裸仓库存放在：

```text
<git-common-dir>/dsh-spec-baselines/<pin>.git
```

缓存路径位于超级项目的 Git 元数据内，因此 linked worktree 可以共享它。缓存未配置 remote，也不保留带凭据的 URL。如果根 notice 指定了 tag，sync 会直接抓取该准确 tag，并验证它剥离后指向 gitlink 的 pin。如果没有可用的 notice tag，sync 会先按对象 ID 请求该 pin，并且只在遇到明确失败后才回退到剥离后的 tag。它从不抓取完整历史。

命令接口如下：

```sh
pnpm run baseline:sync
pnpm run baseline:check
pnpm run baseline:checkout
```

`sync` 获取并验证缓存，但不创建工作树。`check` 只读且离线。`checkout` 从缓存创建或验证位于 `submodules/dsh` 的 linked worktree，供抽取、比较或直接读取上游使用。

### 失败边界

缓存必须是真实的裸仓库，必须是深度为 1 的浅克隆，必须保留准确的 pin ref，并且在已声明当前 notice tag 时必须保留该 tag。同一个 pin 的第二个有效 tag 会加入同一缓存，而不会强制生成第二份对象快照。无效缓存绝不会被覆盖。

按 pin 加锁会将受支持的缓存修改方串行化：sync、checkout 与缓存清理。如果某把锁的同主机持有进程已不存在，就通过受保护的原子重命名回收该锁；仍在运行的、远程的或无法识别的持有者都会作为可见失败保留下来。直接 Git 命令与文件系统修改会绕过这项协作式锁。已有的外来、脏、带隐藏索引标志或 pin 不匹配的 checkout 均保持不动。对于缺失或为空的 checkout 路径，可以在清理陈旧的缓存注册后重新创建。

缓存在唯一的暂存目录中构建，并且只有在 commit、tree、深度、notice tag、浅克隆状态和连通性检查全部通过后，才通过重命名发布。抓取与验证失败会保留原始的错误身份，单独报告任何清理失败，并且不会发布不完整的缓存。

### 测试与 CI 消费方

仓库形态的 provenance 检查从缓存读取 Git 对象，不再要求存在已检出的 submodule。它还断言根 notice 的 tag 与 commit 所指的 pin 都与该 gitlink 相同。功能测试套件仍保持离线；缓存缺失时，会给出运行显式 sync 命令的提示。

`.gitmodules` 把 submodule 标记为 `shallow = true`，供绕过缓存、直接运行标准 Git 命令的调用方回退使用。在必需检查上下文的过渡期内，`checks` 工作流为 Agent Notes 及其兼容性 DCO 抓取完整的超级项目历史，`metadata` 工作流为 DCO 这样做；两者都禁用递归 submodule 检出。`checks` 工作流在功能测试套件之前运行基线 sync。

仓库常驻指令（standing instructions）和贡献者指南要求在 `pnpm test` 前执行 sync，只允许需要上游树的任务进行检出，并从常规工作流中省略递归更新。现有的 worktree 本地 submodule 存储仍由 Git 的 worktree 本地 submodule 机制拥有；[基线缓存清理决策](2026-12-01-baseline-cleanup-removes-unborrowed-caches.zh.md)明确将它们排除在只处理缓存的边界之外。

## 曾考虑的替代方案

**只设置 `shallow = true`。** 它把观察到的对象 pack 从 460.25 MiB 降至 53.34 MiB，并继续作为回退方案保留；但每个 worktree 仍会重复抓取，并重复完整检出 245 MiB 文件。它既不共享对象，也不让测试摆脱对工作树的依赖。

**保留标准的每个 worktree 各一份 submodule 克隆。** 它使用广为人知的 Git 接口，但实测到的重复已经产生了 6.2 GiB 的冗余存储和多分钟的网络路径。熟悉感无法弥补在每个 worktree 中各存一份同一个不可变 pin 的代价。

**设置 `update = none`。** 它会抑制意外检出，但静默缺失会破坏功能测试套件与抽取，而且没有有用的恢复路径。仓库需要的是已 pin 对象的明确来源，而不是一个被禁用的 submodule。

**使用 `submodule.alternateLocation = superproject`。** 一次 linked worktree 探测在超级项目本身没有 alternates 时，并没有创建所需的 alternates。这一行为依赖超级项目的 alternate 链，而不是指明必须共享的仓库和 pin。

**把缓存放在用户的 XDG 缓存目录中。** 它不受仓库管理，并可能在无关的克隆之间共享。位于公共 Git 目录下、按超级项目划分的缓存，会让身份与清理跟随该 checkout，而不是依赖机器的环境状态。

**使用 Actions 缓存或无 blob 的部分克隆。** 托管 CI 会获得一台全新机器，因此 Actions 缓存增加了 restore-key 与锁状态，却没有取代把 pin 实际取到本机的需要。无 blob 克隆会让离线测试与抽取依赖后续的网络抓取。所交付的缓存会抓取完整的深度为 1 的树快照。

**把一份已检出的基线通过 symlink 或 bind 接入每个 worktree。** 这样能避免重复检出，却会把受跟踪的 gitlink 路径变成外部文件系统依赖，并使 `git status`、抽取和清理变得有歧义。共享对象能保留普通 Git 的语义。

## 后果

常规受管理 worktree 仍是一个较小的超级项目 checkout，而首次显式 sync 只抓取被 pin 固定的快照。测得的当前缓存包含 27,354 个对象，位于一个 53.18 MiB 的 pack 中；后续 sync 可以离线复用它，worktree 也能在不检出基线的情况下运行功能测试套件。

缓存位于 Git 元数据下，处于正常工作树可写根目录之外。受沙箱限制的 agent 可能需要一次批准才能 sync 它，而删除缓存会破坏每一个借用该缓存的 worktree。

浅缓存无法回答任意的历史查询。需要更早历史的任务必须显式抓取该 pin 或加深缓存；当前 pin 的树仍是必需的基线。相对 submodule URL 和 SHA-256 仓库不受这一首个实现支持，并会以明确的诊断信息失败。

现有的完整历史存储不会被自动回收，并仍处于共享缓存清理边界之外。这一变更改善未来的 worktree，同时使这部分 worktree 本地 Git 占用保持不变。

## 验证

`pnpm test` 通过 734 项测试，其中包括 36 个基线缓存用例和 14 个清理用例。它们覆盖 pin 与 notice tag 解析、深度为 1 的缓存创建和复用、直接 URL 传输、替代 tag、准确的缓存深度、离线检查、URL 脱敏、历史遗留存储的保留、并发进程、陈旧锁、同步锁回调约束、锁身份清理、恢复记录确切路径的隔离项而不破坏将其 Git 目录记录在隔离项内部的 checkout、受支持 checkout 与最终删除的竞争、缺失与空 checkout 的恢复、外来与脏路径、隐藏索引标志、损坏缓存以及 checkout 创建。

`pnpm run check:static` 报告 207 个文件格式正确，并在 196 个受检文件中没有 lint、警告或类型错误。`pnpm run check:corpus` 通过了 16 个技能入口、活动 Note 树、冻结归档、70 个翻译配对和 vendored notices。`pnpm run skill:verify-bundles` 报告六个一致的 bundle。

真实的 `baseline:sync` 会把 `dsh-v0.2.3-alpha.3` 解析为 `841f76d3c51966375ebed9b25512ebce4ac02079`，发布一个没有本地 remote 的 53.18 MiB 深度为 1 的缓存；`baseline:check` 可在 `submodules/dsh` 仍为空时离线成功。
