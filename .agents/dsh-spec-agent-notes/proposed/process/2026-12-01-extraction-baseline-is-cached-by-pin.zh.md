# Agent Note: 抽取基线按 pin 缓存

Status: proposed

[English](2026-12-01-extraction-baseline-is-cached-by-pin.md) | 中文

## 问题

已 pin 的 `submodules/dsh` 基线是一份庞大的 DeepSeek Harness 快照，但常规仓库操作不会读取它的工作树。受管理的 worktree 在启动时不包含该 submodule，然而需要功能测试套件的 agent 常会执行 `git submodule update --init --recursive`。随后 Git 会为该 worktree 创建一个独立的 submodule Git 存储，并下载仓库的完整历史。一次观察到的 checkout 下载了 837,226 个对象，形成一个 460.66 MiB 的 pack，检出了 245 MiB 的文件；经历一次传输重试后，整个过程耗时 193.5 秒。

同一个仓库曾有 15 个位于各 worktree 本地的 submodule 存储，总计约 6.2 GiB，彼此之间没有 alternates。因此，即使[仓库形态测试](../../../../tests/repository-shape.test.ts)只检查固定 commit 上是否存在相应路径，这项成本仍会被反复支付。该 submodule 是 provenance 来源，不是构建依赖；常规技能编辑、静态检查与语料检查都不会使用它。

## 提案

基线对象按每个超级项目和 pin 各缓存一次。只有必须读取上游树的任务才会创建工作树检出。

### 共享缓存

新增的 `scripts/sync-baseline.ts` 会从当前索引读取 `160000` gitlink，从 `.gitmodules` 解析 URL，并在以下位置存放一个深度为 1 的裸仓库：

```text
<git-common-dir>/dsh-spec-baselines/<pin>.git
```

缓存路径位于超级项目的 Git 元数据内，因此 linked worktree 可以共享它。脚本为每个 pin 使用一把锁，在原子重命名之前创建并验证暂存仓库，并记录一个本地 ref，使正常的垃圾回收能够保留该 pin。抓取或验证失败时，不会发布不完整的缓存。

命令接口如下：

```sh
node scripts/sync-baseline.ts sync
node scripts/sync-baseline.ts check
node scripts/sync-baseline.ts checkout
```

`sync` 会获取并验证 pin，但不创建工作树。`check` 只读且离线。`checkout` 会从缓存创建或验证位于 `submodules/dsh` 的 linked worktree，供抽取、比较或直接读取上游使用。它会拒绝替换脏的、外来的或意外的 checkout。

### 测试消费方

仓库形态 provenance 检查会从缓存读取 Git 对象，而不再要求存在已检出的 submodule。它还会断言根 notice 的 tag 与 commit 指向与 gitlink 相同的 pin。功能测试套件仍保持离线；缓存缺失时，会给出运行显式 sync 命令的提示。

### 仓库与 CI 约定

`.gitmodules` 将 submodule 标记为 `shallow = true`，作为绕过缓存并直接运行标准 Git 命令的调用方的回退方案。检查工作流继续为 DCO 与 Agent Notes 抓取完整的超级项目历史，禁用递归 submodule checkout，并在功能测试套件之前运行基线同步。

仓库的常驻指令（standing instructions）与贡献者指南要求在 `pnpm test` 之前执行同步，只有需要上游树的任务才允许执行 checkout，并从常规工作流中移除递归更新。实现不会触碰现有的 worktree 本地 submodule 存储；回收这些存储是一项单独且经过评审的生命周期操作。

## 曾考虑的替代方案

**只设置 `shallow = true`。** 它把观察到的对象 pack 从 460.25 MiB 降至 53.34 MiB，并作为回退方案保留；但每个 worktree 仍会重复抓取，并重复完整检出 245 MiB 的文件。它不会共享对象，也不会让测试脱离工作树。

**保留标准的每个 worktree 各一份 submodule 克隆。** 它使用广为人知的 Git 接口，但实测到的重复产生了 6.2 GiB 的冗余存储和多分钟的网络路径。这种熟悉感并不能弥补在每个 worktree 中各存一份同一个不可变 pin 的代价。

**设置 `update = none`。** 它抑制意外 checkout，但静默缺失会破坏功能测试套件与抽取，而且没有有用的恢复路径。仓库需要的是已 pin 对象的明确来源，而不是被禁用的 submodule。

**使用 `submodule.alternateLocation = superproject`。** 一次 linked worktree 探测在超级项目本身没有 alternates 时，并未创建所需的 alternates。这一行为依赖超级项目的 alternate 链，而不是明确指定必须共享的仓库与 pin。

**把缓存放在用户的 XDG 缓存目录中。** 它不受仓库管理，并可能在无关克隆之间共享。位于公共 Git 目录下、按超级项目划分的缓存，会让身份与清理跟随该 checkout，而不是依赖机器的环境状态。

**使用 Actions 缓存或无 blob 的部分克隆。** 托管 CI 每次都会获得一台全新机器，因此 Actions 缓存会增加 restore-key 与锁状态，却不能取代获取 pin 实际内容的需要。无 blob 克隆会让离线测试与抽取依赖后续的网络抓取。前文提出的设计会抓取完整的、深度为 1 的树快照。

**通过 symlink 或 bind 把一份已检出的基线接入每个 worktree。** 这样虽能避免重复检出，却会把受跟踪的 gitlink 路径变成外部文件系统依赖，并让 `git status`、抽取与清理变得有歧义。共享对象能保留普通 Git 语义。

## 验收标准

- 提案 Agent Note 及其中文对侧文件在实现之前提交到工作分支。
- 全新的受管理 worktree 在显式运行 sync 命令之前，不会创建基线缓存，也不会执行任何 submodule 网络操作。
- `sync` 会把 gitlink 所指定的准确 pin 获取到深度为 1 的裸缓存中，验证 commit 与 tree，并在离线时保持幂等。
- 同一个超级项目和 pin 的两个 worktree 会解析到同一个缓存，并且不会创建新的 `worktrees/*/modules/submodules/dsh` 存储。
- 在 `sync` 之后，功能测试套件（包括仓库形态 provenance 检查）在 `submodules/dsh` 不存在时仍能运行。
- `checkout` 会在 gitlink 指定的 pin 上生成干净的 `submodules/dsh`，供抽取使用。
- 在 `.gitmodules` 回退方案下，标准 Git submodule 克隆仍保持为浅克隆。
- CI 会保留完整的超级项目历史，禁用递归 submodule checkout，并在功能测试套件之前运行相同的同步路径。
- 失败情形会保留现有文件：错误的 pin、格式错误的缓存、并发 sync、外来 checkout 与脏 checkout 都会按失败处理并停下。
- 实现不会删除当前位于各 worktree 本地的 submodule 存储，也不会删除无关的用户文件。
- 由此得到的分支上，Agent Note 配对、语料门禁、静态检查、功能测试套件与 CI 均通过。

## 风险

- 缓存位于 Git 元数据下，处于常规工作树可写根目录之外。受沙箱限制的 agent 同步该缓存时可能需要一次批准；持久缓存会让后续运行不再支付这项成本。
- 按 commit 直接抓取需要服务器支持。实现需要一套显式的 tag 回退方案，并且仍要验证 gitlink pin；它必须直接失败，而不是静默抓取完整历史。
- 共享缓存引入了并发与清理失败模式。按 pin 加锁、暂存目录、原子发布与只读检查会限制这些模式，但错误删除缓存仍会破坏每一个借用它的 worktree。
- 测试从缓存读取时，可能掩盖已检出的 submodule 有误这一事实。notice 与 gitlink 的相等性校验、缓存 pin 验证以及单独的 checkout 测试，会让 provenance 约定与抽取约定保持彼此独立。
- 浅缓存无法回答任意的历史查询。需要更早历史的任务必须显式抓取该 pin 或加深缓存；当前 pin 的树仍是必需的基线。
- 现有的完整历史存储不会被自动回收。当前这项变更会改善未来的 worktree，并把已测量的历史遗留占用留待单独评审。
