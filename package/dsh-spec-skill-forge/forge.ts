#!/usr/bin/env node
// Source for scripts/forge.mjs — the work-directory, review-draft and transactional publish lifecycle.
//
// dependencies   none; node: builtins only
// runtime        Node.js 24.11+ on the 24 line or 26+
// input          a command, a skill name, the forge directory and, for publishing or recovery, a landing directory
// output         one line per action on stdout, or a JSON summary with --json
// exit           0 the requested action or recovery completed · 1 an action or precondition failed · 2 usage error

import { createHash } from 'node:crypto'
import {
  cpSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readlinkSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
} from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { parseDocument } from 'yaml'

const DEFAULT_FORGE = '.agents/dsh-spec-skill-forge'
const RESERVED = new Set(['record'])
const STAGE = 'stage'
const BACKUP = 'backup'
const RECOVERY_TRANSITION_LIMIT = 64

const USAGE = `usage: forge.mjs <command> [options]

Forge a skill in one work directory, keep its declared review drafts, publish through a bounded
transaction, and recover interrupted publication without touching the work directory.

commands:
  draft   <name> [--from <skill-dir>]  create the work directory, optionally seeded from a skill
  pair    <name> [--companion <suffix>]...
                                      report the declared review drafts (read-only)
  publish <name> --into <landing-dir> [--companion <suffix>]...
                                      stage the complete work directory, install it, then remove the work directory
  recover <name> --into <landing-dir>
                                      resolve the landing transaction; never inspect or change the work directory

options:
  --forge <dir>   forge directory (default: ${DEFAULT_FORGE})
  --from <dir>    skill directory copied into a new work directory (draft only)
  --into <dir>    landing directory (publish and recover)
  --companion <suffix>
                  a declared review-draft suffix (repeatable; pair and publish)
  --dry-run       print the actions and change nothing
  --json          print a JSON summary instead of lines
  --help, -h      print this and exit 0

The work directory is ${DEFAULT_FORGE}/<name>; it is the authority. A review draft is a regular file beside its .md source whose name ends with a declared suffix. A suffix follows the notes companion shape and cannot be .md. The adopter declares suffixes with repeated --companion; with none there are no review drafts. A source may carry no draft, one draft or several, and overlapping declarations resolve to the longest suffix. With no declaration, pair lists possible review drafts: a regular file whose shortest dotted suffix resolves to an existing .md source. A file is a review draft only when its suffix is declared; undeclared candidates are reported and publish copies them as ordinary content.

pair reports each draft/source pair and fails on a draft without a source. It writes nothing and does not decide whether a pair is current; the project's pairing gate owns companion consistency.

publish leaves the work directory complete until a staged candidate has replaced the landing directory and verified there. It creates .dsh-spec-forge-<name>.txn beside the landing directory as its atomic lock, keeps only stage/ and backup/ inside, and leaves the transaction for recover after a failure. Declared drafts are excluded from the staged copy. Remove review-draft-only content from work-draft sources before publishing. A residual transaction makes a new publish fail closed; use the printed recover command. The gate is a separate read-only check; publish does not run it.

recover accepts no --companion. It resolves only the transaction state beside --into and never stats, reads, writes, renames or removes the work directory. --forge is display context only. A recovery result reports completion: "unconfirmed" because recovery cannot prove that publication is complete.

Before running recover, confirm that the publisher process which created the transaction has exited. recover has no PID lease and does not take over a transaction from a live publisher.

exit: 0 the requested recovery completed · 1 an action or precondition failed · 2 usage error

With --json, the summary is printed after the run; usage and precondition failures print an error to stderr.`

const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const COMPANION = /^\.[A-Za-z0-9._-]*[A-Za-z0-9]$/

class ForgeError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options)
  }
}
class UsageError extends Error {}

type Command = 'draft' | 'pair' | 'publish' | 'recover'

interface Options {
  command: Command
  name: string
  forge: string
  from?: string
  into?: string
  companions: string[]
  dryRun: boolean
  json: boolean
}

interface Action {
  readonly label: string
  readonly detail: string
  readonly run: () => void
}

type RecoveryStage = 'aborted' | 'rolled-back' | 'committed-work-retained' | 'publish-outcome-unconfirmed'

interface Result {
  readonly action: string
  readonly ok: boolean
  readonly detail: string
  readonly would?: boolean
  readonly stage?: RecoveryStage
  readonly workUntouched?: true
  readonly completion?: 'unconfirmed'
}

interface DeclaredCompanion {
  readonly draft: string
  readonly source: string
  readonly suffix: string
}

interface PublishPaths {
  readonly work: string
  readonly landingParent: string
  readonly landing: string
  readonly transaction: string
}

interface PublishPlan {
  readonly options: Options
  readonly paths: PublishPaths
  readonly initialLanding: 'missing' | 'directory'
}

interface RecoveryPaths {
  readonly landingParent: string
  readonly landing: string
  readonly transaction: string
}

interface RecoveryPlan {
  readonly options: Options
  readonly paths: RecoveryPaths
  readonly initialState: RecoveryState
  readonly stage: RecoveryStage
  readonly detail: string
  readonly budget: RecoveryBudget
}

interface RecoveryBudget {
  remaining: number
}

interface TransactionLayout {
  readonly stage: boolean
  readonly backup: boolean
}

interface RecoveryState {
  readonly layout: TransactionLayout
  readonly landing: 'directory' | 'missing' | 'other'
}

interface TreeEntry {
  readonly path: string
  readonly kind: 'directory' | 'file' | 'symlink' | 'other'
  readonly content: string
}

type EntryKind = 'missing' | 'file' | 'directory' | 'symlink' | 'other'

/** Longest suffix first, so overlapping declarations never depend on argument order. */
function orderedCompanions(companions: readonly string[]): string[] {
  return [...companions].sort((left, right) => right.length - left.length || left.localeCompare(right))
}

function companionSuffixOf(name: string, companions: readonly string[]): string | undefined {
  return orderedCompanions(companions).find((suffix) => name.endsWith(suffix))
}

/** Every regular file under the work directory whose name the predicate accepts. */
function walkFiles(root: string, accept: (name: string) => boolean): string[] {
  const files: string[] = []
  const walk = (dir: string, prefix: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const name = prefix ? `${prefix}/${entry.name}` : entry.name
      if (entry.isDirectory()) walk(join(dir, entry.name), name)
      else if (entry.isFile() && accept(entry.name)) files.push(name)
    }
  }
  if (entryKind(root) === 'directory') walk(root, '')
  return files.sort()
}

/** Every declared review draft, with the source its name points at. */
function declaredCompanions(root: string, companions: readonly string[]): DeclaredCompanion[] {
  const drafts: DeclaredCompanion[] = []
  for (const draft of walkFiles(root, (name) => companionSuffixOf(name, companions) !== undefined)) {
    const suffix = companionSuffixOf(basename(draft), companions)
    if (suffix === undefined) continue
    drafts.push({ draft, source: `${draft.slice(0, -suffix.length)}.md`, suffix })
  }
  return drafts.sort((left, right) => left.draft.localeCompare(right.draft))
}

/** Declared drafts whose source is not a regular file. */
function orphanCompanions(root: string, companions: readonly string[]): string[] {
  return declaredCompanions(root, companions)
    .filter((pair) => entryKind(join(root, pair.source)) !== 'file')
    .map((pair) => pair.draft)
}

interface CandidateCompanion {
  readonly draft: string
  readonly source: string
}

/**
 * Possible review drafts discovered without declarations: a regular file whose
 * shortest dotted suffix resolves to an existing .md source beside it.
 */
function candidateCompanions(root: string): CandidateCompanion[] {
  const files = walkFiles(root, () => true)
  const fileSet = new Set(files)
  const candidates: CandidateCompanion[] = []
  for (const draft of files) {
    const name = basename(draft)
    const firstDot = name.indexOf('.')
    if (firstDot <= 0) continue
    for (let index = name.length - 1; index >= firstDot; index -= 1) {
      if (name[index] !== '.') continue
      if (name.slice(index) === '.md') continue
      const source = `${draft.slice(0, draft.length - name.length)}${name.slice(0, index)}.md`
      if (source === draft || !fileSet.has(source)) continue
      candidates.push({ draft, source })
      break
    }
  }
  return candidates.sort((left, right) => left.draft.localeCompare(right.draft))
}

const usageError = (message: string): never => {
  throw new UsageError(message)
}

const relativeToCwd = (path: string): string => relative(process.cwd(), path) || '.'

function fileSystemError(error: unknown, operation: string, path: string): ForgeError {
  const detail = error instanceof Error ? error.message : String(error)
  return new ForgeError(`${operation} ${relativeToCwd(path)}: ${detail}`, { cause: error })
}

function isMissing(error: unknown): boolean {
  return hasErrorCode(error, 'ENOENT')
}

function hasErrorCode(error: unknown, code: string): boolean {
  const seen = new Set<object>()
  let current: unknown = error
  while (typeof current === 'object' && current !== null) {
    if (seen.has(current)) return false
    seen.add(current)
    if ('code' in current && current.code === code) return true
    current = 'cause' in current ? current.cause : undefined
  }
  return false
}

/** The kind of the path itself: a symlink is a symlink, not its target. Only ENOENT is absence. */
function entryKind(path: string): EntryKind {
  try {
    const stats = lstatSync(path)
    if (stats.isSymbolicLink()) return 'symlink'
    if (stats.isDirectory()) return 'directory'
    if (stats.isFile()) return 'file'
    return 'other'
  } catch (error) {
    if (isMissing(error)) return 'missing'
    throw fileSystemError(error, 'cannot inspect', path)
  }
}

/**
 * Resolve one absolute path whose final entries may not exist yet. Existing ancestors are resolved
 * through realpath, so symlinked ancestors are aliases of the same canonical future path.
 */
function canonicalFuturePath(input: string, label: string, rejectFinalSymlink: boolean): string {
  const absolute = resolve(input)
  let existing = absolute
  const missing: string[] = []
  while (true) {
    const kind = entryKind(existing)
    if (kind !== 'missing') break
    const parent = dirname(existing)
    if (parent === existing) throw new ForgeError(`cannot resolve ${label}: no existing ancestor`)
    missing.unshift(basename(existing))
    existing = parent
  }
  if (missing.length === 0 && entryKind(existing) === 'symlink' && rejectFinalSymlink)
    throw new ForgeError(`${label} must not be a symbolic link: ${relativeToCwd(absolute)}`)
  let realExisting: string
  try {
    realExisting = realpathSync(existing)
  } catch (error) {
    throw fileSystemError(error, `cannot resolve ${label}`, existing)
  }
  if (missing.length > 0 && entryKind(realExisting) !== 'directory')
    throw new ForgeError(`${label} has a non-directory ancestor: ${relativeToCwd(existing)}`)
  return missing.length === 0 ? realExisting : join(realExisting, ...missing)
}

function isInside(parent: string, child: string): boolean {
  const path = relative(parent, child)
  return path === '' || (path !== '..' && !path.startsWith(`..${sep}`) && !isAbsolute(path))
}

function pathsOverlap(left: string, right: string): boolean {
  return isInside(left, right) || isInside(right, left)
}

function transactionName(name: string): string {
  return `.dsh-spec-forge-${name}.txn`
}

function resolvePublishPaths(options: Options): PublishPaths {
  if (options.into === undefined) throw new ForgeError('publish needs --into <skill-dir>')
  const workInput = join(options.forge, options.name)
  const landingInput = resolve(options.into)
  const transactionInput = join(dirname(landingInput), transactionName(options.name))
  return {
    work: canonicalFuturePath(workInput, 'work directory', true),
    landingParent: canonicalFuturePath(dirname(landingInput), 'landing parent', false),
    landing: canonicalFuturePath(landingInput, 'landing directory', true),
    transaction: canonicalFuturePath(transactionInput, 'transaction directory', true),
  }
}

function assertPublishTopology(options: Options, paths: PublishPaths): void {
  const expectedTransaction = transactionName(options.name)
  if (basename(paths.landing) !== options.name)
    throw new ForgeError(`the landing directory is not ${options.name}: its name is ${basename(paths.landing)}`)
  if (basename(paths.transaction) !== expectedTransaction)
    throw new ForgeError(`the transaction directory must be named ${expectedTransaction}`)
  if (dirname(paths.landing) !== paths.landingParent || dirname(paths.transaction) !== paths.landingParent)
    throw new ForgeError('the landing and transaction directories must share the canonical landing parent')
  const pathsToCompare = [
    { label: 'work directory', path: paths.work },
    { label: 'landing directory', path: paths.landing },
    { label: 'transaction directory', path: paths.transaction },
  ]
  for (let left = 0; left < pathsToCompare.length; left += 1) {
    for (let right = left + 1; right < pathsToCompare.length; right += 1) {
      const leftPath = pathsToCompare[left]
      const rightPath = pathsToCompare[right]
      if (leftPath === undefined || rightPath === undefined) continue
      if (pathsOverlap(leftPath.path, rightPath.path))
        throw new ForgeError(`${leftPath.label} and ${rightPath.label} must be distinct and non-nested`)
    }
  }
  const canonicalForge = dirname(paths.work)
  if (isInside(canonicalForge, paths.landing) || isInside(paths.landing, canonicalForge))
    throw new ForgeError(
      `the landing directory must be outside the forge and work directories: ${relativeToCwd(paths.landing)}`,
    )
}

function refreshPublishPaths(plan: PublishPlan): PublishPaths {
  const fresh = resolvePublishPaths(plan.options)
  assertPublishTopology(plan.options, fresh)
  if (
    fresh.work !== plan.paths.work ||
    fresh.landingParent !== plan.paths.landingParent ||
    fresh.landing !== plan.paths.landing ||
    fresh.transaction !== plan.paths.transaction
  )
    throw new ForgeError('a canonical publish path changed after creation; stop and inspect the paths')
  return fresh
}

function requireWorkDirectory(paths: PublishPaths): void {
  if (entryKind(paths.work) !== 'directory')
    throw new ForgeError(`work directory not found: ${relativeToCwd(paths.work)}; run draft first`)
}

function requireInitialLanding(plan: PublishPlan, paths: PublishPaths): void {
  const kind = entryKind(paths.landing)
  if (kind === plan.initialLanding) return
  throw new ForgeError(`landing path changed while publishing: ${relativeToCwd(paths.landing)}`)
}

function requireTransactionAbsent(paths: PublishPaths): void {
  const kind = entryKind(paths.transaction)
  if (kind === 'missing') return
  if (kind === 'symlink')
    throw new ForgeError(`transaction path is a symbolic link: ${relativeToCwd(paths.transaction)}`)
  throw new ForgeError(`transaction path already exists: ${relativeToCwd(paths.transaction)}`)
}

function readTransactionLayout(transaction: string): TransactionLayout {
  if (entryKind(transaction) !== 'directory')
    throw new ForgeError(`transaction is not a real directory: ${relativeToCwd(transaction)}`)
  let entries
  try {
    entries = readdirSync(transaction, { withFileTypes: true })
  } catch (error) {
    throw fileSystemError(error, 'cannot read transaction', transaction)
  }
  for (const entry of entries) {
    if (entry.name !== STAGE && entry.name !== BACKUP)
      throw new ForgeError(`unknown transaction entry: ${relativeToCwd(join(transaction, entry.name))}`)
  }
  const present = (name: string): boolean => {
    const path = join(transaction, name)
    const kind = entryKind(path)
    if (kind === 'missing') return false
    if (kind === 'symlink') throw new ForgeError(`transaction entry is a symbolic link: ${relativeToCwd(path)}`)
    if (kind !== 'directory') throw new ForgeError(`transaction entry is not a real directory: ${relativeToCwd(path)}`)
    return true
  }
  return { stage: present(STAGE), backup: present(BACKUP) }
}

/** A deterministic content record for the staged candidate and its installed copy. */
function treeManifest(root: string): TreeEntry[] {
  const manifest: TreeEntry[] = []
  const walk = (directory: string, prefix: string): void => {
    for (const entry of readdirSync(directory, { withFileTypes: true }).sort((left, right) =>
      left.name.localeCompare(right.name),
    )) {
      const path = join(directory, entry.name)
      const name = prefix ? `${prefix}/${entry.name}` : entry.name
      const kind = entryKind(path)
      if (kind === 'directory') {
        manifest.push({ path: name, kind, content: '' })
        walk(path, name)
      } else if (kind === 'file') {
        const digest = createHash('sha256').update(readFileSync(path)).digest('hex')
        manifest.push({ path: name, kind, content: digest })
      } else if (kind === 'symlink') {
        manifest.push({ path: name, kind, content: readlinkSync(path) })
      } else if (kind === 'other') {
        manifest.push({ path: name, kind, content: String(lstatSync(path).mode) })
      }
    }
  }
  walk(root, '')
  return manifest
}

function sameManifest(left: readonly TreeEntry[], right: readonly TreeEntry[]): boolean {
  return JSON.stringify(left) === JSON.stringify(right)
}

function assertInstalled(plan: PublishPlan, manifest: readonly TreeEntry[], backupExpected: boolean): PublishPaths {
  const fresh = refreshPublishPaths(plan)
  const layout = readTransactionLayout(fresh.transaction)
  if (layout.stage) throw new ForgeError('stage still exists after installation')
  if (layout.backup !== backupExpected) throw new ForgeError('transaction backup state is unexpected')
  if (entryKind(fresh.landing) !== 'directory')
    throw new ForgeError(`installed landing is not a real directory: ${relativeToCwd(fresh.landing)}`)
  const installed = treeManifest(fresh.landing)
  if (!sameManifest(installed, manifest))
    throw new ForgeError(`installed landing does not match the staged candidate: ${relativeToCwd(fresh.landing)}`)
  return fresh
}

/** The frontmatter values of a SKILL.md, or undefined when it has no parseable mapping. */
function frontmatterValues(root: string): Record<string, unknown> | undefined {
  let text: string
  try {
    text = readFileSync(join(root, 'SKILL.md'), 'utf8')
  } catch {
    return undefined
  }
  const lines = text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .split('\n')
  if (lines[0] !== '---') return undefined
  const close = lines.indexOf('---', 1)
  if (close < 0) return undefined
  const document = parseDocument(lines.slice(1, close).join('\n'), { uniqueKeys: true })
  if (document.errors.length > 0) return undefined
  const data: unknown = document.toJS()
  if (data === null || typeof data !== 'object' || Array.isArray(data)) return undefined
  return data as Record<string, unknown>
}

function frontmatterString(root: string, key: string): string | undefined {
  const value = frontmatterValues(root)?.[key]
  return typeof value === 'string' ? value : undefined
}

/** The name a skill directory declares in its SKILL.md frontmatter, if any. */
function readSkillName(root: string): string | undefined {
  return frontmatterString(root, 'name')?.trim()
}

function shellArgument(value: string): string {
  if (/^[A-Za-z0-9_./:@-]+$/.test(value)) return value
  return `'${value.replaceAll("'", "'\\''")}'`
}

function recoverCommand(options: Options): string {
  const script = process.argv[1] === undefined ? 'forge.mjs' : relativeToCwd(process.argv[1])
  return [
    'node',
    shellArgument(script),
    'recover',
    shellArgument(options.name),
    '--into',
    shellArgument(relativeToCwd(resolve(options.into as string))),
    '--forge',
    shellArgument(relativeToCwd(options.forge)),
  ].join(' ')
}

/** The same recover command with resolved absolute paths, for a failed publish hint. */
function absoluteRecoverCommand(options: Options): string {
  const script = resolve(process.argv[1] ?? 'forge.mjs')
  return [
    'node',
    shellArgument(script),
    'recover',
    shellArgument(options.name),
    '--into',
    shellArgument(resolve(options.into as string)),
    '--forge',
    shellArgument(resolve(options.forge)),
  ].join(' ')
}

/** Whether a publish transaction path exists beside the landing directory. */
function transactionExists(options: Options): boolean {
  if (options.into === undefined) return false
  const transaction = join(dirname(resolve(options.into)), transactionName(options.name))
  try {
    return entryKind(transaction) !== 'missing'
  } catch {
    return false
  }
}

function parse(argv: string[]): Options | undefined {
  if (argv.length === 0) usageError('missing command')
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(USAGE)
    return undefined
  }
  const commandText = argv[0]
  const command: Command =
    commandText === 'draft' || commandText === 'pair' || commandText === 'publish' || commandText === 'recover'
      ? commandText
      : usageError(`unknown command: ${commandText}`)

  let forge = resolve(process.cwd(), DEFAULT_FORGE)
  let from: string | undefined
  let into: string | undefined
  const companions: string[] = []
  let dryRun = false
  let json = false
  const positionals: string[] = []

  for (let index = 1; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--dry-run') {
      dryRun = true
      continue
    }
    if (arg === '--json') {
      json = true
      continue
    }
    const take = (name: string): string | undefined => {
      if (arg === name) {
        const value = argv[index + 1]
        if (value === undefined || value.startsWith('-')) usageError(`${name} needs a value`)
        index += 1
        return value
      }
      if (arg.startsWith(`${name}=`)) {
        const value = arg.slice(name.length + 1)
        if (value === '') usageError(`${name} needs a value`)
        return value
      }
      return undefined
    }
    const forgeValue = take('--forge')
    if (forgeValue !== undefined) {
      forge = resolve(process.cwd(), forgeValue)
      continue
    }
    const fromValue = take('--from')
    if (fromValue !== undefined) {
      from = resolve(process.cwd(), fromValue)
      continue
    }
    const intoValue = take('--into')
    if (intoValue !== undefined) {
      into = resolve(process.cwd(), intoValue)
      continue
    }
    const companionValue = take('--companion')
    if (companionValue !== undefined) {
      if (!COMPANION.test(companionValue) || companionValue === '.md') {
        usageError(`--companion must be a suffix such as .zh.md, got ${JSON.stringify(companionValue)}`)
      }
      if (!companions.includes(companionValue)) companions.push(companionValue)
      continue
    }
    if (arg.startsWith('-')) usageError(`unknown option: ${arg}`)
    positionals.push(arg)
  }

  if (positionals.length !== 1)
    usageError(positionals.length === 0 ? 'missing skill name' : `expected one skill name, got ${positionals.length}`)
  const name = positionals[0]
  if (!NAME.test(name)) usageError(`invalid skill name: ${name}`)
  if (RESERVED.has(name)) usageError(`reserved skill name: ${name}`)
  if (command === 'draft' && (into !== undefined || companions.length > 0))
    usageError('draft takes --from, not --into or --companion')
  if (command === 'pair' && (from !== undefined || into !== undefined))
    usageError('pair takes --companion, not --from or --into')
  if ((command === 'publish' || command === 'recover') && from !== undefined)
    usageError(`${command} takes --into, not --from`)
  if (command === 'recover' && companions.length > 0)
    usageError('recover does not take --companion; it uses the staged transaction')
  if ((command === 'publish' || command === 'recover') && into === undefined)
    usageError(`${command} needs --into <skill-dir>`)
  return { command, name, forge, from, into, companions, dryRun, json }
}

function planDraft(options: Options): Action[] {
  const work = join(options.forge, options.name)
  const workKind = entryKind(work)
  if (workKind !== 'missing') {
    if (workKind !== 'directory')
      throw new ForgeError(`the work path exists but is not a directory: ${relativeToCwd(work)}`)
    if (options.from !== undefined)
      throw new ForgeError(
        `the work directory already exists at ${relativeToCwd(work)}; remove it before seeding from ${relativeToCwd(options.from)}`,
      )
    return [{ label: 'draft', detail: `already exists at ${relativeToCwd(work)}`, run: () => {} }]
  }
  if (options.from === undefined)
    return [{ label: 'create', detail: relativeToCwd(work), run: () => mkdirSync(work, { recursive: true }) }]
  const from = options.from
  if (entryKind(from) !== 'directory') throw new ForgeError(`${relativeToCwd(from)} is not a directory`)
  if (entryKind(join(from, 'SKILL.md')) !== 'file') throw new ForgeError(`${relativeToCwd(from)} has no SKILL.md`)
  return [
    {
      label: 'create',
      detail: `${relativeToCwd(work)} from ${relativeToCwd(from)}`,
      run: () => {
        mkdirSync(dirname(work), { recursive: true })
        cpSync(from, work, { recursive: true })
      },
    },
  ]
}

function planPair(options: Options): Action[] {
  const work = join(options.forge, options.name)
  if (entryKind(work) !== 'directory')
    throw new ForgeError(`work directory not found: ${relativeToCwd(work)}; run draft first`)
  const candidates = candidateCompanions(work)
  if (options.companions.length === 0) {
    if (candidates.length === 0)
      return [{ label: 'pair', detail: 'no review drafts or possible companions', run: () => {} }]
    return candidates.map((candidate) => ({
      label: 'candidate',
      detail: `${candidate.draft} → ${candidate.source} (undeclared)`,
      run: () => {},
    }))
  }
  const drafts = declaredCompanions(work, options.companions)
  const orphans = orphanCompanions(work, options.companions)
  if (orphans.length) throw new ForgeError(`declared review drafts without a source: ${orphans.join(', ')}`)
  const declared = new Set(drafts.map((pair) => pair.draft))
  const undeclared = candidates.filter((candidate) => !declared.has(candidate.draft))
  if (drafts.length === 0 && undeclared.length === 0)
    return [
      {
        label: 'pair',
        detail: `declared suffixes matched no review drafts: ${options.companions.join(', ')}`,
        run: () => {},
      },
    ]
  const actions: Action[] = drafts.map((pair) => ({
    label: 'pair',
    detail: `${pair.draft} → ${pair.source}`,
    run: () => {},
  }))
  for (const candidate of undeclared) {
    actions.push({
      label: 'candidate',
      detail: `${candidate.draft} → ${candidate.source} (undeclared)`,
      run: () => {},
    })
  }
  return actions
}

function planPublish(options: Options): Action[] {
  const paths = resolvePublishPaths(options)
  assertPublishTopology(options, paths)
  requireWorkDirectory(paths)
  if (entryKind(join(paths.work, 'SKILL.md')) !== 'file')
    throw new ForgeError(`the work directory has no SKILL.md: ${relativeToCwd(paths.work)}`)
  const draftName = readSkillName(paths.work)
  if (draftName !== options.name)
    throw new ForgeError(`the work directory declares ${draftName ?? 'no name'}, expected ${options.name}`)
  const landingKind = entryKind(paths.landing)
  if (landingKind !== 'missing' && landingKind !== 'directory')
    throw new ForgeError(`the landing path is not a real directory: ${relativeToCwd(paths.landing)}`)
  if (entryKind(paths.transaction) !== 'missing')
    throw new ForgeError(
      `an interrupted publication exists at ${relativeToCwd(paths.transaction)}; confirm that any publisher using it has exited, then run: ${recoverCommand(options)}`,
    )
  const declared = declaredCompanions(paths.work, options.companions)
  const orphans = orphanCompanions(paths.work, options.companions)
  if (orphans.length) throw new ForgeError(`declared review drafts without a source: ${orphans.join(', ')}`)

  const plan: PublishPlan = {
    options,
    paths,
    initialLanding: landingKind,
  }
  const excluded = new Set(declared.map((pair) => pair.draft))
  let manifest: TreeEntry[] | undefined

  const prepare: Action = {
    label: 'prepare',
    detail: relativeToCwd(paths.landingParent),
    run: () => {
      refreshPublishPaths(plan)
      requireWorkDirectory(paths)
      requireInitialLanding(plan, paths)
      requireTransactionAbsent(paths)
      mkdirSync(paths.landingParent, { recursive: true })
      const fresh = refreshPublishPaths(plan)
      requireWorkDirectory(fresh)
      requireInitialLanding(plan, fresh)
      requireTransactionAbsent(fresh)
    },
  }

  const lock: Action = {
    label: 'lock',
    detail: relativeToCwd(paths.transaction),
    run: () => {
      refreshPublishPaths(plan)
      requireTransactionAbsent(paths)
      try {
        mkdirSync(paths.transaction)
      } catch (error) {
        if (isMissing(error)) throw fileSystemError(error, 'cannot create transaction', paths.transaction)
        if (hasErrorCode(error, 'EEXIST'))
          throw new ForgeError(
            `transaction path was claimed by another publisher: ${relativeToCwd(paths.transaction)}; confirm that the publisher using it has exited, then run: ${recoverCommand(options)}`,
          )
        throw new ForgeError(
          `cannot create transaction at ${relativeToCwd(paths.transaction)}: ${error instanceof Error ? error.message : String(error)}; run: ${recoverCommand(options)}`,
        )
      }
      const fresh = refreshPublishPaths(plan)
      if (entryKind(fresh.transaction) !== 'directory')
        throw new ForgeError(`transaction is not a real directory after creation: ${relativeToCwd(fresh.transaction)}`)
      requireInitialLanding(plan, fresh)
    },
  }

  const stage: Action = {
    label: 'stage',
    detail: `${relativeToCwd(paths.work)} → ${relativeToCwd(join(paths.transaction, STAGE))}`,
    run: () => {
      let fresh = refreshPublishPaths(plan)
      requireWorkDirectory(fresh)
      const empty = readTransactionLayout(fresh.transaction)
      if (empty.stage || empty.backup) throw new ForgeError('transaction is not empty before staging')
      const stagePath = join(fresh.transaction, STAGE)
      if (canonicalFuturePath(stagePath, 'transaction stage', true) !== stagePath)
        throw new ForgeError('transaction stage does not have the expected canonical path')
      mkdirSync(stagePath)
      fresh = refreshPublishPaths(plan)
      const created = readTransactionLayout(fresh.transaction)
      if (!created.stage || created.backup)
        throw new ForgeError('transaction stage was not created as the only transaction entry')
      const canonicalStage = canonicalFuturePath(stagePath, 'transaction stage', true)
      if (canonicalStage !== stagePath)
        throw new ForgeError('transaction stage changed canonical identity after creation')
      cpSync(fresh.work, canonicalStage, {
        recursive: true,
        verbatimSymlinks: true,
        filter: (source) => {
          const sourcePath = relative(fresh.work, source).split(sep).join('/')
          return sourcePath === '' || !excluded.has(sourcePath)
        },
      })
      manifest = treeManifest(canonicalStage)
    },
  }

  const backup: Action = {
    label: 'backup',
    detail:
      plan.initialLanding === 'directory'
        ? `${relativeToCwd(paths.landing)} → ${relativeToCwd(join(paths.transaction, BACKUP))}`
        : 'landing directory absent; no backup needed',
    run: () => {
      const fresh = refreshPublishPaths(plan)
      const layout = readTransactionLayout(fresh.transaction)
      if (!layout.stage || layout.backup) throw new ForgeError('transaction is not ready for the landing backup')
      requireInitialLanding(plan, fresh)
      if (plan.initialLanding === 'missing') return
      const backupPath = join(fresh.transaction, BACKUP)
      const canonicalBackup = canonicalFuturePath(backupPath, 'transaction backup', true)
      if (canonicalBackup !== backupPath)
        throw new ForgeError('transaction backup does not have the expected canonical path')
      renameSync(fresh.landing, canonicalBackup)
    },
  }

  const install: Action = {
    label: 'install',
    detail: `rename ${relativeToCwd(join(paths.transaction, STAGE))} → ${relativeToCwd(paths.landing)}`,
    run: () => {
      const fresh = refreshPublishPaths(plan)
      const layout = readTransactionLayout(fresh.transaction)
      const expectedBackup = plan.initialLanding === 'directory'
      if (!layout.stage || layout.backup !== expectedBackup)
        throw new ForgeError('transaction is not ready to install the staged landing')
      if (entryKind(fresh.landing) !== 'missing')
        throw new ForgeError(`landing directory is not absent at install: ${relativeToCwd(fresh.landing)}`)
      const stagePath = join(fresh.transaction, STAGE)
      const canonicalStage = canonicalFuturePath(stagePath, 'transaction stage', true)
      if (canonicalStage !== stagePath || entryKind(canonicalStage) !== 'directory')
        throw new ForgeError('transaction stage changed before installation')
      renameSync(canonicalStage, fresh.landing)
    },
  }

  const verify: Action = {
    label: 'verify',
    detail: relativeToCwd(paths.landing),
    run: () => {
      if (manifest === undefined) throw new ForgeError('staged candidate has no verification manifest')
      assertInstalled(plan, manifest, plan.initialLanding === 'directory')
    },
  }

  const removeWork: Action = {
    label: 'remove',
    detail: `${relativeToCwd(paths.work)} (work directory)`,
    run: () => {
      if (manifest === undefined) throw new ForgeError('staged candidate has no verification manifest')
      const fresh = assertInstalled(plan, manifest, plan.initialLanding === 'directory')
      if (entryKind(fresh.work) !== 'directory')
        throw new ForgeError(`work directory changed before removal: ${relativeToCwd(fresh.work)}`)
      rmSync(fresh.work, { recursive: true, force: false })
      if (entryKind(fresh.work) !== 'missing')
        throw new ForgeError(`work directory still exists after removal: ${relativeToCwd(fresh.work)}`)
    },
  }

  const cleanupBackup: Action = {
    label: 'cleanup-backup',
    detail: relativeToCwd(join(paths.transaction, BACKUP)),
    run: () => {
      if (manifest === undefined) throw new ForgeError('staged candidate has no verification manifest')
      const fresh = assertInstalled(plan, manifest, plan.initialLanding === 'directory')
      const backupPath = join(fresh.transaction, BACKUP)
      if (plan.initialLanding === 'missing') {
        if (entryKind(backupPath) !== 'missing') throw new ForgeError('unexpected transaction backup')
        return
      }
      if (entryKind(backupPath) !== 'directory')
        throw new ForgeError(`transaction backup is not a real directory: ${relativeToCwd(backupPath)}`)
      rmSync(backupPath, { recursive: true, force: false })
    },
  }

  const cleanupTransaction: Action = {
    label: 'cleanup-transaction',
    detail: relativeToCwd(paths.transaction),
    run: () => {
      if (manifest === undefined) throw new ForgeError('staged candidate has no verification manifest')
      const fresh = assertInstalled(plan, manifest, false)
      const layout = readTransactionLayout(fresh.transaction)
      if (layout.stage || layout.backup) throw new ForgeError('transaction still has content before removal')
      rmSync(fresh.transaction, { recursive: true, force: false })
      const after = refreshPublishPaths(plan)
      if (entryKind(after.transaction) !== 'missing')
        throw new ForgeError(`transaction still exists after removal: ${relativeToCwd(after.transaction)}`)
    },
  }

  return [prepare, lock, stage, backup, install, verify, removeWork, cleanupBackup, cleanupTransaction]
}

function resolveRecoveryPaths(options: Options): RecoveryPaths {
  if (options.into === undefined) throw new ForgeError('recover needs --into <skill-dir>')
  const landingInput = resolve(options.into)
  const transactionInput = join(dirname(landingInput), transactionName(options.name))
  return {
    landingParent: canonicalFuturePath(dirname(landingInput), 'landing parent', false),
    landing: canonicalFuturePath(landingInput, 'landing directory', true),
    transaction: canonicalFuturePath(transactionInput, 'transaction directory', true),
  }
}

function assertRecoveryTopology(options: Options, paths: RecoveryPaths): void {
  if (basename(paths.landing) !== options.name)
    throw new ForgeError(`the landing directory is not ${options.name}: its name is ${basename(paths.landing)}`)
  if (basename(paths.transaction) !== transactionName(options.name))
    throw new ForgeError(`the transaction directory must be named ${transactionName(options.name)}`)
  if (dirname(paths.landing) !== paths.landingParent || dirname(paths.transaction) !== paths.landingParent)
    throw new ForgeError('the landing and transaction directories must share the canonical landing parent')
  if (pathsOverlap(paths.landing, paths.transaction))
    throw new ForgeError('the landing and transaction directories must be distinct and non-nested')
}

function classifyRecovery(paths: RecoveryPaths): RecoveryState | undefined {
  const transactionKind = entryKind(paths.transaction)
  if (transactionKind === 'missing') return undefined
  if (transactionKind !== 'directory')
    throw new ForgeError(`transaction is not a real directory: ${relativeToCwd(paths.transaction)}`)
  const layout = readTransactionLayout(paths.transaction)
  const landingKind = entryKind(paths.landing)
  if (landingKind === 'symlink')
    throw new ForgeError(`landing directory is a symbolic link: ${relativeToCwd(paths.landing)}`)
  const landing = landingKind === 'directory' ? 'directory' : landingKind === 'missing' ? 'missing' : 'other'
  return { layout, landing }
}

function selectRecoveryOutcome(state: RecoveryState): { stage: RecoveryStage; detail: string } | undefined {
  const { stage, backup } = state.layout
  if (!stage && !backup) {
    if (state.landing === 'directory')
      return {
        stage: 'publish-outcome-unconfirmed',
        detail: 'empty transaction beside a real landing; publication completion is unconfirmed',
      }
    if (state.landing === 'missing') return { stage: 'aborted', detail: 'empty transaction; no landing was installed' }
    return undefined
  }
  if (stage && !backup) {
    if (state.landing === 'directory' || state.landing === 'missing')
      return { stage: 'aborted', detail: 'staged candidate was not installed; remove the transaction' }
    return undefined
  }
  if (!stage && backup) {
    if (state.landing === 'directory')
      return {
        stage: 'committed-work-retained',
        detail: 'new landing is installed; remove the backup and leave the work directory retained',
      }
    return undefined
  }
  if (state.landing === 'missing')
    return {
      stage: 'rolled-back',
      detail: 'the old landing is backed up and the new landing is absent; restore the old landing',
    }
  return undefined
}

function observeRecovery(options: Options): { paths: RecoveryPaths; state: RecoveryState | undefined } {
  const paths = resolveRecoveryPaths(options)
  assertRecoveryTopology(options, paths)
  return { paths, state: classifyRecovery(paths) }
}

function recoveryBudgetExceeded(cause?: unknown): ForgeError {
  const message = `recovery did not reach a terminal state after ${RECOVERY_TRANSITION_LIMIT} state transitions`
  return cause === undefined ? new ForgeError(message) : new ForgeError(message, { cause })
}

function consumeRecoveryObservation(budget: RecoveryBudget, cause?: unknown): void {
  if (budget.remaining <= 0) throw recoveryBudgetExceeded(cause)
  budget.remaining -= 1
}

function planRecovery(options: Options): RecoveryPlan {
  const budget: RecoveryBudget = { remaining: RECOVERY_TRANSITION_LIMIT }
  let lastMissing: unknown
  while (true) {
    consumeRecoveryObservation(budget, lastMissing)
    try {
      const { paths, state } = observeRecovery(options)
      if (state === undefined) throw new ForgeError(`no interrupted publication at ${relativeToCwd(paths.transaction)}`)
      const selected = selectRecoveryOutcome(state)
      if (selected === undefined)
        throw new ForgeError(
          `invalid recovery state at ${relativeToCwd(paths.transaction)}: stage=${state.layout.stage}, backup=${state.layout.backup}, landing=${state.landing}`,
        )
      return {
        options,
        paths,
        initialState: state,
        stage: selected.stage,
        detail: selected.detail,
        budget,
      }
    } catch (error) {
      if (!isMissing(error)) throw error
      lastMissing = error
    }
  }
}

type RecoveryAction =
  | { readonly kind: 'rename-backup' }
  | { readonly kind: 'remove-backup' }
  | { readonly kind: 'remove-transaction' }

function nextRecoveryAction(plan: RecoveryPlan, state: RecoveryState): RecoveryAction | undefined {
  const { stage, backup } = state.layout
  if (plan.stage === 'aborted') {
    if (!backup && (state.landing === 'directory' || state.landing === 'missing')) return { kind: 'remove-transaction' }
    return undefined
  }
  if (plan.stage === 'publish-outcome-unconfirmed') {
    if (!stage && !backup && state.landing === 'directory') return { kind: 'remove-transaction' }
    return undefined
  }
  if (plan.stage === 'committed-work-retained') {
    if (!stage && backup && state.landing === 'directory') return { kind: 'remove-backup' }
    if (!stage && !backup && state.landing === 'directory') return { kind: 'remove-transaction' }
    return undefined
  }
  if (stage && backup && state.landing === 'missing') return { kind: 'rename-backup' }
  if (stage && !backup && state.landing === 'directory') return { kind: 'remove-transaction' }
  if (!stage && !backup && state.landing === 'directory') return { kind: 'remove-transaction' }
  return undefined
}

/**
 * A finite position within the selected outcome's intermediate states. A fresh
 * observation after ENOENT must advance past the state that preceded the
 * contested operation; repeated snapshots of that state do not prove progress.
 */
function recoveryProgressPosition(stage: RecoveryStage, state: RecoveryState): number | undefined {
  const { stage: hasStage, backup } = state.layout
  if (stage === 'aborted') {
    if (backup || state.landing === 'other') return undefined
    return hasStage ? 0 : 1
  }
  if (stage === 'publish-outcome-unconfirmed') {
    return !hasStage && !backup && state.landing === 'directory' ? 0 : undefined
  }
  if (stage === 'committed-work-retained') {
    if (hasStage || state.landing !== 'directory') return undefined
    return backup ? 0 : 1
  }
  if (hasStage && backup && state.landing === 'missing') return 0
  if (hasStage && !backup && state.landing === 'directory') return 1
  if (!hasStage && !backup && state.landing === 'directory') return 2
  return undefined
}

function isRecoveryPostActionPrefix(
  stage: RecoveryStage,
  before: RecoveryState,
  after: RecoveryState | undefined,
): boolean {
  if (after === undefined) return true
  const beforePosition = recoveryProgressPosition(stage, before)
  const afterPosition = recoveryProgressPosition(stage, after)
  return beforePosition !== undefined && afterPosition !== undefined && afterPosition > beforePosition
}

function incompatibleRecovery(paths: RecoveryPaths, state: RecoveryState): ForgeError {
  return new ForgeError(
    `recovery state became incompatible at ${relativeToCwd(paths.transaction)}: stage=${state.layout.stage}, backup=${state.layout.backup}, landing=${state.landing}`,
  )
}

function runRecovery(plan: RecoveryPlan): void {
  let previous = plan.initialState
  let lastMissing: unknown
  let incompatible: RecoveryState | undefined
  while (true) {
    consumeRecoveryObservation(plan.budget, lastMissing)
    let observation: { paths: RecoveryPaths; state: RecoveryState | undefined }
    try {
      observation = observeRecovery(plan.options)
    } catch (error) {
      if (!isMissing(error)) throw error
      lastMissing = error
      continue
    }
    const { paths, state } = observation
    if (lastMissing !== undefined) {
      if (!isRecoveryPostActionPrefix(plan.stage, previous, state))
        throw new ForgeError(
          `recovery accepted ENOENT without a post-action prefix or terminal state at ${relativeToCwd(paths.transaction)}`,
          { cause: lastMissing },
        )
      lastMissing = undefined
    }
    if (
      paths.landingParent !== plan.paths.landingParent ||
      paths.landing !== plan.paths.landing ||
      paths.transaction !== plan.paths.transaction
    )
      throw new ForgeError('a canonical recovery path changed after inspection; stop and inspect the paths')
    if (state === undefined) return
    const action = nextRecoveryAction(plan, state)
    if (action === undefined) {
      if (incompatible !== undefined) throw incompatibleRecovery(paths, state)
      incompatible = state
      previous = state
      continue
    }
    incompatible = undefined
    previous = state
    try {
      if (action.kind === 'rename-backup') renameSync(join(paths.transaction, BACKUP), paths.landing)
      else if (action.kind === 'remove-backup')
        rmSync(join(paths.transaction, BACKUP), { recursive: true, force: false })
      else rmSync(paths.transaction, { recursive: true, force: false })
    } catch (error) {
      if (isMissing(error)) {
        lastMissing = error
        continue
      }
      throw error
    }
  }
}

function execute(actions: readonly Action[], dryRun: boolean): Result[] {
  const results: Result[] = []
  for (const action of actions) {
    if (dryRun) {
      results.push({ action: action.label, ok: true, would: true, detail: action.detail })
      continue
    }
    try {
      action.run()
      results.push({ action: action.label, ok: true, detail: action.detail })
    } catch (error) {
      results.push({
        action: action.label,
        ok: false,
        detail: error instanceof Error ? error.message : String(error),
      })
      return results
    }
  }
  return results
}

function report(results: readonly Result[], options: Options, exitCode: number): void {
  if (options.json) {
    console.log(JSON.stringify({ command: options.command, dryRun: options.dryRun, results }, null, 2))
  } else {
    for (const result of results)
      console.log(`${result.would ? 'would' : result.ok ? 'ok  ' : 'FAIL'} ${result.action} — ${result.detail}`)
    const failed = results.filter((result) => !result.ok).length
    console.log(`${results.length} action(s), ${failed} failed${options.dryRun ? ' (dry run)' : ''}`)
  }
  process.exitCode = exitCode
}

function runRecoveryCli(plan: RecoveryPlan): void {
  const base = {
    action: 'recover',
    stage: plan.stage,
    workUntouched: true as const,
    completion: 'unconfirmed' as const,
  }
  if (plan.options.dryRun) {
    report([{ ...base, ok: true, would: true, detail: plan.detail }], plan.options, 0)
    return
  }
  try {
    runRecovery(plan)
    const ok = plan.stage === 'aborted' || plan.stage === 'rolled-back'
    report([{ ...base, ok, detail: plan.detail }], plan.options, ok ? 0 : 1)
  } catch (error) {
    report(
      [
        {
          ...base,
          ok: false,
          detail: error instanceof Error ? error.message : String(error),
        },
      ],
      plan.options,
      1,
    )
  }
}

function main(): void {
  let options: Options | undefined
  try {
    options = parse(process.argv.slice(2))
  } catch (error) {
    if (error instanceof UsageError) {
      console.error(`forge.mjs: ${error.message}`)
      console.error('run "forge.mjs --help" for usage')
      process.exitCode = 2
      return
    }
    throw error
  }
  if (options === undefined) return
  try {
    if (options.command === 'recover') {
      runRecoveryCli(planRecovery(options))
      return
    }
    const actions =
      options.command === 'draft'
        ? planDraft(options)
        : options.command === 'pair'
          ? planPair(options)
          : planPublish(options)
    const results = execute(actions, options.dryRun)
    const ok = results.every((result) => result.ok)
    report(results, options, ok ? 0 : 1)
    if (options.command === 'publish' && !ok && transactionExists(options))
      console.error(
        `forge.mjs: publication left a transaction; confirm the publisher exited, then run: ${absoluteRecoverCommand(options)}`,
      )
  } catch (error) {
    if (error instanceof ForgeError) {
      console.error(`forge.mjs: ${error.message}`)
      process.exitCode = 1
      return
    }
    throw error
  }
}

main()
