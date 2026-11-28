import { pino, type Level, type Logger } from "pino";

export function createLogger(level: Level): Logger {
  return pino({ level });
}
