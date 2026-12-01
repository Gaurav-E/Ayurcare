import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db.js";
import { api, makeUser, resetDb } from "./helpers.js";

beforeEach(resetDb);

async function catalogue() {
  const admin = await makeUser("ADMIN");
  const cat = await api().post("/api/shop/categories").set(admin.auth).send({ name: "Churna" });
  const p = await api()
    .post("/api/shop/products")
    .set(admin.auth)
    .send({ name: "Triphala", description: "Digestive", price: 180, stock: 3, categoryId: cat.body.id, doshas: ["VATA"], ailments: ["constipation"] });
  expect(p.status).toBe(201);
  return { admin, product: p.body };
}

describe("shop", () => {
  it("browses, carts, checks out, pays and ships an order (FR19-23, TC7, TC9, TC10)", async () => {
    const { admin, product } = await catalogue();
    const pat = await makeUser("PATIENT");

    const list = await api().get("/api/shop/products?dosha=VATA");
    expect(list.body.total).toBe(1);

    expect((await api().post("/api/cart").set(pat.auth).send({ productId: product.id, quantity: 5 })).status).toBe(400);
    const cart = await api().post("/api/cart").set(pat.auth).send({ productId: product.id, quantity: 2 });
    expect(cart.body.subtotal).toBe(360);

    const order = await api().post("/api/orders/checkout").set(pat.auth).send({ shippingAddress: "12 MG Road, Surat, Gujarat" });
    expect(order.status).toBe(201);
    expect(order.body.totalAmount).toBe(360);
    expect((await prisma.product.findUnique({ where: { id: product.id } }))!.stock).toBe(1);
    expect((await api().get("/api/cart").set(pat.auth)).body.count).toBe(0);

    expect((await api().post(`/api/orders/${order.body.id}/pay`).set(pat.auth).send({ method: "UPI", simulateFailure: true })).status).toBe(402);
    const paid = await api().post(`/api/orders/${order.body.id}/pay`).set(pat.auth).send({ method: "UPI" });
    expect(paid.body.status).toBe("PAID");

    expect((await api().patch(`/api/orders/${order.body.id}/status`).set(admin.auth).send({ status: "DELIVERED" })).status).toBe(400);
    const shipped = await api().patch(`/api/orders/${order.body.id}/status`).set(admin.auth).send({ status: "SHIPPED", trackingNumber: "IN123" });
    expect(shipped.body.trackingNumber).toBe("IN123");

    const history = await api().get("/api/orders").set(pat.auth);
    expect(history.body.items[0].status).toBe("SHIPPED");

    const restock = await api().patch(`/api/shop/products/${product.id}/stock`).set(admin.auth).send({ delta: 10 });
    expect(restock.body.stock).toBe(11);

    const report = await api().get("/api/admin/reports/sales?days=7").set(admin.auth);
    expect(report.body.totals.revenue).toBe(360);
    expect(report.body.topProducts[0].units).toBe(2);
  });

  it("restocks when an order is cancelled", async () => {
    const { product } = await catalogue();
    const pat = await makeUser("PATIENT");
    await api().post("/api/cart").set(pat.auth).send({ productId: product.id, quantity: 3 });
    const order = await api().post("/api/orders/checkout").set(pat.auth).send({ shippingAddress: "12 MG Road, Surat, Gujarat" });
    await api().post(`/api/orders/${order.body.id}/cancel`).set(pat.auth);
    expect((await prisma.product.findUnique({ where: { id: product.id } }))!.stock).toBe(3);
  });

  it("never oversells under concurrent checkouts", async () => {
    const { product } = await catalogue(); // stock 3
    const buyers = await Promise.all([makeUser("PATIENT"), makeUser("PATIENT")]);
    for (const b of buyers) await api().post("/api/cart").set(b.auth).send({ productId: product.id, quantity: 2 });
    const results = await Promise.all(
      buyers.map((b) => api().post("/api/orders/checkout").set(b.auth).send({ shippingAddress: "12 MG Road, Surat, Gujarat" })),
    );
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await prisma.product.findUnique({ where: { id: product.id } }))!.stock).toBe(1);
  });
});

describe("community & feedback", () => {
  it("posts, comments, likes and moderates (FR24-26)", async () => {
    const pat = await makeUser("PATIENT");
    const doc = await makeUser("DOCTOR");
    const admin = await makeUser("ADMIN");
    const post = await api().post("/api/forum").set(pat.auth).send({ title: "Pitta breakfast ideas", body: "What do you eat in summer?", tags: ["Pitta"] });
    expect(post.status).toBe(201);
    await api().post(`/api/forum/${post.body.id}/comments`).set(doc.auth).send({ body: "Try melon." });
    const like = await api().post(`/api/forum/${post.body.id}/like`).set(doc.auth);
    expect(like.body).toEqual({ liked: true, likeCount: 1 });

    const view = await api().get(`/api/forum/${post.body.id}`).set(doc.auth);
    expect(view.body.likedByMe).toBe(true);
    expect(view.body.comments[0].author.name).toMatch(/^Dr\./);

    await api().patch(`/api/forum/${post.body.id}/moderate`).set(admin.auth).send({ isHidden: true });
    expect((await api().get(`/api/forum/${post.body.id}`)).status).toBe(404);
  });

  it("doctors publish articles (FR27, FR28); patients can't", async () => {
    const doc = await makeUser("DOCTOR");
    const pat = await makeUser("PATIENT");
    const body = { title: "Understanding Prakriti", summary: "An introduction to body types", body: "Long enough article body text here." };
    expect((await api().post("/api/articles").set(pat.auth).send(body)).status).toBe(403);
    expect((await api().post("/api/articles").set(doc.auth).send(body)).status).toBe(201);
    expect((await api().get("/api/articles")).body).toHaveLength(1);
  });

  it("only lets patients rate doctors they consulted (FR29, FR30)", async () => {
    const doc = await makeUser("DOCTOR");
    const pat = await makeUser("PATIENT");
    const admin = await makeUser("ADMIN");
    const rate = { doctorId: doc.user.doctor!.id, rating: 5, category: "DOCTOR", comment: "Great" };
    expect((await api().post("/api/feedback").set(pat.auth).send(rate)).status).toBe(400);
    await prisma.appointment.create({
      data: { patientId: pat.user.patient!.id, doctorId: doc.user.doctor!.id, scheduledAt: new Date(), status: "COMPLETED" },
    });
    const ok = await api().post("/api/feedback").set(pat.auth).send(rate);
    expect(ok.status).toBe(201);
    const reviewed = await api().patch(`/api/feedback/${ok.body.id}`).set(admin.auth).send({ status: "REVIEWED" });
    expect(reviewed.body.status).toBe("REVIEWED");
  });

  it("admin manages users and verifies doctors (FR4, FR5)", async () => {
    const admin = await makeUser("ADMIN");
    const doc = await makeUser("DOCTOR", { verified: false });
    const res = await api().patch(`/api/admin/users/${doc.user.id}`).set(admin.auth).send({ isVerified: true });
    expect(res.body.doctor.isVerified).toBe(true);
    const off = await api().patch(`/api/admin/users/${doc.user.id}`).set(admin.auth).send({ isActive: false });
    expect(off.body.isActive).toBe(false);
    const stats = await api().get("/api/admin/stats").set(admin.auth);
    expect(stats.body.doctors).toBe(1);
  });
});
