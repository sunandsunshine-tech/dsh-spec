function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

export function progressMarkup({ label, completed, total }) {
  const determinate = Number.isFinite(completed) && Number.isFinite(total) && total > 0
  const value = determinate ? Math.min(completed, total) : undefined
  const valueAttributes = determinate
    ? `aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${value}"`
    : 'aria-valuetext="Working"'

  return [
    '<div',
    ' class="project-progress"',
    ' role="progressbar"',
    ` aria-label="${escapeHtml(label)}"`,
    ` data-mode="${determinate ? 'determinate' : 'indeterminate'}"`,
    ` ${valueAttributes}`,
    '></div>',
  ].join('')
}
