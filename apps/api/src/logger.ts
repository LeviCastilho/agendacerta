type Level = "info" | "error";

function write(level: Level, message: string, data?: Record<string, unknown>): void {
  const extra = data ? ` ${JSON.stringify(data)}` : "";
  console[level](`${new Date().toISOString()} ${level.toUpperCase()} ${message}${extra}`);
}

export const logger = {
  info: (message: string, data?: Record<string, unknown>) => write("info", message, data),
  error: (message: string, data?: Record<string, unknown>) => write("error", message, data),
};
