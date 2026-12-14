/**
 * SPDX-License-Identifier: MIT
 *
 * Adapted from the DeepSeek Harness note-gate scripts at the pinned
 * `dsh-v0.2.3-alpha.3` (`841f76d3c51966375ebed9b25512ebce4ac02079`); the skill-root
 * THIRD_PARTY_NOTICES names the upstream paths and the relation.
 */
// The frozen archive manifest: its schema, canonical rendering, content hashes and the Git
// baseline that keeps it append-only.

import { createHash, randomBytes } from 'node:crypto'
import { renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { HASH } from './constants.ts'
import { git, type Violation } from './guards.ts'

export interface Manifest {
  version: 1
  files: Record<string, string>
}

export interface ManifestExtension {
  files: Record<string, string>
  added: string[]
  errors: Violation[]
}

export function emptyManifest(): Manifest {
  return { version: 1, files: {} }
}

export function contentHash(content: Buffer): string {
  return `sha256:${createHash('sha256').update(content).digest('hex')}`
}

export function parseManifest(content: string): Manifest {
  const value: unknown = JSON.parse(content)
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('expected a JSON object')
  const fields = Object.keys(value).sort()
  if (fields.join(',') !== 'files,version') throw new Error('expected exactly the fields `version` and `files`')
  const record = value as Record<string, unknown>
  if (record.version !== 1) throw new Error('unsupported manifest version (expected 1)')
  if (typeof record.files !== 'object' || record.files === null || Array.isArray(record.files)) {
    throw new Error('`files` must be an object')
  }
  const files: Record<string, string> = {}
  for (const [path, hash] of Object.entries(record.files as Record<string, unknown>)) {
    if (typeof hash !== 'string' || !HASH.test(hash)) throw new Error(`invalid content hash for ${path}`)
    files[path] = hash
  }
  return { version: 1, files }
}

/** Code-point path order, so the rendered manifest is deterministic across locales. */
export function comparePaths(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0
}

export function renderManifest(files: Record<string, string>): string {
  const sorted = Object.fromEntries(Object.entries(files).sort(([left], [right]) => comparePaths(left, right)))
  return `${JSON.stringify({ version: 1, files: sorted }, null, 2)}\n`
}

/**
 * Replace the manifest atomically with an exclusive temporary file in the same directory.
 * A failed write or rename removes the temporary file and leaves the previous manifest in place.
 */
export function writeManifestAtomically(manifestPath: string, rendered: string): void {
  const tempPath = join(
    dirname(manifestPath),
    '.manifest.json.' + process.pid + '.' + randomBytes(6).toString('hex') + '.tmp',
  )
  try {
    writeFileSync(tempPath, rendered, { flag: 'wx' })
    renameSync(tempPath, manifestPath)
  } catch (error) {
    try {
      rmSync(tempPath, { force: true })
    } catch {
      // Keep the original write error; cleanup is best effort.
    }
    throw error
  }
}

export function readBaseline(projectRoot: string, ref: string, manifestRepoPath: string): Manifest {
  git(projectRoot, ['cat-file', '-e', `${ref}^{commit}`])
  const entry = git(projectRoot, ['ls-tree', '--name-only', ref, '--', manifestRepoPath]).trim()
  if (entry === '') return emptyManifest()
  return parseManifest(git(projectRoot, ['show', `${ref}:${manifestRepoPath}`]))
}

export function extendManifest(manifest: Manifest, artifacts: Map<string, Buffer>): ManifestExtension {
  const errors: Violation[] = []
  const files = { ...manifest.files }
  for (const [path, expected] of Object.entries(manifest.files)) {
    const content = artifacts.get(path)
    if (content === undefined) errors.push(`archive: ${path} — sealed artifact is missing`)
    else if (contentHash(content) !== expected) errors.push(`archive: ${path} — sealed content hash changed`)
  }
  const added: string[] = []
  for (const path of [...artifacts.keys()].sort(comparePaths)) {
    if (files[path] !== undefined) continue
    const content = artifacts.get(path)
    if (content === undefined) continue
    files[path] = contentHash(content)
    added.push(path)
  }
  return { files, added, errors }
}
