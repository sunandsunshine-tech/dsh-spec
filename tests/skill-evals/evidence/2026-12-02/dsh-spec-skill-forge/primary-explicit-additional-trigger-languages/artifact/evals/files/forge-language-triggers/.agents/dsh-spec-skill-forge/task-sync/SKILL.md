---
name: task-sync
description: "Use when reconciling task status between a project tracker and a local checklist, including when task IDs disagree or an owner must confirm corrections; report only mismatched task IDs and leave both sources unchanged before confirmation. 中文触发：用于在项目跟踪器与本地清单之间核对任务状态，包括任务标识不一致或负责人确认更正的情形；只报告不一致的任务标识，确认前不修改任一来源。日本語トリガー：プロジェクトトラッカーとローカルチェックリスト間でタスク状態を照合し、タスクIDの不一致やオーナーによる修正確認を扱うときに使用。"
license: "MIT"
---

# Task sync

Compare the tracker's current status with the local checklist. Report only the
task identifiers that disagree, and leave both sources unchanged until the
owner confirms the correction.
