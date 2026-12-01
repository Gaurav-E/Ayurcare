import { Router } from "express";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../db.js";
import { badRequest } from "../lib/errors.js";
import { idParam, money, paged, pagination } from "../lib/http.js";
import { authenticate, currentUser, requireRole } from "../middleware/auth.js";
import { publicUser } from "./users.shared.js";

export const adminRouter = Router();
adminRouter.use(authenticate, requireRole("ADMIN"));

adminRouter.get("/stats", async (_req, res) => {
  const since = new Date(Date.now() - 30 * 86_400_000);
  const [patients, doctors, pendingDoctors, appointments, upcoming, orders, revenue, assessments, newFeedback, byDosha] = await Promise.all([
    prisma.user.count({ where: { role: "PATIENT" } }),
    prisma.user.count({ where: { role: "DOCTOR" } }),
    prisma.doctor.count({ where: { isVerified: false } }),
    prisma.appointment.count(),
    prisma.appointment.count({ where: { status: "SCHEDULED", scheduledAt: { gte: new Date() } } }),
    prisma.order.count(),
    prisma.order.aggregate({ _sum: { totalAmount: true }, where: { status: { in: ["PAID", "SHIPPED", "DELIVERED"] }, createdAt: { gte: since } } }),
    prisma.prakritiAssessment.count(),
    prisma.feedback.count({ where: { status: "NEW" } }),
    prisma.prakritiAssessment.groupBy({ by: ["prakriti"], _count: { _all: true } }),
  ]);
  res.json({
    patients,
    doctors,
    pendingDoctors,
    appointments,
    upcomingAppointments: upcoming,
    orders,
    revenue30d: money(revenue._sum.totalAmount ?? 0),
    assessments,
    newFeedback,
    prakritiBreakdown: byDosha.map((d) => ({ prakriti: d.prakriti, count: d._count._all })),
  });
});

/* ---------- users (FR4, FR5) ---------- */

adminRouter.get("/users", async (req, res) => {
  const { page, pageSize, role, q } = pagination
    .extend({ role: z.enum(["ADMIN", "DOCTOR", "PATIENT"]).optional(), q: z.string().trim().max(80).optional() })
    .parse(req.query);
  const where: Prisma.UserWhereInput = {
    role,
    OR: q
      ? [
          { firstName: { contains: q, mode: "insensitive" } },
          { lastName: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
        ]
      : undefined,
  };
  const [items, total] = await Promise.all([
    prisma.user.findMany({ where, include: { patient: true, doctor: true }, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.user.count({ where }),
  ]);
  res.json(paged(items.map(publicUser), total, page, pageSize));
});

adminRouter.patch("/users/:id", async (req, res) => {
  const id = idParam(req);
  const { isActive, isVerified } = z.object({ isActive: z.boolean().optional(), isVerified: z.boolean().optional() }).parse(req.body);
  if (id === currentUser(req).sub && isActive === false) throw badRequest("You can't deactivate your own account");
  const user = await prisma.user.update({
    where: { id },
    data: {
      isActive,
      doctor: isVerified === undefined ? undefined : { update: { isVerified } },
    },
    include: { patient: true, doctor: true },
  });
  if (isActive === false) {
    await prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
  }
  res.json(publicUser(user));
});

/* ---------- sales & delivery report (FR22) ---------- */

adminRouter.get("/reports/sales", async (req, res) => {
  const { days } = z.object({ days: z.coerce.number().int().min(1).max(365).default(30) }).parse(req.query);
  const since = new Date(Date.now() - days * 86_400_000);
  const paidStatuses = ["PAID", "SHIPPED", "DELIVERED"] as const;

  const [daily, top, byCategory, byStatus] = await Promise.all([
    prisma.$queryRaw<{ day: Date; orders: bigint; revenue: Prisma.Decimal }[]>`
      SELECT date_trunc('day', "createdAt") AS day, count(*) AS orders, coalesce(sum("totalAmount"), 0) AS revenue
      FROM orders
      WHERE "createdAt" >= ${since} AND status IN ('PAID', 'SHIPPED', 'DELIVERED')
      GROUP BY 1 ORDER BY 1`,
    prisma.$queryRaw<{ id: number; name: string; units: bigint; revenue: Prisma.Decimal }[]>`
      SELECT p.id, p.name, sum(oi.quantity) AS units, sum(oi.quantity * oi."priceAtOrder") AS revenue
      FROM order_items oi JOIN orders o ON o.id = oi."orderId" JOIN products p ON p.id = oi."productId"
      WHERE o."createdAt" >= ${since} AND o.status IN ('PAID', 'SHIPPED', 'DELIVERED')
      GROUP BY p.id, p.name ORDER BY units DESC LIMIT 10`,
    prisma.$queryRaw<{ category: string; revenue: Prisma.Decimal }[]>`
      SELECT c.name AS category, sum(oi.quantity * oi."priceAtOrder") AS revenue
      FROM order_items oi JOIN orders o ON o.id = oi."orderId" JOIN products p ON p.id = oi."productId"
      JOIN product_categories c ON c.id = p."categoryId"
      WHERE o."createdAt" >= ${since} AND o.status IN ('PAID', 'SHIPPED', 'DELIVERED')
      GROUP BY c.name ORDER BY revenue DESC`,
    prisma.order.groupBy({ by: ["status"], _count: { _all: true }, where: { createdAt: { gte: since } } }),
  ]);
  const lowStock = await prisma.product.findMany({
    where: { isActive: true, stock: { lt: 10 } },
    select: { id: true, name: true, stock: true },
    orderBy: { stock: "asc" },
  });
  const revenue = daily.reduce((s, d) => s + Number(d.revenue), 0);
  const orderCount = daily.reduce((s, d) => s + Number(d.orders), 0);
  res.json({
    days,
    paidStatuses,
    totals: { revenue: money(revenue), orders: orderCount, averageOrderValue: orderCount ? money(revenue / orderCount) : 0 },
    daily: daily.map((d) => ({ day: d.day.toISOString().slice(0, 10), orders: Number(d.orders), revenue: money(d.revenue) })),
    topProducts: top.map((t) => ({ id: t.id, name: t.name, units: Number(t.units), revenue: money(t.revenue) })),
    byCategory: byCategory.map((c) => ({ category: c.category, revenue: money(c.revenue) })),
    byStatus: byStatus.map((s) => ({ status: s.status, count: s._count._all })),
    lowStock,
  });
});
