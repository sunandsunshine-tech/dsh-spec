# Agent Note: 抽取基线推进到 alpha.3

Status: implemented

[English](2026-11-30-extraction-baseline-advances-to-alpha-3.md) | 中文

## 问题

submodule 与仓库中的当前事实把 DeepSeek Harness 抽取基线 pin 到 `dsh-v0.2.3-alpha.2`（`4b399c39a6d1479cd84ca591b4d7c88e24d38a96`）；此时上游已经发布 `dsh-v0.2.3-alpha.3`（`841f76d3c51966375ebed9b25512ebce4ac02079`）。如果让这些事实滞后，provenance 检查、已安装的 notices 与当前源码文件头就会描述一个不再是抽取基线的修订版本。

新修订版本还需要作出一项有边界的抽取决策。对齐 pin 不能成为引入该技能集合并不发布的产品功能、内部路径或行为的理由。

## 决策

仓库把 `submodules/dsh` pin 到 `841f76d3c51966375ebed9b25512ebce4ac02079`，读取于 2026-11-30。根 notice、每个派生自 DeepSeek Harness 的技能 notice、当前 Agent Note 的 provenance 声明、package 源码文件头、生成的 bundles 与安装镜像，都标明这一基线。

历史性的源码读取修订仍属历史。记录文本在何处读取或改编的声明，不会仅仅因为仓库的 pin 变动就被改写。

### 抽取增量

| alpha.2 到 alpha.3 的上游变更 | 处置 |
|---|---|
| `.agents/skills/dsh-code-review/SKILL.md` 在 SDK profile 与 Desktop standard preset 上新增 model-context parity。 | issue #209 已以通用方式覆盖；不携带仓库特定的 profile 与 preset 路径。 |
| `.agents/skills/dsh-pre-push-checks/SKILL.md` 新增相应的 model-context parity 检查。 | issue #209 已以通用方式覆盖；不携带仓库特定的例外路径。 |
| `.agents/skills/dsh-official-plugin-artwork/SKILL.md` 修改了一项内部 artwork 路径。 | 未抽取，因为本仓库不发布该技能。 |
| preset 实践指南新增了长任务的进度反馈。 | 已由 issue #206 在浏览器 UI 技能中通用化。 |
| 核心提示词准则新增了一条工具描述规则。 | 由 issue #216 负责的提示词综合工作处理该通用要求，同时不引入上游仓库布局。 |
| package 目录、Office 与文档功能、Computer Use、IM、Desktop、SQLite 以及其他产品能力发生变化。 | 超出抽取范围；对齐 pin 不会带来新的技能、运行时要求或产品声明。 |

本次基线对齐不会改变任何已交付技能的行为。同一 release 周期中的语义变更分别由各自的 issue 与证据负责。

## 曾考虑的替代方案

**继续留在 alpha.2。** 它保持本地现状，但 submodule、notices 与当前 provenance 将明知与已声明的抽取基线不一致。

**把 alpha.3 的每项变更都复制进技能集合。** 它把来源 tag 当成强制交付要求，即使变更对象是上游产品能力或内部路径。目标包发布的是技能，而非 DeepSeek Harness 产品。

**把每一处 alpha.2 提及都改写成 alpha.3。** 它会使修订历史失真：有多份记录标明了为改编或更早增量而读取的确切修订版本。那些事实仍然有效，并与当前 pin 不同。

**在移动 pin 的同时改变技能行为。** 它会把 provenance 维护与语义工作混在一起，还会让基线 commit 成为行为专属证据的薄弱替代；每个语义 issue 本应提供这样的证据。

## 后果

仓库的 submodule、notices、源码文件头与生成镜像现在统一到同一个当前抽取修订版本。评审人无需反推哪些 alpha.2 提及曾经是当前值，就能把当前 pin 与历史源码读取区分开。

alpha.3 在技能层面的增量仅限于已经通用化的 model-context parity，无关的产品表面仍留在技能包外。生成的 bundle 变更仅涉及 provenance；源码行为与 bundle 入口约定保持不变。

## 验证

`git submodule status submodules/dsh` 记录 `841f76d3c51966375ebed9b25512ebce4ac02079`。notices 与 package 源码文件头均不包含“alpha.2 是当前 pin”的声明。生成的 bundles 从更新后的源码文件头重新构建，而不是手工编辑；`pnpm run skill:refresh` 把已落地的技能镜像到 `.agents/skills/`。

语料、notice、bundle、静态与功能检查会验证仓库当前维护的事实。历史修订断言保持不变，并由现有的 provenance 测试检查。
