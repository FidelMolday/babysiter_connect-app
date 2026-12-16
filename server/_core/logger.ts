import fs from "fs";
import path from "path";
import { inspect } from "util";

const LOG_PATH = process.env.LOG_PATH || "/tmp/babysitter-connect-server.log";

// Ensure log directory exists
const logDir = path.dirname(LOG_PATH);
if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir, { recursive: true });
}

// Simple logger that writes to file
export function logToFile(message: string) {
  const timestamp = new Date().toISOString();
  const logMessage = `[${timestamp}] ${message}\n`;

  try {
    fs.appendFileSync(LOG_PATH, logMessage);
  } catch (err) {
    console.error("Failed to write to log file:", err);
  }
}

// Override console.log to also write to file
const originalConsoleLog = console.log;
const originalConsoleError = console.error;
const originalConsoleWarn = console.warn;

function serialize(a: unknown): string {
  if (typeof a === "object" && a !== null) {
    return inspect(a, { depth: 5, colors: false });
  }
  return String(a);
}

console.log = (...args: any[]) => {
  originalConsoleLog(...args);
  logToFile(args.map(serialize).join(" "));
};

console.error = (...args: any[]) => {
  originalConsoleError(...args);
  logToFile(`[ERROR] ${args.map(serialize).join(" ")}`);
};

console.warn = (...args: any[]) => {
  originalConsoleWarn(...args);
  logToFile(`[WARN] ${args.map(serialize).join(" ")}`);
};

export default LOG_PATH;
