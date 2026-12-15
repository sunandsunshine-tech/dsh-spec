#!/usr/bin/env node
/**
 * SPDX-License-Identifier: MIT
 *
 * Extracted from the DeepSeek Harness bilingual-document mechanism at source revision
 * `dsh-v0.2.1-rc.3` (`1f81c047fc48fa190a683e469daa699857e9afe8`) and reviewed against the
 * current `dsh-v0.2.3-alpha.3` pin; the skill-root THIRD_PARTY_NOTICES names the upstream paths
 * and the relation.
 */
/**
 * The pairing CLI: list/check/write existing pairs, brief minimal updates, initialise
 * terminology, and render or splice a generated region. Creation and update follow the project's
 * standing instructions, the user's instruction, or the responsible workflow; the caller supplies
 * explicit targets, and the gate never requires a source to be paired.
 *
 * Exit codes: 0 clean or written, 1 violations or nothing to record, 2 usage or a precondition.
 */

import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, matchesGlob, resolve } from 'node:path'
import {
  CommandTerminationError,
  CommandTimeoutError,
  commandTerminationEnvelope,
  commandTimeoutEnvelope,
} from '../../scripts/command.ts'
import { buildCorpus, discoverPairs, pairLanguages, type PairCorpus } from './corpus.ts'
import { checkPair, regionDrift } from './pairing.ts'
import {
  computeTranslationPairingRecord,
  dropTranslationTarget,
  parseTranslationPairingRecord,
  renderTranslationPairingRecord,
  updateTranslationPairingRecord,
} from './pairing-record.ts'
import { maskGeneratedRegions, renderGeneratedRegion, spliceGeneratedRegion } from './regions.ts'
import {
  loadPairState,
  mechanicalUpdateErrors,
  planBriefing,
  renderBrief,
  writeBrief,
  type BriefPlan,
} from './update.ts'
import {
  DEFAULT_SOURCE_LANGUAGE,
  DEFAULT_TARGET,
  normalizePairArgument,
  pairKey,
  pairPaths,
  parseSourceLanguage,
  parseTarget,
  recordPath,
  selectPairs,
  type Language,
  type PairPaths,
} from './targets.ts'

const USAGE = [
  'Usage: translate-pair.mjs <verb> [options] [pairs...]',
  '',
  'Verbs:',
  '  list    report the pairs that exist',
  '  check   verify named pairs, or every existing pair',
  '  write   record named pairs, or --all existing pairs',
  '  brief   print the minimal-update briefing for drifted pairs',
  '  init    write a target terminology template when it is missing',
  '  region  render or splice a generated region for a generator',
  '',
  'Options:',
  '  --target <lang>[=<display>]   target language, repeatable (default: zh=中文)',
  '  --require-target <lang>[=<display>]  require the target for selected sources (check/list)',
  '  --source-lang <code>[=<display>]  source language for a first record (default: en; must differ from every target)',
  '  --select <glob>               select existing pairs by source path, repeatable',
  '  --skip <glob>                 skip source paths, repeatable',
  '  --unpaired <glob>             exclude locale-selected pages from pairing, repeatable',
  '  --generated <glob>            generator-owned source glob, repeatable (corpus verbs)',
  '  --terminology <lang>=<path>   terminology file override, repeatable',
  '  --root <dir>                  project root (default: working directory)',
  '  --apply                       brief only: apply a code-fence-only update',
  '  --all                         write only: record every existing pair',
  '  --help, -h                    print this and exit 0',
  '',
  'Region options:',
  '  region render --slug <slug> --body <file|->',
  '  region splice <file> --slug <slug> --body <file|->',
].join('\n')

class UsageError extends Error {}

function shellQuote(value: string): string {
  return "'" + value.replace(/'/g, "'\\''") + "'"
}

/** Quote one shell argument only when plain shell text is not exact. */
function commandArg(value: string): string {
  return /^[A-Za-z0-9_./:=+-]+$/.test(value) ? value : shellQuote(value)
}

/** The executable repair command for a write whose source and target languages collide. */
function sourceTargetRepairCommand(options: Options): string {
  const args: string[] = []
  for (let index = 0; index < options.rawArgs.length; index += 1) {
    const arg = options.rawArgs[index] as string
    if (arg === '--source-lang') {
      index += 1
      continue
    }
    args.push(arg)
  }
  args.push('--source-lang', 'zh=中文')
  const script = process.argv[1] !== undefined ? resolve(process.argv[1]) : '<skill-dir>/scripts/translate-pair.mjs'
  return 'node ' + shellQuote(script) + ' ' + args.map(commandArg).join(' ')
}

function sourceTargetMessage(options: Options, source: string, target: string, sourceCode: string): string {
  const origin =
    options.sourceLanguage === undefined ? ' (the default when --source-lang is omitted)' : ' (from --source-lang)'
  return (
    source +
    ' [' +
    target +
    ']: target language ' +
    JSON.stringify(target) +
    ' equals the resolved source language ' +
    JSON.stringify(sourceCode) +
    origin +
    '; a source cannot be its own target. ' +
    'If the source language is actually another language, rerun with its actual source language, e.g. `' +
    sourceTargetRepairCommand(options) +
    '` (replace zh=中文 with the actual <code>[=<display>]; when this invocation covers several sources with ' +
    'different source languages, narrow it with --select or named pairs). ' +
    'If the source really is ' +
    JSON.stringify(sourceCode) +
    ', choose a target language other than ' +
    JSON.stringify(sourceCode) +
    '.'
  )
}

function emptySelectionDiagnostic(corpus: PairCorpus, argument: string, verb: 'check' | 'list'): string {
  const source = normalizePairArgument(argument)
  const sourceExists = corpus.fileExists(source)
  const counterpartExists = corpus.recognized.some((target) => corpus.fileExists(pairPaths(source, target).counterpart))
  const recordExists = corpus.fileExists(recordPath(source))
  const prefix = verb === 'check' ? 'check ' + argument + ': ' : 'no pair was selected for ' + argument + ': '
  const suffix =
    verb === 'check'
      ? '; check reports existing pairs only and nothing to check is not a green check.'
      : '; list reports existing pairs only.'
  if (sourceExists && !counterpartExists && !recordExists) {
    return (
      prefix +
      'no existing pair - ' +
      source +
      ' is a source-only document with no counterpart or consistency record' +
      suffix +
      (verb === 'check'
        ? ' Bring the counterpart along through the whole-document path and record it with write --target <lang> --source-lang <code>; for a declared completeness policy across sources, run check --require-target <lang> with a corpus scope such as --select <glob>.'
        : '')
    )
  }
  if (!sourceExists && !counterpartExists && !recordExists) {
    return (
      prefix +
      'no existing pair - no counterpart or consistency record exists for ' +
      source +
      ' and the source file is missing' +
      suffix
    )
  }
  return (
    prefix +
    'no complete existing pair could be selected for ' +
    source +
    (recordExists ? ' (the consistency record has no usable target entry or is malformed)' : '') +
    suffix
  )
}

interface TerminologyOverride {
  code: string
  path: string
}

interface Options {
  root: string
  targets: Language[]
  requiredTargets: Language[]
  restrict?: Language[]
  sourceLanguage?: Language
  pairs: string[]
  select: string[]
  skip: string[]
  unpaired: string[]
  generated: string[]
  terminology: TerminologyOverride[]
  apply: boolean
  all: boolean
  regionAction?: string
  regionFile?: string
  regionSlug?: string
  regionBody?: string
  rawArgs: string[]
}

function assertGlob(flag: string, pattern: string): void {
  let brackets = 0
  let braces = 0
  for (let index = 0; index < pattern.length; index += 1) {
    const character = pattern[index]
    if (character === '\\') {
      index += 1
      continue
    }
    if (character === '[') brackets += 1
    else if (character === ']') {
      brackets -= 1
      if (brackets < 0) throw new UsageError(flag + ' has an unmatched ] in ' + JSON.stringify(pattern))
    } else if (character === '{') braces += 1
    else if (character === '}') {
      braces -= 1
      if (braces < 0) throw new UsageError(flag + ' has an unmatched } in ' + JSON.stringify(pattern))
    }
  }
  if (pattern === '') throw new UsageError(flag + ' needs a non-empty glob')
  if (brackets !== 0) throw new UsageError(flag + ' has an unmatched [ in ' + JSON.stringify(pattern))
  if (braces !== 0) throw new UsageError(flag + ' has an unmatched { in ' + JSON.stringify(pattern))
}

function parseOptions(argv: string[]): { verb: string; options: Options } {
  const options: Options = {
    root: process.cwd(),
    targets: [],
    requiredTargets: [],
    sourceLanguage: undefined,
    pairs: [],
    select: [],
    skip: [],
    unpaired: [],
    generated: [],
    terminology: [],
    apply: false,
    all: false,
    regionAction: undefined,
    regionFile: undefined,
    regionSlug: undefined,
    regionBody: undefined,
    rawArgs: [],
  }
  const verb = argv[0]
  if (verb === undefined || verb.startsWith('-')) throw new UsageError('a verb is required')
  options.rawArgs = [...argv]
  let index = 1
  if (verb === 'region') {
    options.regionAction = argv[index]
    if (options.regionAction !== 'render' && options.regionAction !== 'splice')
      throw new UsageError('region expects render or splice')
    index += 1
    if (options.regionAction === 'splice') {
      options.regionFile = argv[index]
      if (options.regionFile === undefined || options.regionFile.startsWith('-'))
        throw new UsageError('region splice needs a file argument')
      index += 1
    }
  }
  for (; index < argv.length; index += 1) {
    const flag = argv[index] as string
    const value = (): string => {
      index += 1
      const next = argv[index]
      if (next === undefined) throw new UsageError(flag + ' needs a value')
      return next
    }
    switch (flag) {
      case '--target':
        try {
          options.targets.push(parseTarget(value()))
        } catch (error) {
          throw new UsageError(error instanceof Error ? error.message : String(error))
        }
        break
      case '--require-target':
        try {
          options.requiredTargets.push(parseTarget(value()))
        } catch (error) {
          throw new UsageError(error instanceof Error ? error.message : String(error))
        }
        break
      case '--source-lang':
        try {
          options.sourceLanguage = parseSourceLanguage(value())
        } catch (error) {
          throw new UsageError(error instanceof Error ? error.message : String(error))
        }
        break
      case '--select': {
        const pattern = value()
        assertGlob(flag, pattern)
        options.select.push(pattern)
        break
      }
      case '--skip': {
        const pattern = value()
        assertGlob(flag, pattern)
        options.skip.push(pattern)
        break
      }
      case '--unpaired': {
        const pattern = value()
        assertGlob(flag, pattern)
        options.unpaired.push(pattern)
        break
      }
      case '--generated': {
        const pattern = value()
        assertGlob(flag, pattern)
        options.generated.push(pattern)
        break
      }
      case '--terminology': {
        const raw = value()
        const [code, pathValue] = raw.split('=', 2)
        if (code === undefined || pathValue === undefined || pathValue === '')
          throw new UsageError('--terminology expects <lang>=<path>')
        options.terminology.push({ code, path: pathValue })
        break
      }
      case '--root':
        options.root = value()
        break
      case '--apply':
        if (verb !== 'brief') throw new UsageError('--apply belongs to brief')
        options.apply = true
        break
      case '--all':
        if (verb !== 'write') throw new UsageError('--all belongs to write')
        options.all = true
        break
      case '--slug':
        options.regionSlug = value()
        break
      case '--body':
        options.regionBody = value()
        break
      default:
        if (flag.startsWith('-')) throw new UsageError('unknown option: ' + flag)
        options.pairs.push(flag)
    }
  }
  if (options.targets.length > 0) options.restrict = [...options.targets]
  else options.targets = [DEFAULT_TARGET]
  if (options.requiredTargets.length > 0 && verb !== 'check' && verb !== 'list')
    throw new UsageError('--require-target belongs to check or list')
  if (options.requiredTargets.length > 0 && options.pairs.length > 0)
    throw new UsageError('--require-target takes an all-source scope, not named pairs')
  if (verb === 'region') {
    if (options.regionSlug === undefined || options.regionBody === undefined)
      throw new UsageError('region needs --slug and --body')
    if (options.pairs.length > 0) throw new UsageError('region takes no pair arguments')
    return { verb, options }
  }
  if (options.regionSlug !== undefined || options.regionBody !== undefined || options.regionFile !== undefined)
    throw new UsageError('region options belong to the region verb')
  if (verb === 'init') {
    if (
      options.pairs.length > 0 ||
      options.apply ||
      options.all ||
      options.generated.length > 0 ||
      options.select.length > 0 ||
      options.skip.length > 0 ||
      options.unpaired.length > 0 ||
      options.sourceLanguage !== undefined
    )
      throw new UsageError('init accepts only --target, --root and --terminology')
  }
  if (options.sourceLanguage !== undefined && verb !== 'write') throw new UsageError('--source-lang belongs to write')
  options.root = resolve(options.root)
  return { verb, options }
}

function readRepositoryFile(root: string, path: string): string | undefined {
  const absolute = isAbsolute(path) ? path : join(root, path)
  try {
    return statSync(absolute).isFile() ? readFileSync(absolute, 'utf8') : undefined
  } catch {
    return undefined
  }
}

function corpusOf(options: Options): PairCorpus {
  return buildCorpus({
    root: options.root,
    targets: options.targets,
    generated: options.generated,
    select: options.select,
    skip: options.skip,
    unpaired: options.unpaired,
    terminology: options.terminology,
    repositoryFileExists: (path) => readRepositoryFile(options.root, path) !== undefined,
    repositoryReadFile: (path) => readRepositoryFile(options.root, path),
  })
}

function terminologyPath(options: Options, target: Language): string {
  const override = options.terminology.find((entry) => entry.code === target.code)
  if (override !== undefined) return isAbsolute(override.path) ? override.path : join(options.root, override.path)
  const name = target.code === DEFAULT_TARGET.code ? 'terminology.md' : 'terminology.' + target.code + '.md'
  return join(options.root, '.agents', 'dsh-spec-translate-docs', name)
}

function readTerminology(options: Options, target: Language): string {
  const path = terminologyPath(options, target)
  const content = readRepositoryFile(options.root, path)
  if (content === undefined) {
    throw new UsageError(
      'terminology table missing for ' +
        target.code +
        ': run init --target ' +
        target.code +
        '=' +
        target.name +
        ' (expected ' +
        path +
        ')',
    )
  }
  return content
}

function selected(options: Options, corpus: PairCorpus): PairPaths[] {
  const seen = new Set<string>()
  const pairs: PairPaths[] = []
  for (const argument of options.pairs) {
    for (const pair of selectPairs(argument, corpus.declared, options.restrict, (source) =>
      corpus.existingTargets(source),
    )) {
      const paths = pairPaths(pair.source, pair.target)
      const key = pairKey(paths)
      if (seen.has(key)) continue
      seen.add(key)
      pairs.push(paths)
    }
  }
  return pairs.sort(
    (left, right) => left.source.localeCompare(right.source) || left.target.code.localeCompare(right.target.code),
  )
}

function assertNamedSelections(options: Options, corpus: PairCorpus, verb: 'check' | 'write' | 'brief'): void {
  for (const argument of options.pairs) {
    const found = selectPairs(argument, corpus.declared, options.restrict, (source) => corpus.existingTargets(source))
    if (found.length > 0) continue
    const message =
      verb === 'check'
        ? emptySelectionDiagnostic(corpus, argument, 'check')
        : verb === 'write'
          ? 'write named no existing pair; nothing to record'
          : 'brief selected no existing pair; nothing to brief is not a green brief'
    throw new UsageError(message)
  }
}

function passesFilters(options: Options, source: string): boolean {
  if (options.select.length > 0 && !options.select.some((pattern) => matchesGlob(source, pattern))) return false
  if (options.skip.some((pattern) => matchesGlob(source, pattern))) return false
  return true
}

function discoveredPairs(options: Options, corpus: PairCorpus): PairPaths[] {
  return discoverPairs(corpus)
    .map((pair) => pair.paths)
    .filter((paths) => passesFilters(options, paths.source))
}

function addRequiredTargets(options: Options, corpus: PairCorpus, pairs: PairPaths[]): PairPaths[] {
  if (options.requiredTargets.length === 0) return pairs
  const sources = corpus.sourceFiles.filter((source) => passesFilters(options, source))
  if (sources.length === 0) throw new UsageError('required-target check selected no source document')
  const seen = new Set(pairs.map(pairKey))
  const result = [...pairs]
  for (const source of sources) {
    for (const target of options.requiredTargets) {
      const paths = pairPaths(source, target)
      const key = pairKey(paths)
      if (seen.has(key)) continue
      seen.add(key)
      result.push(paths)
    }
  }
  return result.sort(
    (left, right) => left.source.localeCompare(right.source) || left.target.code.localeCompare(right.target.code),
  )
}

function namedPairAbsent(options: Options, paths: PairPaths): boolean {
  return (
    readRepositoryFile(options.root, paths.source) === undefined &&
    readRepositoryFile(options.root, paths.counterpart) === undefined &&
    readRepositoryFile(options.root, paths.record) === undefined
  )
}

function verbList(options: Options): number {
  const corpus = corpusOf(options)
  const pairs = addRequiredTargets(
    options,
    corpus,
    options.pairs.length > 0 ? selected(options, corpus) : discoveredPairs(options, corpus),
  )
  if (options.pairs.length > 0 && pairs.length === 0) {
    for (const argument of options.pairs) {
      const found = selectPairs(argument, corpus.declared, options.restrict, (source) => corpus.existingTargets(source))
      if (found.length > 0) continue
      console.error('translate-pair: ' + emptySelectionDiagnostic(corpus, argument, 'list'))
    }
  }
  const counts = { ok: 0, 'out-of-sync': 0, missing: 0 } as Record<string, number>
  for (const paths of pairs) {
    const check = checkPair(corpus, paths)
    counts[check.state] = (counts[check.state] ?? 0) + 1
    console.log(check.state.padEnd(12) + ' ' + paths.source + ' [' + paths.target.code + ']')
  }
  console.log(
    'translate-pair: ' +
      String(counts.ok ?? 0) +
      ' ok, ' +
      String(counts['out-of-sync'] ?? 0) +
      ' out-of-sync, ' +
      String(counts.missing ?? 0) +
      ' missing',
  )
  return 0
}

function verbCheck(options: Options): number {
  const corpus = corpusOf(options)
  if (options.pairs.length > 0) assertNamedSelections(options, corpus, 'check')
  const pairs = addRequiredTargets(
    options,
    corpus,
    options.pairs.length > 0 ? selected(options, corpus) : discoveredPairs(options, corpus),
  )
  if (options.pairs.length > 0) {
    for (const paths of pairs) {
      if (namedPairAbsent(options, paths))
        throw new UsageError(paths.source + ' [' + paths.target.code + '] names no pair on disk')
    }
  }
  if (pairs.length === 0) {
    throw new UsageError('check selected no existing pair; nothing to check is not a green check')
  }
  const problems: string[] = []
  for (const paths of pairs) {
    problems.push(...checkPair(corpus, paths).errors)
  }
  if (problems.length > 0) {
    console.error('translate-pair: pairing rules violated:')
    for (const problem of problems) console.error('  ' + problem)
    return 1
  }
  console.log('translate-pair: ' + String(pairs.length) + ' pair(s) consistent.')
  return 0
}

function verbWrite(options: Options): number {
  if (options.pairs.length === 0 && !options.all) {
    throw new UsageError('write requires the pair(s) you confirmed, or --all to re-record existing pairs')
  }
  if (options.pairs.length > 0 && options.all) throw new UsageError('write takes either named pairs or --all, not both')
  const corpus = corpusOf(options)
  if (options.pairs.length > 0) assertNamedSelections(options, corpus, 'write')
  const candidates = options.pairs.length > 0 ? selected(options, corpus) : discoveredPairs(options, corpus)
  const groups = new Map<string, PairPaths[]>()
  for (const paths of candidates) {
    const group = groups.get(paths.source) ?? []
    group.push(paths)
    groups.set(paths.source, group)
  }
  const results: { source: string; record?: string; remove?: boolean }[] = []
  for (const [source, group] of groups) {
    const sourceText = readRepositoryFile(options.root, source)
    if (sourceText === undefined) {
      if (options.pairs.length > 0) throw new UsageError('cannot record ' + source + ': missing ' + source)
      continue
    }
    const recordText = readRepositoryFile(options.root, recordPath(source))
    let parsed = recordText === undefined ? undefined : parseTranslationPairingRecord(recordText)
    if (recordText !== undefined && parsed === undefined) {
      if (options.pairs.length > 0) {
        throw new UsageError(recordPath(source) + ': malformed consistency record; cannot update it')
      }
      parsed = undefined
    }
    if (
      parsed !== undefined &&
      options.sourceLanguage !== undefined &&
      parsed.sourceCode !== options.sourceLanguage.code
    ) {
      throw new UsageError(
        recordPath(source) +
          ': record source language is ' +
          JSON.stringify(parsed.sourceCode) +
          ', not ' +
          JSON.stringify(options.sourceLanguage.code),
      )
    }
    const sourceCode = parsed?.sourceCode ?? options.sourceLanguage?.code ?? DEFAULT_SOURCE_LANGUAGE.code
    for (const paths of group) {
      if (paths.target.code === sourceCode) {
        throw new UsageError(sourceTargetMessage(options, source, paths.target.code, sourceCode))
      }
    }
    let record = parsed
    if (options.all && parsed !== undefined) {
      const present = new Set<string>()
      for (const paths of group) if (corpus.fileExists(paths.counterpart)) present.add(paths.target.code)
      for (const targetCode of new Set([...parsed.entries.values()].flatMap((targets) => [...targets.keys()]))) {
        if (present.has(targetCode)) continue
        record = record === undefined ? undefined : dropTranslationTarget(record, targetCode)
      }
    }
    let updated = false
    for (const paths of group) {
      const counterpartText = readRepositoryFile(options.root, paths.counterpart)
      if (counterpartText === undefined) {
        if (options.pairs.length > 0) {
          throw new UsageError('cannot record ' + source + ' [' + paths.target.code + ']: missing ' + paths.counterpart)
        }
        continue
      }
      const computed = computeTranslationPairingRecord(
        paths,
        maskGeneratedRegions(sourceText),
        maskGeneratedRegions(counterpartText),
        corpus.recordContext(paths.target),
      )
      record = updateTranslationPairingRecord(record, sourceCode, paths.target.code, computed)
      updated = true
    }
    if (!updated && record === undefined) {
      if (parsed !== undefined) results.push({ source, remove: true })
      continue
    }
    if (record === undefined) {
      if (options.pairs.length > 0) {
        throw new UsageError('cannot record ' + source + ': no counterpart exists for the selected target')
      }
      continue
    }
    results.push({ source, record: renderTranslationPairingRecord(source, record) })
  }
  if (results.length === 0) {
    console.error('translate-pair: nothing to record; no complete pair was named or found')
    return 1
  }
  let written = 0
  for (const result of results) {
    const path = recordPath(result.source)
    const absolute = join(options.root, path)
    if (result.remove === true) {
      rmSync(absolute, { force: true })
      console.log('translate-pair: removed ' + path)
      written += 1
      continue
    }
    mkdirSync(dirname(absolute), { recursive: true })
    writeFileSync(absolute, result.record as string)
    console.log('translate-pair: recorded ' + path)
    written += 1
  }
  console.log('translate-pair: ' + String(written) + ' record(s) written; run the check to validate the pairs.')
  return 0
}

interface LoadedPair {
  /** Source language code and display name. */
  source: Language
  /** Target language display name. */
  target: Language
  /** Current source and counterpart text. */
  sourceText: string
  counterpartText: string
}

function loadPair(corpus: PairCorpus, paths: PairPaths): LoadedPair | string {
  const recordText = corpus.readFile(paths.record)
  const sourceText = corpus.readFile(paths.source)
  const counterpartText = corpus.readFile(paths.counterpart)
  if (recordText === undefined || sourceText === undefined || counterpartText === undefined) {
    return (
      paths.source +
      ' [' +
      paths.target.code +
      ']: incomplete pair (missing ' +
      [paths.source, paths.counterpart, paths.record].filter((path) => corpus.readFile(path) === undefined).join(', ') +
      '); a new counterpart is whole-document translation work, not a minimal update'
    )
  }
  const parsed = parseTranslationPairingRecord(recordText)
  if (parsed === undefined) return paths.record + ': malformed consistency record'
  const languages = pairLanguages(paths, corpus, parsed.sourceCode)
  return { source: languages.source, target: languages.target, sourceText, counterpartText }
}

async function verbBrief(options: Options): Promise<number> {
  const corpus = corpusOf(options)
  if (options.pairs.length > 0) assertNamedSelections(options, corpus, 'brief')
  const pairs = options.pairs.length > 0 ? selected(options, corpus) : discoveredPairs(options, corpus)
  if (pairs.length === 0) {
    throw new UsageError('brief selected no existing pair; nothing to brief is not a green brief')
  }
  const plans: { plan: BriefPlan; terminology: string }[] = []
  const drifts: string[] = []
  const skipped: string[] = []
  for (const paths of pairs) {
    const drift = regionDrift(corpus, paths)
    if (drift !== undefined) drifts.push(drift)
    const loaded = loadPair(corpus, paths)
    if (typeof loaded === 'string') {
      if (options.pairs.length > 0) throw new UsageError(loaded)
      skipped.push(loaded)
      continue
    }
    const recordText = corpus.readFile(paths.record) as string
    const state = await loadPairState(corpus, paths, recordText, loaded.sourceText, loaded.counterpartText)
    if (typeof state === 'string') {
      if (options.pairs.length > 0) throw new UsageError(state)
      skipped.push(state)
      continue
    }
    if (!state.sourceDrifted && !state.counterpartDrifted) {
      if (options.pairs.length > 0)
        throw new UsageError(
          paths.source + ' [' + paths.target.code + ']: pair is consistent with its record - nothing to brief',
        )
      continue
    }
    const terminology = readTerminology(options, loaded.target)
    for (const plan of await planBriefing({
      corpus,
      paths,
      state,
      sourceCurrent: loaded.sourceText,
      counterpartCurrent: loaded.counterpartText,
      terminology,
      sourceLanguage: loaded.source,
    }))
      plans.push({ plan, terminology })
  }
  if (drifts.length > 0) throw new UsageError(drifts.join('; ') + '; a brief cannot reconcile a generated region')
  const reportSkipped = (): void => {
    for (const reason of skipped) console.error('translate-pair: ' + reason)
    console.error(
      'translate-pair: ' + String(skipped.length) + ' pair(s) could not be briefed; nothing was assumed consistent.',
    )
  }
  if (skipped.length > 0 && options.apply) {
    reportSkipped()
    console.error('translate-pair: --apply wrote nothing because a pair could not be briefed.')
    return 2
  }
  if (options.apply) {
    const prose = plans.filter(
      (entry) => entry.plan.scope.kind !== 'mechanical' || entry.plan.mechanicalResult === undefined,
    )
    if (prose.length > 0) {
      const names = prose.map((entry) => entry.plan.paths.source + ' [' + entry.plan.paths.target.code + ']').join(', ')
      throw new UsageError(
        '--apply needs a code-fence-only change, but ' +
          names +
          ' has prose changes; run the briefing without --apply and translate the prose',
      )
    }
  }
  if (plans.length === 0) {
    if (skipped.length > 0) {
      reportSkipped()
      return 2
    }
    console.log('translate-pair: every recorded pair matches its consistency record; nothing to brief.')
    return 0
  }
  if (options.apply) {
    const violations = plans.flatMap((entry) =>
      mechanicalUpdateErrors(corpus, entry.plan).map((error) => entry.plan.counterpartPath + ': ' + error),
    )
    if (violations.length > 0) {
      console.error(
        'translate-pair: the computed mechanical update would violate the pair structure; nothing was written:',
      )
      for (const violation of violations) console.error('  ' + violation)
      return 1
    }
    for (const entry of plans) writeBrief(corpus, entry.plan)
  }
  console.log(plans.map((entry) => renderBrief(entry.plan, entry.terminology)).join('\n\n---\n\n'))
  if (options.apply)
    console.error(
      'translate-pair: ' +
        String(plans.length) +
        ' mechanical update(s) applied and structure-validated; record the pairs after review.',
    )
  if (skipped.length > 0) {
    reportSkipped()
    return 2
  }
  return 0
}

function verbInit(options: Options): number {
  const targets = options.restrict ?? options.targets
  if (targets.length !== 1) throw new UsageError('init takes exactly one target (--target <lang>[=<display>])')
  const target = targets[0] as Language
  const path = terminologyPath(options, target)
  if (readRepositoryFile(options.root, path) !== undefined) {
    console.log('translate-pair: ' + path + ' already exists; the template was not written')
    return 0
  }
  const template = [
    '# Terminology',
    '',
    'This table binds every ' + DEFAULT_SOURCE_LANGUAGE.name + '-' + target.name + ' pair the project keeps.',
    'Columns: the source term, its ' + target.name + ' rendering, the first-occurrence form (optional),',
    'renderings that must not be used, and a note. The briefing matches by column position.',
    '',
    '| ' + DEFAULT_SOURCE_LANGUAGE.name + ' | ' + target.name + ' | First occurrence | Forbidden renderings | Note |',
    '|---|---|---|---|---|',
    '',
  ].join('\n')
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, template)
  console.log('translate-pair: wrote ' + path)
  return 0
}

function readBody(spec: string): string {
  if (spec === '-') return readFileSync(0, 'utf8')
  const content = readFileSync(isAbsolute(spec) ? spec : join(process.cwd(), spec), 'utf8')
  return content.endsWith('\n') ? content.slice(0, -1) : content
}

function verbRegion(options: Options): number {
  try {
    const slug = options.regionSlug as string
    const body = readBody(options.regionBody as string)
    if (options.regionAction === 'render') {
      process.stdout.write(renderGeneratedRegion(slug, body) + '\n')
      return 0
    }
    const file = options.regionFile as string
    const absolute = isAbsolute(file) ? file : join(options.root, file)
    const content = readFileSync(absolute, 'utf8')
    const next = spliceGeneratedRegion(content, slug, body)
    writeFileSync(absolute, next)
    console.log('translate-pair: spliced region ' + JSON.stringify(slug) + ' in ' + file)
    return 0
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error))
  }
}

/** Print one usage diagnostic and the help hint, then exit 2. */
function usageError(message: string): void {
  console.error('translate-pair: ' + message)
  console.error('run "translate-pair --help" for usage')
  process.exitCode = 2
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2)
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(USAGE)
    return
  }
  let parsed: { verb: string; options: Options }
  try {
    parsed = parseOptions(argv)
  } catch (error) {
    if (error instanceof UsageError) {
      usageError(error.message)
      return
    }
    throw error
  }
  let code: number
  switch (parsed.verb) {
    case 'list':
      code = verbList(parsed.options)
      break
    case 'check':
      code = verbCheck(parsed.options)
      break
    case 'write':
      code = verbWrite(parsed.options)
      break
    case 'brief':
      code = await verbBrief(parsed.options)
      break
    case 'init':
      code = verbInit(parsed.options)
      break
    case 'region':
      code = verbRegion(parsed.options)
      break
    default:
      usageError('unknown verb: ' + parsed.verb)
      return
  }
  process.exitCode = code
}

try {
  await main()
} catch (error) {
  if (error instanceof UsageError) {
    console.error('translate-pair: ' + error.message)
    process.exitCode = 2
  } else if (error instanceof CommandTimeoutError) {
    console.error('translate-pair: ' + JSON.stringify(commandTimeoutEnvelope(error)))
    process.exitCode = 1
  } else if (error instanceof CommandTerminationError) {
    console.error('translate-pair: ' + JSON.stringify(commandTerminationEnvelope(error)))
    process.exitCode = 1
  } else {
    console.error('translate-pair: ' + (error instanceof Error ? error.message : String(error)))
    process.exitCode = 1
  }
}
