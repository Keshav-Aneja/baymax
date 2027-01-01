// Windows terminates a child directly on kill("SIGTERM"). Exercise the
// compiled server's registered handler instead and let the process drain.
process.once("message", (message) => {
  if (message !== "shutdown" || !process.emit("SIGTERM", "SIGTERM")) {
    throw new Error("Expected a registered SIGTERM handler");
  }
  process.disconnect();
});
