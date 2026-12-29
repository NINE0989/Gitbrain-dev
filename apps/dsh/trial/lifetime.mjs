// The Web process owns no ports after the launcher exits, even if the console
// is closed without pressing Enter. The IPC channel belongs to this child only.
if (process.connected) process.once('disconnect', () => process.exit(0))
