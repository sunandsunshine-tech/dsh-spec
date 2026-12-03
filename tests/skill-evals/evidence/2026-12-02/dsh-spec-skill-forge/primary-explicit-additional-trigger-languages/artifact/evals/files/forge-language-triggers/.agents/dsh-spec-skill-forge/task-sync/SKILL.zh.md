---
name: task-sync
description: "用于在项目跟踪器与本地清单之间核对任务状态，包括任务标识不一致或负责人确认更正的情形；只报告不一致的任务标识，确认前不修改任一来源。 English trigger: Use when reconciling task status between a project tracker and a local checklist, including when task IDs disagree or an owner must confirm corrections; report only mismatched task IDs and leave both sources unchanged before confirmation. 日本語トリガー：プロジェクトトラッカーとローカルチェックリスト間でタスク状態を照合し、タスクIDの不一致やオーナーによる修正確認を扱うときに使用。"
license: "MIT"
---

# 任务同步

比较跟踪器的当前状态与本地清单。只报告状态不一致的任务标识；在负责人确认更正之前，不要修改任一来源。
