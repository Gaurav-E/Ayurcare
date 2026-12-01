import type { Request } from "express";
import { z } from "zod";
import { badRequest } from "./errors.js";

export const idParam = (req: Request, name = "id"): number => {
  const id = Number(req.params[name]);
  if (!Number.isInteger(id) || id <= 0) throw badRequest(`Invalid ${name}`);
  return id;
};

export const pagination = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const paged = <T>(items: T[], total: number, page: number, pageSize: number) => ({
  items,
  total,
  page,
  pageSize,
  totalPages: Math.max(1, Math.ceil(total / pageSize)),
});

/** Decimal-safe money helper: Prisma Decimals and strings -> number with 2dp. */
export const money = (v: unknown) => Math.round(Number(v) * 100) / 100;
