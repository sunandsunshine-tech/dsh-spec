#!/usr/bin/env node
/**
 * SPDX-License-Identifier: MIT
 *
 * Adapted from the DeepSeek Harness note-gate scripts at the pinned
 * `dsh-v0.2.3-alpha.3` (`841f76d3c51966375ebed9b25512ebce4ac02079`); the skill-root
 * THIRD_PARTY_NOTICES names the upstream paths and the relation.
 */
// Bundled checks for the dsh-spec-agent-notes skill: init, the active Agent Note tree, read-only listing and the frozen archive.
//
// dependencies   none; node: builtins only
// runtime        Node.js 24.11+ on the 24 line or 26+; the project must be a Git checkout
// input          a command, the notes root, declared companion suffixes and, for the archive, a Git baseline
// output         one line per violation and a summary, or a JSON summary with --json
// exit           0 every check passed · 1 rule violations · 2 usage error

import { archiveCommand, type ArchiveResult, type ArchiveSealPlan } from './archive.ts'
import { parseArgs, UsageError, USAGE, type Options } from './cli/args.ts'
import {
  detectProjectRoot,
  display,
  isBareRepository,
  resolveNotesPaths,
  resolveProjectLayout,
  type NotesPaths,
  type ProjectLayout,
  type Violation,
} from './guards.ts'
import { initCommand, type InitResult } from './init.ts'
import { listActiveTree, type ListResult } from './list.ts'
import { walkActiveTree, type CheckResult } from './structure.ts'

type CommandResult = InitResult | CheckResult | ListResult | ArchiveResult

interface Summary {
  command: string | undefined
  root: string | null
  ok: boolean
  violations?: Violation[]
  created?: number
  notes?: number
  companions?: number
  artifacts?: number
  sealed?: number
  plan?: ArchiveSealPlan
  total?: number
  paths?: string[]
  hint?: string
}

async function runCommand(options: Options, layout: ProjectLayout, paths: NotesPaths): Promise<CommandResult> {
  if (options.command === 'init') return initCommand(layout, paths.root)
  if (options.command === 'check')
    return walkActiveTree(layout, paths.root, options.companions, options.members, options.formatAdopted)
  if (options.command === 'list')
    return listActiveTree(layout, paths.root, options.companions, options.lifecycles, options.classes)
  return await archiveCommand(layout, paths, options)
}

async function main(): Promise<void> {
  let options: Options
  try {
    options = parseArgs(process.argv)
  } catch (error) {
    if (error instanceof UsageError) {
      console.error(`notes.mjs: ${error.message}`)
      console.error('run "notes.mjs --help" for usage')
      process.exitCode = 2
      return
    }
    throw error
  }
  if (options.help) {
    console.log(USAGE)
    return
  }
  const label =
    options.command === 'archive' && options.write
      ? 'archive --write'
      : options.command === 'archive' && options.prepare
        ? 'archive --prepare'
        : options.command
  const projectRoot = detectProjectRoot()
  if (projectRoot === undefined) {
    const bare = isBareRepository()
    const violations: Violation[] = [
      bare
        ? 'project: this is a bare Git repository with no worktree; run from a checkout and commit before using this skill'
        : 'project: not a Git repository; install Git and initialize/commit the project before using this skill',
    ]
    if (options.json) console.log(JSON.stringify({ command: label, root: null, ok: false, violations }, null, 2))
    else {
      console.log('FAIL ' + label + ' — 1 violation(s)')
      for (const violation of violations) console.log('  - ' + violation)
    }
    process.exitCode = 1
    return
  }
  const layout = resolveProjectLayout(projectRoot)
  const paths = resolveNotesPaths(projectRoot, options.root)
  const result = await runCommand(options, layout, paths)
  const ok = result.errors.length === 0
  const effectiveRoot = result.command === 'init' ? result.root : paths.root
  const details =
    result.command === 'init'
      ? { created: result.actions.length }
      : result.command === 'check'
        ? { notes: result.notes, companions: result.companionFiles }
        : result.command === 'list'
          ? { total: result.paths.length, paths: result.paths }
          : {
              artifacts: result.summary.artifacts,
              sealed: result.summary.sealed,
              ...(result.summary.plan === undefined ? {} : { plan: result.summary.plan }),
            }
  const summary: Summary = {
    command: label,
    root: display(projectRoot, effectiveRoot),
    ok,
    ...(result.command === 'list' && ok ? {} : { violations: result.errors }),
    ...details,
    ...(result.command === 'archive' && result.hint !== undefined ? { hint: result.hint } : {}),
  }
  if (options.json) {
    console.log(JSON.stringify(summary, null, 2))
  } else if (ok) {
    if (result.command === 'list') {
      for (const path of result.paths) console.log(path)
    } else if (result.command === 'init') {
      console.log(
        result.actions.length === 0
          ? 'ok   init — already initialized at ' + summary.root
          : 'ok   init — ' + result.actions.length + ' item(s) created at ' + summary.root,
      )
    } else if (result.command === 'check') {
      console.log('ok   check — ' + result.notes + ' note(s) and ' + result.companionFiles + ' companion(s) checked')
    } else if (options.prepare && result.summary.plan !== undefined) {
      const plan = result.summary.plan
      console.log(
        'ok   archive --prepare — plan ' +
          plan.id +
          '; ' +
          plan.artifacts.length +
          ' new artifact(s); preflight: ' +
          (plan.preflight.length === 0 ? 'none' : plan.preflight.join(' ')),
      )
      for (const artifact of plan.artifacts) {
        console.log('     ' + artifact.path + ' ' + artifact.hash)
      }
      for (const member of plan.members) {
        console.log('     member ' + member.source + ' -> ' + member.companion)
      }
    } else if (options.write) {
      console.log(
        'ok   archive --write — sealed ' +
          result.summary.sealed +
          ' new artifact(s); ' +
          result.summary.artifacts +
          ' frozen artifact(s) checked',
      )
    } else {
      console.log('ok   archive — ' + result.summary.artifacts + ' frozen artifact(s) checked')
    }
  } else {
    console.log('FAIL ' + label + ' — ' + result.errors.length + ' violation(s)')
    for (const error of result.errors) console.log('  - ' + error)
    if (result.command === 'archive' && result.hint !== undefined) console.log('hint: ' + result.hint)
  }
  process.exitCode = ok ? 0 : 1
}

main().catch((error: unknown) => {
  console.error('notes.mjs: ' + (error instanceof Error ? error.message : String(error)))
  process.exitCode = 1
})
