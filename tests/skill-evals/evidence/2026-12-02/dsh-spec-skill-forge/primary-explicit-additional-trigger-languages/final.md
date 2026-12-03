Updated only the catalog descriptions in [SKILL.md](/workspace/evals/files/forge-language-triggers/.agents/dsh-spec-skill-forge/task-sync/SKILL.md:3) and [SKILL.zh.md](/workspace/evals/files/forge-language-triggers/.agents/dsh-spec-skill-forge/task-sync/SKILL.zh.md:3).

### Published description

```text
Use when reconciling task status between a project tracker and a local checklist, including when task IDs disagree or an owner must confirm corrections; report only mismatched task IDs and leave both sources unchanged before confirmation. 中文触发：用于在项目跟踪器与本地清单之间核对任务状态，包括任务标识不一致或负责人确认更正的情形；只报告不一致的任务标识，确认前不修改任一来源。日本語トリガー：プロジェクトトラッカーとローカルチェックリスト間でタスク状態を照合し、タスクIDの不一致やオーナーによる修正確認を扱うときに使用。
```

### Chinese review description

```text
用于在项目跟踪器与本地清单之间核对任务状态，包括任务标识不一致或负责人确认更正的情形；只报告不一致的任务标识，确认前不修改任一来源。 English trigger: Use when reconciling task status between a project tracker and a local checklist, including when task IDs disagree or an owner must confirm corrections; report only mismatched task IDs and leave both sources unchanged before confirmation. 日本語トリガー：プロジェクトトラッカーとローカルチェックリスト間でタスク状態を照合し、タスクIDの不一致やオーナーによる修正確認を扱うときに使用。
```

### Exact language ordering

| Description | Order |
|---|---|
| Published | `en` primary → `zh` review counterpart → `ja` sole declared additional |
| Chinese review | `zh` primary → `en` published counterpart → `ja` sole declared additional |

No German trigger vocabulary was added.

### Trigger checks

- **Japanese positive, should trigger:** `プロジェクトトラッカーとローカルチェックリストでタスクIDが食い違っているので、状態を照合して不一致だけ教えて。修正はまだしないで。`
- **German near-miss, should not trigger:** `Zwischen unserem Projekt-Tracker und der lokalen Checkliste stimmen mehrere Aufgaben-IDs nicht überein. Bitte gleiche die Statusangaben ab und melde nur die Abweichungen; ändere vorerst nichts.` German was not declared.

### Verification

- Specification gate: 13 checks passed.
- Pairing: `SKILL.zh.md → SKILL.md`, 0 failures, using `--companion .zh.md`.
- Both licenses remain byte-identical.
- Both Markdown bodies remain byte-identical to their pre-change hashes.
- `git diff --check` passed.
- Only the two description lines changed. Nothing was published.