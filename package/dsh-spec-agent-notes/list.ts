/**
 * SPDX-License-Identifier: MIT
 *
 * Adapted from the DeepSeek Harness note-gate scripts at the pinned
 * `dsh-v0.2.3-alpha.3` (`841f76d3c51966375ebed9b25512ebce4ac02079`); the skill-root
 * THIRD_PARTY_NOTICES names the upstream paths and the relation.
 */
// Read-only active notes inventory: enumerate active note paths without writing files or an index.

import { statSync } from 'node:fs'
import { join } from 'node:path'
import { CLASSES, FILENAME, LIFECYCLES, type ClassKind, type Lifecycle } from './constants.ts'
import { companionSuffixOf, validDate } from './format.ts'
import { display, isDirectory, safeReaddir, safeRealpath, type ProjectLayout, type Violation } from './guards.ts'

export interface ListResult {
  command: 'list'
  errors: Violation[]
  paths: string[]
}

export function listActiveTree(
  layout: ProjectLayout,
  root: string,
  companions: readonly string[],
  lifecycleFilters: readonly Lifecycle[],
  classFilters: readonly ClassKind[],
): ListResult {
  const projectRoot = layout.projectRoot
  const errors: Violation[] = []
  const paths: string[] = []
  const rootReal = safeRealpath(root)
  if (rootReal !== undefined) {
    if (!layout.isInsideProject(rootReal)) {
      errors.push(
        'list: the notes root resolves outside the project root (' +
          rootReal +
          '); the notes tree must live in the project checkout',
      )
      return { command: 'list', errors, paths }
    }
    if (layout.isInsideGitDirectory(rootReal)) {
      errors.push(
        'list: the notes root is inside the project Git directory (' +
          display(projectRoot, rootReal) +
          '); it must live in the project worktree',
      )
      return { command: 'list', errors, paths }
    }
  }
  if (!isDirectory(root)) {
    errors.push('list: notes root not found: ' + display(projectRoot, root) + '; run init or pass --root')
    return { command: 'list', errors, paths }
  }
  safeReaddir(root, errors, 'list: ' + display(projectRoot, root))
  if (errors.length > 0) return { command: 'list', errors, paths }
  const pathProblem = (target: string): string | undefined => {
    const real = safeRealpath(target)
    if (real === undefined) return 'unreadable entry (dangling symlink or special file)'
    if (!layout.isInsideProject(real)) return 'resolves outside the project checkout'
    if (layout.isInsideGitDirectory(real)) return "resolves inside the project's Git directory"
    return undefined
  }
  const lifecycles = LIFECYCLES.filter(
    (lifecycle) => lifecycleFilters.length === 0 || lifecycleFilters.includes(lifecycle),
  )
  const classes = CLASSES.filter((kind) => classFilters.length === 0 || classFilters.includes(kind))
  for (const lifecycle of lifecycles) {
    const lifecycleRoot = join(root, lifecycle)
    if (!isDirectory(lifecycleRoot)) continue
    const lifecycleProblem = pathProblem(lifecycleRoot)
    if (lifecycleProblem !== undefined) {
      errors.push('list: ' + display(projectRoot, lifecycleRoot) + ' — ' + lifecycleProblem)
      continue
    }
    for (const kind of classes) {
      const classRoot = join(lifecycleRoot, kind)
      if (!isDirectory(classRoot)) continue
      const classProblem = pathProblem(classRoot)
      if (classProblem !== undefined) {
        errors.push('list: ' + display(projectRoot, classRoot) + ' — ' + classProblem)
        continue
      }
      for (const entry of safeReaddir(classRoot, errors, 'list: ' + display(projectRoot, classRoot))) {
        const name = entry.name
        if (name === '.gitkeep') continue
        if (companionSuffixOf(name, companions) !== undefined) continue
        if (!name.endsWith('.md')) continue
        const entryPath = join(classRoot, name)
        let stat
        try {
          stat = statSync(entryPath)
        } catch {
          errors.push(
            'list: ' + display(projectRoot, entryPath) + ' — unreadable entry (dangling symlink or special file)',
          )
          continue
        }
        if (!stat.isFile()) {
          errors.push(
            'list: ' + display(projectRoot, entryPath) + ' — unreadable entry (dangling symlink or special file)',
          )
          continue
        }
        const entryProblem = pathProblem(entryPath)
        if (entryProblem !== undefined) {
          errors.push('list: ' + display(projectRoot, entryPath) + ' — ' + entryProblem)
          continue
        }
        const match = FILENAME.exec(name)
        if (match === null) continue
        if (!validDate(match[1] + '-' + match[2] + '-' + match[3])) continue
        paths.push(lifecycle + '/' + kind + '/' + name)
      }
    }
  }
  paths.sort((left, right) => (left < right ? -1 : left > right ? 1 : 0))
  return { command: 'list', errors, paths }
}
