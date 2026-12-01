import crypto from "node:crypto";
import { Router } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../db.js";
import { HttpError, badRequest, conflict, notFound } from "../lib/errors.js";
import { idParam, money, paged, pagination } from "../lib/http.js";
import { authenticate, currentUser, requireRole } from "../middleware/auth.js";

export const shopRouter = Router();

const doshaEnum = z.enum(["VATA", "PITTA", "KAPHA"]);

type ProductRow = Prisma.ProductGetPayload<{ include: { category: true } }>;
const serializeProduct = (p: ProductRow) => ({
  id: p.id,
  name: p.name,
  description: p.description,
  price: money(p.price),
  stock: p.stock,
  imageUrl: p.imageUrl,
  doshas: p.doshas,
  ailments: p.ailments,
  isActive: p.isActive,
  category: { id: p.category.id, name: p.category.name },
  createdAt: p.createdAt,
});

/* ---------- catalogue (FR19) ---------- */

shopRouter.get("/categories", async (_req, res) => {
  const cats = await prisma.productCategory.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { products: { where: { isActive: true } } } } },
  });
  res.json(cats.map((c) => ({ id: c.id, name: c.name, productCount: c._count.products })));
});

shopRouter.get("/products", async (req, res) => {
  const { page, pageSize, categoryId, q, dosha, sort } = pagination
    .extend({
      categoryId: z.coerce.number().int().positive().optional(),
      q: z.string().trim().max(60).optional(),
      dosha: doshaEnum.optional(),
      sort: z.enum(["newest", "price_asc", "price_desc", "name"]).default("newest"),
    })
    .parse(req.query);
  const where: Prisma.ProductWhereInput = {
    isActive: true,
    categoryId,
    doshas: dosha ? { has: dosha } : undefined,
    OR: q
      ? [
          { name: { contains: q, mode: "insensitive" } },
          { description: { contains: q, mode: "insensitive" } },
          { ailments: { has: q.toLowerCase() } },
        ]
      : undefined,
  };
  const orderBy: Prisma.ProductOrderByWithRelationInput =
    sort === "price_asc" ? { price: "asc" } : sort === "price_desc" ? { price: "desc" } : sort === "name" ? { name: "asc" } : { createdAt: "desc" };
  const [items, total] = await Promise.all([
    prisma.product.findMany({ where, orderBy, include: { category: true }, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.product.count({ where }),
  ]);
  res.json(paged(items.map(serializeProduct), total, page, pageSize));
});

shopRouter.get("/products/:id", async (req, res) => {
  const p = await prisma.product.findFirst({ where: { id: idParam(req), isActive: true }, include: { category: true } });
  if (!p) throw notFound("Product");
  res.json(serializeProduct(p));
});

/* ---------- admin catalogue management (FR21) ---------- */

const productSchema = z.object({
  name: z.string().trim().min(2).max(255),
  description: z.string().trim().min(2).max(5000),
  price: z.number().positive().max(1_000_000),
  stock: z.number().int().min(0).max(1_000_000),
  categoryId: z.number().int().positive(),
  imageUrl: z.url().nullable().optional(),
  doshas: z.array(doshaEnum).default([]),
  ailments: z.array(z.string().trim().toLowerCase().min(2).max(40)).max(20).default([]),
  isActive: z.boolean().default(true),
});

shopRouter.get("/admin/products", authenticate, requireRole("ADMIN"), async (_req, res) => {
  const items = await prisma.product.findMany({ include: { category: true }, orderBy: { name: "asc" } });
  res.json(items.map(serializeProduct));
});

shopRouter.post("/products", authenticate, requireRole("ADMIN"), async (req, res) => {
  const data = productSchema.parse(req.body);
  const p = await prisma.product.create({ data, include: { category: true } });
  res.status(201).json(serializeProduct(p));
});

shopRouter.put("/products/:id", authenticate, requireRole("ADMIN"), async (req, res) => {
  const data = productSchema.partial().parse(req.body);
  const p = await prisma.product.update({ where: { id: idParam(req) }, data, include: { category: true } });
  res.json(serializeProduct(p));
});

/** Adjust stock by a delta (restock or write-off). */
shopRouter.patch("/products/:id/stock", authenticate, requireRole("ADMIN"), async (req, res) => {
  const { delta } = z.object({ delta: z.number().int().refine((d) => d !== 0) }).parse(req.body);
  const id = idParam(req);
  const updated = await prisma.product.updateMany({ where: { id, stock: { gte: Math.max(0, -delta) } }, data: { stock: { increment: delta } } });
  if (!updated.count) throw badRequest("Stock can't go below zero");
  const p = await prisma.product.findUniqueOrThrow({ where: { id }, include: { category: true } });
  res.json(serializeProduct(p));
});

/** Products that were ordered are kept for order history, so delete = deactivate. */
shopRouter.delete("/products/:id", authenticate, requireRole("ADMIN"), async (req, res) => {
  await prisma.product.update({ where: { id: idParam(req) }, data: { isActive: false } });
  res.status(204).end();
});

shopRouter.post("/categories", authenticate, requireRole("ADMIN"), async (req, res) => {
  const { name } = z.object({ name: z.string().trim().min(2).max(100) }).parse(req.body);
  res.status(201).json(await prisma.productCategory.create({ data: { name } }));
});

shopRouter.put("/categories/:id", authenticate, requireRole("ADMIN"), async (req, res) => {
  const { name } = z.object({ name: z.string().trim().min(2).max(100) }).parse(req.body);
  res.json(await prisma.productCategory.update({ where: { id: idParam(req) }, data: { name } }));
});

shopRouter.delete("/categories/:id", authenticate, requireRole("ADMIN"), async (req, res) => {
  const id = idParam(req);
  if (await prisma.product.count({ where: { categoryId: id } })) throw conflict("Move or remove this category's products first");
  await prisma.productCategory.delete({ where: { id } });
  res.status(204).end();
});

/* ---------- cart (FR20) ---------- */

const cartRouter = Router();
cartRouter.use(authenticate, requireRole("PATIENT"));

async function cartView(userId: number) {
  const items = await prisma.cartItem.findMany({
    where: { userId },
    include: { product: { include: { category: true } } },
    orderBy: { addedAt: "asc" },
  });
  const lines = items.map((i) => ({
    productId: i.productId,
    quantity: i.quantity,
    product: serializeProduct(i.product),
    lineTotal: money(Number(i.product.price) * i.quantity),
    available: i.product.isActive && i.product.stock >= i.quantity,
  }));
  return { items: lines, subtotal: money(lines.reduce((s, l) => s + l.lineTotal, 0)), count: lines.reduce((s, l) => s + l.quantity, 0) };
}

cartRouter.get("/", async (req, res) => {
  res.json(await cartView(currentUser(req).sub));
});

cartRouter.post("/", async (req, res) => {
  const userId = currentUser(req).sub;
  const { productId, quantity } = z.object({ productId: z.number().int().positive(), quantity: z.number().int().min(1).max(20).default(1) }).parse(req.body);
  const product = await prisma.product.findFirst({ where: { id: productId, isActive: true } });
  if (!product) throw notFound("Product");
  const existing = await prisma.cartItem.findUnique({ where: { userId_productId: { userId, productId } } });
  const next = Math.min(20, (existing?.quantity ?? 0) + quantity);
  if (next > product.stock) throw badRequest(`Only ${product.stock} left in stock`);
  await prisma.cartItem.upsert({
    where: { userId_productId: { userId, productId } },
    create: { userId, productId, quantity: next },
    update: { quantity: next },
  });
  res.status(201).json(await cartView(userId));
});

cartRouter.patch("/:productId", async (req, res) => {
  const userId = currentUser(req).sub;
  const productId = idParam(req, "productId");
  const { quantity } = z.object({ quantity: z.number().int().min(1).max(20) }).parse(req.body);
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (product && quantity > product.stock) throw badRequest(`Only ${product.stock} left in stock`);
  await prisma.cartItem.update({ where: { userId_productId: { userId, productId } }, data: { quantity } });
  res.json(await cartView(userId));
});

cartRouter.delete("/:productId", async (req, res) => {
  const userId = currentUser(req).sub;
  await prisma.cartItem.deleteMany({ where: { userId, productId: idParam(req, "productId") } });
  res.json(await cartView(userId));
});

/* ---------- orders (FR20, FR22, FR23) ---------- */

const ordersRouter = Router();
ordersRouter.use(authenticate);

const orderInclude = {
  items: { include: { product: { select: { id: true, name: true, imageUrl: true } } } },
  user: { select: { firstName: true, lastName: true, email: true } },
} satisfies Prisma.OrderInclude;
type OrderRow = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

const serializeOrder = (o: OrderRow) => ({
  id: o.id,
  status: o.status,
  totalAmount: money(o.totalAmount),
  shippingAddress: o.shippingAddress,
  paymentRef: o.paymentRef,
  trackingNumber: o.trackingNumber,
  createdAt: o.createdAt,
  updatedAt: o.updatedAt,
  customer: { name: `${o.user.firstName} ${o.user.lastName}`, email: o.user.email },
  items: o.items.map((i) => ({
    productId: i.productId,
    name: i.product.name,
    imageUrl: i.product.imageUrl,
    quantity: i.quantity,
    priceAtOrder: money(i.priceAtOrder),
    lineTotal: money(Number(i.priceAtOrder) * i.quantity),
  })),
});

async function loadOrder(req: Parameters<typeof currentUser>[0], id: number) {
  const me = currentUser(req);
  const o = await prisma.order.findUnique({ where: { id }, include: orderInclude });
  if (!o || (me.role !== "ADMIN" && o.userId !== me.sub)) throw notFound("Order");
  return o;
}

/** Turn the cart into a PENDING order. Stock is reserved atomically; the cart is cleared. */
ordersRouter.post("/checkout", requireRole("PATIENT"), async (req, res) => {
  const userId = currentUser(req).sub;
  const { shippingAddress } = z.object({ shippingAddress: z.string().trim().min(10).max(500) }).parse(req.body);
  const order = await prisma.$transaction(async (tx) => {
    const cart = await tx.cartItem.findMany({ where: { userId }, include: { product: true } });
    if (!cart.length) throw badRequest("Your cart is empty");
    for (const line of cart) {
      if (!line.product.isActive) throw badRequest(`${line.product.name} is no longer available`);
      // Conditional decrement guards against overselling under concurrency.
      const r = await tx.product.updateMany({
        where: { id: line.productId, stock: { gte: line.quantity } },
        data: { stock: { decrement: line.quantity } },
      });
      if (!r.count) throw conflict(`Only ${line.product.stock} of ${line.product.name} left in stock`);
    }
    const total = cart.reduce((s, l) => s.add(new Prisma.Decimal(l.product.price).mul(l.quantity)), new Prisma.Decimal(0));
    const created = await tx.order.create({
      data: {
        userId,
        shippingAddress,
        totalAmount: total,
        items: { create: cart.map((l) => ({ productId: l.productId, quantity: l.quantity, priceAtOrder: l.product.price })) },
      },
      include: orderInclude,
    });
    await tx.cartItem.deleteMany({ where: { userId } });
    return created;
  });
  res.status(201).json(serializeOrder(order));
});

/**
 * Simulated payment gateway. In production this is where Razorpay/Stripe would
 * create a payment intent and a webhook would confirm it.
 */
ordersRouter.post("/:id/pay", requireRole("PATIENT"), async (req, res) => {
  const order = await loadOrder(req, idParam(req));
  const { method, simulateFailure } = z
    .object({ method: z.enum(["UPI", "CARD", "NETBANKING", "COD"]), simulateFailure: z.boolean().default(false) })
    .parse(req.body);
  if (order.status !== "PENDING") throw badRequest("This order is not awaiting payment");
  if (simulateFailure) throw new HttpError(402, "Payment was declined. Please try another method.");
  const updated = await prisma.order.update({
    where: { id: order.id },
    data: { status: "PAID", paymentRef: `${method}-${crypto.randomBytes(6).toString("hex").toUpperCase()}` },
    include: orderInclude,
  });
  res.json(serializeOrder(updated));
});

ordersRouter.post("/:id/cancel", requireRole("PATIENT", "ADMIN"), async (req, res) => {
  const order = await loadOrder(req, idParam(req));
  if (!["PENDING", "PAID"].includes(order.status)) throw badRequest("Shipped orders can't be cancelled");
  const updated = await prisma.$transaction(async (tx) => {
    for (const i of order.items) await tx.product.update({ where: { id: i.productId }, data: { stock: { increment: i.quantity } } });
    return tx.order.update({ where: { id: order.id }, data: { status: "CANCELLED" }, include: orderInclude });
  });
  res.json(serializeOrder(updated));
});

ordersRouter.get("/", async (req, res) => {
  const me = currentUser(req);
  const { status, page, pageSize } = pagination
    .extend({ status: z.enum(["PENDING", "PAID", "SHIPPED", "DELIVERED", "CANCELLED"]).optional() })
    .parse(req.query);
  const where: Prisma.OrderWhereInput = { status, userId: me.role === "ADMIN" ? undefined : me.sub };
  const [items, total] = await Promise.all([
    prisma.order.findMany({ where, include: orderInclude, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.order.count({ where }),
  ]);
  res.json(paged(items.map(serializeOrder), total, page, pageSize));
});

ordersRouter.get("/:id", async (req, res) => {
  res.json(serializeOrder(await loadOrder(req, idParam(req))));
});

/** FR22: admin moves an order through fulfilment and adds tracking. */
const NEXT: Record<string, string[]> = { PENDING: ["PAID", "CANCELLED"], PAID: ["SHIPPED", "CANCELLED"], SHIPPED: ["DELIVERED"], DELIVERED: [], CANCELLED: [] };
ordersRouter.patch("/:id/status", requireRole("ADMIN"), async (req, res) => {
  const order = await loadOrder(req, idParam(req));
  const { status, trackingNumber } = z
    .object({ status: z.enum(["PAID", "SHIPPED", "DELIVERED", "CANCELLED"]), trackingNumber: z.string().trim().max(80).optional() })
    .parse(req.body);
  if (!NEXT[order.status].includes(status)) throw badRequest(`Can't move an order from ${order.status} to ${status}`);
  const updated = await prisma.$transaction(async (tx) => {
    if (status === "CANCELLED") {
      for (const i of order.items) await tx.product.update({ where: { id: i.productId }, data: { stock: { increment: i.quantity } } });
    }
    return tx.order.update({ where: { id: order.id }, data: { status, trackingNumber: trackingNumber ?? order.trackingNumber }, include: orderInclude });
  });
  res.json(serializeOrder(updated));
});

export { cartRouter, ordersRouter };
