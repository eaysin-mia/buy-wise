import "server-only"

type LogLevel = "debug" | "info" | "warn" | "error"

function writeLog(
  level: LogLevel,
  message: string,
  meta?: Record<string, unknown>
) {
  const payload = {
    level,
    message,
    timestamp: new Date().toISOString(),
    ...(meta ? { meta } : {}),
  }

  if (level === "error") {
    console.error(JSON.stringify(payload))
    return
  }

  if (level === "warn") {
    console.warn(JSON.stringify(payload))
    return
  }

  if (level === "debug" && process.env.NODE_ENV === "production") {
    return
  }

  console.info(JSON.stringify(payload))
}

export const logger = {
  debug: (message: string, meta?: Record<string, unknown>) =>
    writeLog("debug", message, meta),
  info: (message: string, meta?: Record<string, unknown>) =>
    writeLog("info", message, meta),
  warn: (message: string, meta?: Record<string, unknown>) =>
    writeLog("warn", message, meta),
  error: (message: string, meta?: Record<string, unknown>) =>
    writeLog("error", message, meta),
}
