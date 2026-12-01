#!/usr/bin/env node
// Check the repository's own corpus: every skill entry, sibling-skill references, the notes tree
// and its archive, the maintained translation pairs, and the vendored-notices submission.
//
// dependencies   none directly; node: builtins only. The spawned sibling-reference gate imports
//                the root markdown-it, parse5 and yaml packages installed by pnpm.
// runtime        Node.js ^24.11.0 || >=26.0.0 with pnpm-installed development dependencies;
//                Git for the notes archive baseline
// input          the working directory as the repository root; NOTES_BASE_REF or --base-ref names
//                the archive baseline (default: HEAD)
// output         one line per gate on stdout; failures print the failing output
// exit           0 every gate passed · 1 a gate failed · 2 usage error

import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { CommandTimeoutError, runCommandSync } from './command.ts'

const CORPUS_GATE_TIMEOUT_MS = 5_000

const USAGE = `usage: verify-corpus.ts [--base-ref=<ref>] [--help]

Check the repository's own corpus: every skill entry, sibling-skill references, the notes tree and
its archive, the maintained translation pairs and the vendored-notices submission. Run from the
repository root. Development eval inputs under tests/skill-evals are excluded from translation
discovery.

  --base-ref=<ref>  trusted pre-change commit for the notes archive baseline
                    (default: HEAD; CI passes the base commit)
  --help, -h        print this and exit 0

exit: 0 every gate passed · 1 a gate failed · 2 usage error`

function main(): void {
  const args = process.argv.slice(2)
  if (args.includes('--help') || args.includes('-h')) {
    console.log(USAGE)
    return
  }
  let baseRef = process.env.NOTES_BASE_REF ?? ''
  // A first push has no before-commit; GitHub reports zeros. There is no prior baseline to trust yet.
  if (/^0+$/.test(baseRef)) baseRef = ''
  const unknown: string[] = []
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]
    if (arg === '--base-ref') {
      const value = args[index + 1]
      if (value === undefined || value.startsWith('-')) {
        console.error('verify-corpus.ts: --base-ref needs a value')
        console.error('run "verify-corpus.ts --help" for usage')
        process.exitCode = 2
        return
      }
      baseRef = value
      index += 1
    } else if (arg.startsWith('--base-ref=')) {
      baseRef = arg.slice('--base-ref='.length)
      if (baseRef === '' || baseRef.startsWith('-')) {
        console.error('verify-corpus.ts: --base-ref needs a non-empty value')
        console.error('run "verify-corpus.ts --help" for usage')
        process.exitCode = 2
        return
      }
    } else {
      unknown.push(arg)
    }
  }
  if (unknown.length > 0) {
    console.error('verify-corpus.ts: unknown option: ' + unknown.join(' '))
    console.error('run "verify-corpus.ts --help" for usage')
    process.exitCode = 2
    return
  }

  const repoRoot = process.cwd()
  const node = process.execPath
  const skipped = [
    '--skip',
    'tests/skill-evals/**',
    // Node's glob does not descend into hidden segments for the broad eval pattern; exclude the
    // nested fixture trees explicitly so their .agents documents cannot reach the pair gate.
    '--skip',
    'tests/skill-evals/**/.*/**',
    '--skip',
    '.agents/dsh-spec-agent-notes/archived/**',
    '--skip',
    'submodules/**',
    '--skip',
    'submodules/**/.*/**',
  ]
  let failed = false

  function runGate(label: string, args: string[]): { status: number | null; stdout: string; stderr: string } {
    try {
      const result = runCommandSync({
        boundary: `corpus-${label}`,
        command: node,
        args,
        cwd: repoRoot,
        timeoutMs: CORPUS_GATE_TIMEOUT_MS,
        displayCommand: ['node', ...args].join(' '),
      })
      return { status: result.status, stdout: result.stdout.toString('utf8'), stderr: result.stderr.toString('utf8') }
    } catch (error) {
      if (error instanceof CommandTimeoutError) {
        const causeCode =
          error.cause instanceof Error && typeof (error.cause as Error & { code?: unknown }).code === 'string'
            ? `${(error.cause as Error & { code: string }).code}: ${error.cause.message}\n`
            : ''
        return {
          status: null,
          stdout: error.stdout,
          stderr: `${error.code}: ${error.message}\n${causeCode}${error.stderr}`,
        }
      }
      const code =
        error !== null && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
          ? `${error.code}: `
          : ''
      return { status: null, stdout: '', stderr: `${code}${error instanceof Error ? error.message : String(error)}\n` }
    }
  }

  /** Run one gate and record its outcome; its output is printed only when it fails. */
  function gate(label: string, args: string[]): void {
    const result = runGate(label, args)
    if (result.status === 0) {
      process.stdout.write('ok   ' + label + '\n')
      return
    }
    failed = true
    process.stdout.write('FAIL ' + label + '\n')
    for (const stream of [result.stdout, result.stderr]) {
      if (stream) process.stdout.write(stream)
    }
  }

  const skills = readdirSync(join(repoRoot, 'skills'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
  if (skills.length === 0) {
    console.error('verify-corpus.ts: no skills under skills/; nothing to check')
    process.exitCode = 1
    return
  }
  for (const skill of skills) {
    gate('skill ' + skill, [
      'skills/dsh-spec-skill-forge/scripts/verify-skill-spec.mjs',
      'skills/' + skill,
      '--description-max',
      '500',
    ])
  }
  gate('sibling skill references', ['scripts/verify-sibling-references.ts'])

  const notesCheck = runGate('notes tree', [
    'skills/dsh-spec-agent-notes/scripts/notes.mjs',
    'check',
    '--companion',
    '.zh.md',
    '--companion',
    '.i18n.yaml',
    '--json',
  ])
  let notesSummary: { notes?: number } | undefined
  try {
    notesSummary = JSON.parse(notesCheck.stdout) as { notes?: number }
  } catch {
    notesSummary = undefined
  }
  if (notesCheck.status !== 0 || notesSummary === undefined || (notesSummary.notes ?? 0) === 0) {
    failed = true
    process.stdout.write('FAIL notes tree\n' + notesCheck.stdout + notesCheck.stderr)
  } else {
    process.stdout.write('ok   notes tree (' + notesSummary.notes + ' note(s))\n')
  }
  // Archive verification does not consult companions; sealing (--write) still declares them.
  gate('notes archive', [
    'skills/dsh-spec-agent-notes/scripts/notes.mjs',
    'archive',
    ...(baseRef === '' ? [] : ['--base-ref', baseRef]),
  ])

  const listed = runGate('translation list', [
    'skills/dsh-spec-translate-docs/scripts/translate-pair.mjs',
    'list',
    ...skipped,
  ])
  const pairs = listed.stdout
    .trim()
    .split('\n')
    .filter((line) => /^(ok|out-of-sync|missing)\s/.test(line))
  if (listed.status !== 0 || pairs.length === 0) {
    failed = true
    process.stdout.write('FAIL translation pairs\n' + listed.stdout + listed.stderr)
  } else {
    gate('translation pairs (' + pairs.length + ')', [
      'skills/dsh-spec-translate-docs/scripts/translate-pair.mjs',
      'check',
      ...skipped,
    ])
  }

  gate('vendored notices', ['scripts/submit-vendored.ts', '--dry-run'])

  if (failed) {
    process.exitCode = 1
    return
  }
  process.stdout.write('verify-corpus: ' + skills.length + ' skill entry points and the maintained corpus passed\n')
  process.exitCode = 0
}

main()
