import pino from "pino";
import { isTest } from "../config.js";

export const logger = pino({ level: isTest ? "silent" : process.env.LOG_LEVEL ?? "info" });
