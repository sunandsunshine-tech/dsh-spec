export type TaskClient = {
  signal: AbortSignal
}

export function createTaskClient(signal: AbortSignal): TaskClient {
  return { signal }
}
