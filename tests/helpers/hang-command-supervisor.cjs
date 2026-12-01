if (process.env.DSH_TEST_HANG_COMMAND_SUPERVISOR === '1') {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0)
}
