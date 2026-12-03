export function sendTaskRequest(signal: AbortSignal): Promise<Response> {
  return fetch('/tasks', { method: 'POST', signal })
}
