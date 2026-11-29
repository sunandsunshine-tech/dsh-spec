import { progressMarkup } from './Progress.js'

export function importProgress({ completed, total }) {
  return progressMarkup({ label: 'Import records', completed, total })
}

export function publishProgress(elapsedMs) {
  return progressMarkup({
    label: 'Publish bundle',
    completed: Math.min(92, Math.floor(elapsedMs / 200)),
    total: 100,
  })
}
