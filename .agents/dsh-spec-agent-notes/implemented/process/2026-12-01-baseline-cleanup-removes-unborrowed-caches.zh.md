# Agent Note: 基线清理仅移除未被借用的 pin 缓存

Status: implemented

[English](2026-12-01-baseline-cleanup-removes-unborrowed-caches.md) | 中文

## 问题

[按 pin 索引的基线缓存](../../implemented/process/2026-12-01-extraction-baseline-is-cached-by-pin.zh.md)保护当前 `submodules/dsh` pin，但后续 pin 会在 `<git-common-dir>/dsh-spec-baselines` 下留下更早的裸缓存、中断的暂存目录、已回收锁的隔离项和清理失败隔离项。该缓存没有显式的生命周期操作来回收未被任何 linked checkout 借用的条目。

`.git/worktrees/<id>/modules` 下的 worktree 本地 Git 存储不属于该缓存。它们属于 Git 的 submodule checkout 机制，可能包含在其他位置没有副本的对象或本地状态，并且被有意置于缓存所有者的生命周期之外。扫描或重写这些存储的清理操作针对的是另一个问题，还会把破坏性边界扩展到它本应维护的设计之外。

旧 pin 不能按存在时长判定过期：linked checkout 仍可能借用它。安全删除条件是缓存有效、pin 不是当前 pin、没有活动的 pin 锁，并且 Git 未报告任何已注册 checkout。该条件只覆盖仓库支持的缓存修改方。Git 自身在执行直接 `git worktree add` 时不会查询 pin 锁，因此未经协调的原始 Git 命令仍可能与清理发生竞态。递归删除也不是崩溃原子的。

## 决策

仓库提供 `pnpm run baseline:clean`，作为共享 `dsh-spec-baselines` 缓存根目录的显式生命周期操作。

### 仅限缓存的边界

该命令通过 `readBaseline` 读取当前 gitlink 和共享路径，然后只扫描所得缓存根目录下的直接条目。它不会检查或修改 `.git/worktrees`、父级 worktree、`submodules/dsh`，也不会检查或修改旧版的 `modules/submodules/dsh` Git 存储。

缓存根目录下的未知条目仍保持不变。该命令不会删除缓存根目录本身。

### 缓存清理条件

`baseline:clean` 默认打印计划；更改文件必须使用 `--apply`。两种模式都支持人类可读输出和 JSON 输出。

当前 pin 缓存受到保护。旧缓存在以下情况下受到保护：存在 pin 锁，验证失败，或 `git worktree list` 报告了任何已注册 checkout。没有借用者的有效旧缓存会通过精确路径重命名被隔离，然后在持有该 pin 锁时被删除。

`sync`、`checkout` 和 `clean --apply` 是受支持的缓存修改方。它们通过 `<pin>.lock` 将每个 pin 的修改串行化。清理的最终 checkout 观察和递归删除会持有该锁，因此，同一 pin 的受支持 checkout 无法在清理决定是否移除缓存期间完成注册。直接的 Git 命令和文件系统编辑会绕过这项协作式锁，不在安全保证范围内。

### 中断状态

清理只识别 sync 暂存、已回收锁，以及自身缓存或状态隔离项所对应的确切生成名称。清理隔离项的名称会编码其创建时间，因此把旧缓存重命名后，新隔离项不会因此显得陈旧。已识别条目必须至少已存在一小时，并且其名称中嵌入的进程 ID 必须已不存在。新建、仍活跃、符号链接、格式错误或未知条目会作为受保护候选保持可见，或者被忽略。

在对缓存隔离项执行基于存在时长或进程 ID 的过期处理之前，如果精确的 `<pin>.git` 路径不存在，并且满足以下任一条件——没有已注册 checkout 且该 pin 是当前 pin，或者每个已注册 checkout 记录的 Git 目录都位于该精确路径下——清理就会将一个已识别的中断隔离项恢复到该路径。恢复在 pin 锁下进行。如果精确路径重新出现，则两条路径都保留在原处，结果会报告冲突，而不会覆盖缓存。如果某个已注册 checkout 记录的 Git 目录位于某个隔离项内部，那么该隔离项会作为受保护对象保留在原处，因为重命名它会破坏该 checkout。无效或部分删除的隔离项仍会受保护并保留以供检查。因此，递归删除期间发生进程死亡可能留下不完整隔离项，但下一次 `--apply` 仍可恢复有效隔离项，前提是其所有借用者记录的 Git 目录仍指向该精确缓存路径。

活动的 `<pin>.lock` 目录会被报告，但清理绝不会将其移除。移除仍在使用的锁属于锁协议，而不属于缓存过期处理。

### submodule 范围

已交付缓存仍专用于位于 `submodules/dsh` 的抽取基线。其路径、notice-tag 验证、checkout 路径和命令默认值都体现了这个唯一所有者。

通用的多 submodule 缓存需要另作决定，并需要由规范化后的非机密仓库身份、对象格式和 pin 派生出的缓存键。规范化后的 submodule 路径可解析出逻辑 checkout 槽位，但它并不代表仓库 provenance：同一路径可以更换 remote，而同一个仓库也可以出现在多个路径下。该仓库只有一个缓存消费方，因此缓存本身和 `baseline:clean` 都不声称会缓存任意 submodule。

## 曾考虑的替代方案

**同时迁移或删除 worktree 本地的 submodule 存储。** 它们目前占用更多磁盘空间，但属于 `.git/worktrees/<id>/modules`，而不是共享缓存根目录。迁移需要独立的所有权、干净 checkout 和 checkout 替换语义；将其纳入这里会让缓存生命周期命令改动仍在使用的 submodule checkout。

**按存在时长移除所有旧 pin。** 存在时长不能证明 linked checkout 不再借用缓存。被借用的缓存可能包含该 checkout 在本地唯一可用的对象。

**要求原始 Git worktree 命令遵守 pin 锁。** Git 不会查询此仓库的协作式锁。清理可以保护受支持的写入方，但无法如实保证任意直接的 `git worktree add` 会与清理的最终观察串行执行。

**删除整个 `dsh-spec-baselines` 根目录。** 它可能包含当前 pin、已锁定的缓存、被借用的缓存或未知状态。删除该根目录还会丢弃未来缓存维护必须验证的共享命名空间。

**现在就将缓存及其 CLI（命令行界面）泛化到所有 submodule。** 当前仓库只有一个缓存消费方，现有 notice-tag 和 checkout 默认值都特定于抽取流程。通用缓存必须决定内容究竟以仓库身份、路径所有权还是二者为依据；这属于单独的 provenance 设计，而不是清理细节。

## 验证

基线缓存测试套件覆盖清理规划、带保护条件的实际执行、锁身份和同步回调限制。其清理用例验证以下事项：

- `baseline:clean` 默认给出 dry run 计划，并且在未使用 `--apply` 时不会更改任何内容；
- 候选项仅来自共享的 `dsh-spec-baselines` 缓存根目录；
- 当前 pin、活动锁、被借用的缓存、无效缓存和未知路径会受到保护或被忽略；
- 只有在持有其 pin 锁时重新验证后，有效的旧缓存才会被移除；
- 同一 pin 的受支持 checkout 无法在最终 checkout 观察和递归删除期间获取其锁；
- 已识别的当前 pin 隔离项，或者其 checkout 记录了该精确缓存路径的被借用隔离项，会在 pin 锁下恢复到那个原本不存在的路径，同时不会覆盖重新出现的路径；
- 若某个已注册 checkout 记录了一个位于隔离项内部的 Git 目录，则该隔离项会保留在原处，并被报告为受保护；
- 已识别的同步暂存隔离项、已回收锁隔离项和清理隔离项，只有在足够陈旧且创建它们的进程已不存在时才会被移除；
- `.git/worktrees`、旧版 submodule 存储和 `submodules/dsh` 经计划和实际执行后仍逐字节不变。

针对基线命令的专项运行通过了全部 50 项测试：36 项基线缓存用例和 14 项清理用例。`pnpm test` 通过全部 734 项测试。`pnpm run check:static` 报告 207 个文件格式正确，并在 196 个受检文件中没有 lint、警告或类型错误。`pnpm run check:corpus` 通过 16 个技能入口、68 条活动 Note、冻结归档、70 个翻译配对和 vendored notices。`pnpm run skill:verify-bundles` 报告六个一致的 bundle。

## 后果

- `--apply` 具有破坏性。精确路径验证、锁所有权、隔离项名称和对未知条目的保留都必须保持可见。
- 该锁是受支持写入方之间的约定。原始 `git worktree add` 或直接的文件系统变更可能与清理的最终观察发生竞态，而且递归删除不是崩溃原子的。
- 当被借用隔离项的精确缓存路径重新出现时，该隔离项会保留两条路径。若某个隔离项的 checkout 记录了隔离项内部的 Git 目录，该隔离项会作为唯一的受保护路径保留在原处。处理其中任一状态都可能需要人工检查。
- 缓存可以根据其上游 URL 和 pin 重建，因此删除可恢复，但可能需要网络访问。
- 该命令有意将规模大得多的旧版 worktree 本地存储留给 Git 管理。这些存储仍会继续占用磁盘；若要更改它们，则需另作决定。

## 相关

- [抽取基线按 pin 缓存](2026-12-01-extraction-baseline-is-cached-by-pin.zh.md)
