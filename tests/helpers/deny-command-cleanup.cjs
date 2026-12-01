if (process.platform !== 'win32' && process.env.DSH_TEST_DENY_COMMAND_CLEANUP === '1') {
  const actualKill = process.kill.bind(process)
  process.kill = (pid, signal) => {
    if (signal === 'SIGTERM' || signal === 'SIGKILL') {
      throw Object.assign(new Error('simulated process-tree signal denial'), { code: 'EACCES' })
    }
    return actualKill(pid, signal)
  }
}
