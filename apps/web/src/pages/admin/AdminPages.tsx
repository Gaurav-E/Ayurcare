import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Badge, Button, Card, Empty, ErrorNote, Field, Input, Modal, PageHeader, Select, Spinner, StatCard, Textarea, cx, doshaTone, statusTone } from "../../components/ui";
import { api } from "../../lib/api";
import { date, dateTime, inr, titleCase } from "../../lib/format";
import type { Category, Content, Order, OrderStatus, Paged, Product, User } from "../../lib/types";

const Table = ({ head, children }: { head: string[]; children: React.ReactNode }) => (
  <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
    <table className="w-full text-left text-sm">
      <thead className="bg-stone-50 text-stone-600">
        <tr>
          {head.map((h) => (
            <th key={h} className="whitespace-nowrap px-4 py-3 font-medium">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-stone-100">{children}</tbody>
    </table>
  </div>
);
const Td = ({ children, className }: { children: React.ReactNode; className?: string }) => <td className={cx("px-4 py-3 align-top", className)}>{children}</td>;

/* ---------------- users ---------------- */

export function AdminUsers() {
  const qc = useQueryClient();
  const [role, setRole] = useState("");
  const [q, setQ] = useState("");
  const users = useQuery({ queryKey: ["admin-users", role, q], queryFn: () => api.get<Paged<User>>(`/admin/users?pageSize=100${role ? `&role=${role}` : ""}${q ? `&q=${encodeURIComponent(q)}` : ""}`) });
  const update = useMutation({
    mutationFn: ({ id, ...body }: { id: number; isActive?: boolean; isVerified?: boolean }) => api.patch(`/admin/users/${id}`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-users"] }),
  });
  return (
    <div>
      <PageHeader title="Users" subtitle="Manage patients and doctors, and verify new doctors." />
      <div className="mb-4 flex flex-wrap gap-3">
        <Input className="max-w-xs" placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select className="w-auto" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">All roles</option>
          <option value="PATIENT">Patients</option>
          <option value="DOCTOR">Doctors</option>
          <option value="ADMIN">Admins</option>
        </Select>
      </div>
      <ErrorNote error={update.error} />
      {users.isLoading ? (
        <Spinner />
      ) : (
        <Table head={["Name", "Email", "Role", "Joined", "Status", ""]}>
          {users.data?.items.map((u) => (
            <tr key={u.id}>
              <Td>
                <p className="font-medium">
                  {u.firstName} {u.lastName}
                </p>
                {u.doctor && <p className="text-xs text-stone-500">{u.doctor.specialization}</p>}
              </Td>
              <Td>{u.email}</Td>
              <Td>
                <Badge tone={u.role === "ADMIN" ? "amber" : u.role === "DOCTOR" ? "green" : "blue"}>{titleCase(u.role)}</Badge>
              </Td>
              <Td>{date(u.createdAt)}</Td>
              <Td>
                <div className="flex flex-wrap gap-1">
                  {!u.isActive && <Badge tone="red">Deactivated</Badge>}
                  {u.doctor && (u.doctor.isVerified ? <Badge tone="green">Verified</Badge> : <Badge tone="amber">Pending</Badge>)}
                  {u.isActive && !u.doctor && <Badge tone="gray">Active</Badge>}
                </div>
              </Td>
              <Td className="whitespace-nowrap text-right">
                {u.doctor && (
                  <Button size="sm" variant="secondary" onClick={() => update.mutate({ id: u.id, isVerified: !u.doctor!.isVerified })}>
                    {u.doctor.isVerified ? "Unverify" : "Verify"}
                  </Button>
                )}{" "}
                {u.role !== "ADMIN" && (
                  <Button size="sm" variant={u.isActive ? "ghost" : "secondary"} onClick={() => update.mutate({ id: u.id, isActive: !u.isActive })}>
                    {u.isActive ? "Deactivate" : "Activate"}
                  </Button>
                )}
              </Td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}

/* ---------------- products ---------------- */

export function AdminProducts() {
  const qc = useQueryClient();
  const products = useQuery({ queryKey: ["admin-products"], queryFn: () => api.get<Product[]>("/shop/admin/products") });
  const cats = useQuery({ queryKey: ["categories"], queryFn: () => api.get<Category[]>("/shop/categories") });
  const [editing, setEditing] = useState<Partial<Product> | null>(null);
  const [newCat, setNewCat] = useState("");
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["admin-products"] });
    qc.invalidateQueries({ queryKey: ["categories"] });
    qc.invalidateQueries({ queryKey: ["products"] });
  };
  const stock = useMutation({ mutationFn: ({ id, delta }: { id: number; delta: number }) => api.patch(`/shop/products/${id}/stock`, { delta }), onSuccess: refresh });
  const addCat = useMutation({
    mutationFn: () => api.post("/shop/categories", { name: newCat }),
    onSuccess: () => {
      setNewCat("");
      refresh();
    },
  });
  return (
    <div>
      <PageHeader title="Products" subtitle="Listings, stock and categories." action={<Button onClick={() => setEditing({ doshas: [], ailments: [], isActive: true })}><Plus className="size-4" /> Add product</Button>} />
      <Card className="mb-6">
        <p className="mb-2 font-medium">Categories</p>
        <div className="flex flex-wrap items-center gap-2">
          {cats.data?.map((c) => (
            <Badge key={c.id}>
              {c.name} ({c.productCount})
            </Badge>
          ))}
          <Input className="w-48" placeholder="New category" value={newCat} onChange={(e) => setNewCat(e.target.value)} />
          <Button size="sm" variant="secondary" disabled={newCat.trim().length < 2} loading={addCat.isPending} onClick={() => addCat.mutate()}>
            Add
          </Button>
        </div>
        <ErrorNote error={addCat.error} />
      </Card>
      <ErrorNote error={stock.error} />
      {products.isLoading ? (
        <Spinner />
      ) : (
        <Table head={["Product", "Category", "Price", "Stock", "Status", ""]}>
          {products.data?.map((p) => (
            <tr key={p.id}>
              <Td>
                <p className="font-medium">{p.name}</p>
                <div className="mt-1 flex gap-1">
                  {p.doshas.map((d) => (
                    <Badge key={d} tone={doshaTone(d)}>
                      {titleCase(d)}
                    </Badge>
                  ))}
                </div>
              </Td>
              <Td>{p.category.name}</Td>
              <Td>{inr(p.price)}</Td>
              <Td>
                <div className="flex items-center gap-2">
                  <span className={cx("tabular-nums", p.stock < 10 && "font-semibold text-red-600")}>{p.stock}</span>
                  <Button size="sm" variant="secondary" onClick={() => stock.mutate({ id: p.id, delta: 10 })}>
                    +10
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      const v = prompt("Adjust stock by (e.g. 25 or -3):");
                      if (v && Number(v)) stock.mutate({ id: p.id, delta: Number(v) });
                    }}
                  >
                    Adjust
                  </Button>
                </div>
              </Td>
              <Td>{p.isActive ? <Badge tone="green">Listed</Badge> : <Badge>Hidden</Badge>}</Td>
              <Td>
                <Button size="sm" variant="ghost" onClick={() => setEditing(p)} aria-label="Edit">
                  <Pencil className="size-4" />
                </Button>
              </Td>
            </tr>
          ))}
        </Table>
      )}
      {editing && <ProductForm product={editing} categories={cats.data ?? []} onClose={() => setEditing(null)} onSaved={refresh} />}
    </div>
  );
}

function ProductForm({ product, categories, onClose, onSaved }: { product: Partial<Product>; categories: Category[]; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    name: product.name ?? "",
    description: product.description ?? "",
    price: product.price?.toString() ?? "",
    stock: product.stock?.toString() ?? "0",
    categoryId: product.category?.id?.toString() ?? categories[0]?.id?.toString() ?? "",
    imageUrl: product.imageUrl ?? "",
    doshas: product.doshas ?? [],
    ailments: (product.ailments ?? []).join(", "),
    isActive: product.isActive ?? true,
  });
  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: f.name,
        description: f.description,
        price: Number(f.price),
        stock: Number(f.stock),
        categoryId: Number(f.categoryId),
        imageUrl: f.imageUrl || null,
        doshas: f.doshas,
        ailments: f.ailments.split(",").map((a) => a.trim()).filter(Boolean),
        isActive: f.isActive,
      };
      return product.id ? api.put(`/shop/products/${product.id}`, body) : api.post("/shop/products", body);
    },
    onSuccess: () => {
      onSaved();
      onClose();
    },
  });
  const toggle = (d: Product["doshas"][number]) => setF((s) => ({ ...s, doshas: s.doshas.includes(d) ? s.doshas.filter((x) => x !== d) : [...s.doshas, d] }));
  return (
    <Modal open onClose={onClose} title={product.id ? "Edit product" : "Add product"}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Name">
            <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Description">
            <Textarea rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
          </Field>
        </div>
        <Field label="Price (₹)">
          <Input type="number" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} />
        </Field>
        <Field label="Stock">
          <Input type="number" value={f.stock} onChange={(e) => setF({ ...f, stock: e.target.value })} />
        </Field>
        <Field label="Category">
          <Select value={f.categoryId} onChange={(e) => setF({ ...f, categoryId: e.target.value })}>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Image URL">
          <Input value={f.imageUrl} onChange={(e) => setF({ ...f, imageUrl: e.target.value })} />
        </Field>
        <div className="sm:col-span-2">
          <span className="mb-1 block text-sm font-medium text-stone-700">Good for</span>
          <div className="flex gap-3">
            {(["VATA", "PITTA", "KAPHA"] as const).map((d) => (
              <label key={d} className="flex items-center gap-1 text-sm">
                <input type="checkbox" checked={f.doshas.includes(d)} onChange={() => toggle(d)} /> {titleCase(d)}
              </label>
            ))}
          </div>
        </div>
        <div className="sm:col-span-2">
          <Field label="Ailments (comma separated)">
            <Input value={f.ailments} onChange={(e) => setF({ ...f, ailments: e.target.value })} />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} /> Listed in shop
        </label>
        <div className="sm:col-span-2">
          <ErrorNote error={save.error} />
        </div>
        <div className="flex justify-end sm:col-span-2">
          <Button loading={save.isPending} onClick={() => save.mutate()}>
            Save
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/* ---------------- orders ---------------- */

const NEXT: Record<OrderStatus, OrderStatus[]> = { PENDING: ["PAID", "CANCELLED"], PAID: ["SHIPPED", "CANCELLED"], SHIPPED: ["DELIVERED"], DELIVERED: [], CANCELLED: [] };

export function AdminOrders() {
  const qc = useQueryClient();
  const [status, setStatus] = useState("");
  const orders = useQuery({ queryKey: ["admin-orders", status], queryFn: () => api.get<Paged<Order>>(`/orders?pageSize=100${status ? `&status=${status}` : ""}`) });
  const move = useMutation({
    mutationFn: ({ id, status, trackingNumber }: { id: number; status: OrderStatus; trackingNumber?: string }) => api.patch(`/orders/${id}/status`, { status, trackingNumber }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-orders"] }),
  });
  return (
    <div>
      <PageHeader title="Orders" subtitle="Track payments and deliveries." />
      <Select className="mb-4 w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="">All statuses</option>
        {(["PENDING", "PAID", "SHIPPED", "DELIVERED", "CANCELLED"] as const).map((s) => (
          <option key={s} value={s}>
            {titleCase(s)}
          </option>
        ))}
      </Select>
      <ErrorNote error={move.error} />
      {orders.isLoading ? (
        <Spinner />
      ) : orders.data?.items.length === 0 ? (
        <Empty title="No orders" />
      ) : (
        <Table head={["Order", "Customer", "Items", "Total", "Status", "Actions"]}>
          {orders.data?.items.map((o) => (
            <tr key={o.id}>
              <Td>
                <p className="font-medium">#{o.id}</p>
                <p className="text-xs text-stone-500">{dateTime(o.createdAt)}</p>
              </Td>
              <Td>
                {o.customer.name}
                <p className="text-xs text-stone-500">{o.customer.email}</p>
              </Td>
              <Td>{o.items.map((i) => `${i.name} ×${i.quantity}`).join(", ")}</Td>
              <Td>{inr(o.totalAmount)}</Td>
              <Td>
                <Badge tone={statusTone(o.status)}>{titleCase(o.status)}</Badge>
                {o.trackingNumber && <p className="mt-1 font-mono text-xs">{o.trackingNumber}</p>}
              </Td>
              <Td className="whitespace-nowrap">
                {NEXT[o.status].map((s) => (
                  <Button
                    key={s}
                    size="sm"
                    variant={s === "CANCELLED" ? "ghost" : "secondary"}
                    className="mr-1"
                    onClick={() => {
                      const trackingNumber = s === "SHIPPED" ? prompt("Tracking number (optional)") ?? undefined : undefined;
                      move.mutate({ id: o.id, status: s, trackingNumber: trackingNumber || undefined });
                    }}
                  >
                    {s === "CANCELLED" ? "Cancel" : `Mark ${titleCase(s).toLowerCase()}`}
                  </Button>
                ))}
              </Td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}

/* ---------------- sales report ---------------- */

interface Sales {
  totals: { revenue: number; orders: number; averageOrderValue: number };
  daily: { day: string; orders: number; revenue: number }[];
  topProducts: { id: number; name: string; units: number; revenue: number }[];
  byCategory: { category: string; revenue: number }[];
  byStatus: { status: string; count: number }[];
  lowStock: { id: number; name: string; stock: number }[];
}
const PIE = ["#426537", "#e08a1e", "#6b8cce", "#e0663a", "#3f9b7f", "#a8a29e"];

export function AdminSales() {
  const [days, setDays] = useState(30);
  const q = useQuery({ queryKey: ["sales", days], queryFn: () => api.get<Sales>(`/admin/reports/sales?days=${days}`) });
  if (q.isLoading) return <Spinner />;
  if (q.error) return <ErrorNote error={q.error} />;
  const s = q.data!;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales & delivery"
        action={
          <Select className="w-auto" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
            <option value={365}>Last year</option>
          </Select>
        }
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Revenue" value={inr(s.totals.revenue)} hint="Paid, shipped and delivered orders" />
        <StatCard label="Orders" value={s.totals.orders} />
        <StatCard label="Average order" value={inr(s.totals.averageOrderValue)} />
      </div>
      <Card>
        <h2 className="mb-3 font-semibold">Daily revenue</h2>
        <div className="h-64">
          <ResponsiveContainer>
            <LineChart data={s.daily}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
              <XAxis dataKey="day" tickFormatter={(d) => d.slice(5)} />
              <YAxis />
              <Tooltip formatter={(v) => inr(Number(v))} />
              <Line type="monotone" dataKey="revenue" stroke="#426537" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="mb-3 font-semibold">Top-selling products</h2>
          <div className="h-72">
            <ResponsiveContainer>
              <BarChart data={s.topProducts} layout="vertical" margin={{ left: 20 }}>
                <XAxis type="number" />
                <YAxis type="category" dataKey="name" width={160} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="units" fill="#557f47" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <h2 className="mb-3 font-semibold">Revenue by category</h2>
          <div className="h-72">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={s.byCategory} dataKey="revenue" nameKey="category" outerRadius={100} label={(e) => String(e.name)}>
                  {s.byCategory.map((_, i) => (
                    <Cell key={i} fill={PIE[i % PIE.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v) => inr(Number(v))} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="mb-3 font-semibold">Fulfilment status</h2>
          <div className="flex flex-wrap gap-3">
            {s.byStatus.map((b) => (
              <div key={b.status} className="rounded-xl bg-stone-50 px-4 py-3">
                <p className="text-2xl font-semibold">{b.count}</p>
                <Badge tone={statusTone(b.status)}>{titleCase(b.status)}</Badge>
              </div>
            ))}
          </div>
          <Link to="/admin/orders" className="mt-4 inline-block text-sm text-leaf-700 underline">
            Manage orders
          </Link>
        </Card>
        <Card>
          <h2 className="mb-3 font-semibold">Low stock</h2>
          {s.lowStock.length === 0 ? (
            <p className="text-sm text-stone-500">All products have 10+ units.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {s.lowStock.map((p) => (
                <li key={p.id} className="flex justify-between">
                  <span>{p.name}</span>
                  <span className="font-semibold text-red-600">{p.stock}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

/* ---------------- lifestyle content ---------------- */

export function AdminContent() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["admin-content"], queryFn: () => api.get<Content[]>("/lifestyle/admin/content") });
  const [editing, setEditing] = useState<Partial<Content> | null>(null);
  const del = useMutation({ mutationFn: (id: number) => api.del(`/lifestyle/content/${id}`), onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-content"] }) });
  return (
    <div>
      <PageHeader title="Diet & lifestyle content" subtitle="Shown to patients in their plan and in remedy search." action={<Button onClick={() => setEditing({ type: "DIET", ailments: [], isPublished: true })}><Plus className="size-4" /> Add</Button>} />
      {q.isLoading ? (
        <Spinner />
      ) : (
        <Table head={["Title", "Type", "Dosha", "Ailments", "Status", ""]}>
          {q.data?.map((c) => (
            <tr key={c.id}>
              <Td className="font-medium">{c.title}</Td>
              <Td>{titleCase(c.type)}</Td>
              <Td>{c.dosha ? <Badge tone={doshaTone(c.dosha)}>{titleCase(c.dosha)}</Badge> : "All"}</Td>
              <Td>{c.ailments.join(", ") || "—"}</Td>
              <Td>{c.isPublished ? <Badge tone="green">Published</Badge> : <Badge>Draft</Badge>}</Td>
              <Td className="whitespace-nowrap">
                <Button size="sm" variant="ghost" onClick={() => setEditing(c)}>
                  Edit
                </Button>
                <Button size="sm" variant="ghost" onClick={() => confirm("Delete?") && del.mutate(c.id)}>
                  Delete
                </Button>
              </Td>
            </tr>
          ))}
        </Table>
      )}
      {editing && <ContentForm content={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function ContentForm({ content, onClose }: { content: Partial<Content>; onClose: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({
    type: content.type ?? "DIET",
    dosha: content.dosha ?? "",
    title: content.title ?? "",
    body: content.body ?? "",
    ailments: (content.ailments ?? []).join(", "),
    isPublished: content.isPublished ?? true,
  });
  const save = useMutation({
    mutationFn: () => {
      const body = { ...f, dosha: f.dosha || null, ailments: f.ailments.split(",").map((a) => a.trim()).filter(Boolean) };
      return content.id ? api.put(`/lifestyle/content/${content.id}`, body) : api.post("/lifestyle/content", body);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-content"] });
      onClose();
    },
  });
  return (
    <Modal open onClose={onClose} title={content.id ? "Edit content" : "Add content"}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Type">
            <Select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as Content["type"] })}>
              {["DIET", "YOGA", "LIFESTYLE", "REMEDY"].map((t) => (
                <option key={t} value={t}>
                  {titleCase(t)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Dosha">
            <Select value={f.dosha} onChange={(e) => setF({ ...f, dosha: e.target.value as Content["dosha"] & string })}>
              <option value="">All doshas</option>
              <option value="VATA">Vata</option>
              <option value="PITTA">Pitta</option>
              <option value="KAPHA">Kapha</option>
            </Select>
          </Field>
        </div>
        <Field label="Title">
          <Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        </Field>
        <Field label="Content">
          <Textarea rows={6} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} />
        </Field>
        <Field label="Ailments (comma separated, for remedy search)">
          <Input value={f.ailments} onChange={(e) => setF({ ...f, ailments: e.target.value })} />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={f.isPublished} onChange={(e) => setF({ ...f, isPublished: e.target.checked })} /> Published
        </label>
        <ErrorNote error={save.error} />
        <div className="flex justify-end">
          <Button loading={save.isPending} onClick={() => save.mutate()}>
            Save
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/* ---------------- moderation ---------------- */

interface ModPost {
  id: number;
  title: string;
  body: string;
  isHidden: boolean;
  createdAt: string;
  author: { name: string };
  _count: { comments: number; likes: number };
}

export function AdminModeration() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["mod-posts"], queryFn: () => api.get<ModPost[]>("/forum/admin/all") });
  const toggle = useMutation({
    mutationFn: ({ id, isHidden }: { id: number; isHidden: boolean }) => api.patch(`/forum/${id}/moderate`, { isHidden }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["mod-posts"] }),
  });
  const del = useMutation({ mutationFn: (id: number) => api.del(`/forum/${id}`), onSuccess: () => qc.invalidateQueries({ queryKey: ["mod-posts"] }) });
  return (
    <div>
      <PageHeader title="Forum moderation" subtitle="Hide spam or harmful posts, or delete them. Deactivate repeat offenders from Users." />
      {q.isLoading ? (
        <Spinner />
      ) : (
        <div className="space-y-3">
          {q.data?.map((p) => (
            <Card key={p.id} className={cx(p.isHidden && "opacity-60")}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <Link to={`/community/${p.id}`} className="font-semibold hover:underline">
                    {p.title}
                  </Link>
                  <p className="text-sm text-stone-500">
                    {p.author.name} · {date(p.createdAt)} · {p._count.comments} replies · {p._count.likes} likes
                  </p>
                  <p className="mt-1 line-clamp-2 text-sm text-stone-700">{p.body}</p>
                </div>
                <div className="flex gap-2">
                  {p.isHidden && <Badge tone="red">Hidden</Badge>}
                  <Button size="sm" variant="secondary" onClick={() => toggle.mutate({ id: p.id, isHidden: !p.isHidden })}>
                    {p.isHidden ? "Unhide" : "Hide"}
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => confirm("Delete permanently?") && del.mutate(p.id)}>
                    Delete
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------- feedback ---------------- */

interface AdminFeedbackRow {
  id: number;
  rating: number;
  category: string;
  comment: string;
  status: string;
  adminNote: string | null;
  createdAt: string;
  patient: string;
  doctor: string | null;
}

export function AdminFeedback() {
  const qc = useQueryClient();
  const [status, setStatus] = useState("NEW");
  const q = useQuery({ queryKey: ["admin-feedback", status], queryFn: () => api.get<AdminFeedbackRow[]>(`/feedback${status ? `?status=${status}` : ""}`) });
  const review = useMutation({
    mutationFn: ({ id, adminNote }: { id: number; adminNote?: string }) => api.patch(`/feedback/${id}`, { status: "REVIEWED", adminNote }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-feedback"] }),
  });
  const avg = q.data?.length ? (q.data.reduce((s, f) => s + f.rating, 0) / q.data.length).toFixed(1) : "—";
  return (
    <div>
      <PageHeader title="Feedback" subtitle={`Average rating in this view: ${avg}`} />
      <Select className="mb-4 w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="NEW">New</option>
        <option value="REVIEWED">Reviewed</option>
        <option value="">All</option>
      </Select>
      {q.data?.length === 0 && <Empty title="Nothing to review" />}
      <div className="space-y-3">
        {q.data?.map((f) => (
          <Card key={f.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p>
                  <span className="text-amber-500">{"★".repeat(f.rating)}</span>
                  <span className="text-stone-300">{"★".repeat(5 - f.rating)}</span> <Badge>{titleCase(f.category)}</Badge>
                </p>
                <p className="mt-1 text-sm text-stone-500">
                  {f.patient}
                  {f.doctor && ` about ${f.doctor}`} · {date(f.createdAt)}
                </p>
                <p className="mt-2">{f.comment}</p>
                {f.adminNote && <p className="mt-2 text-sm text-stone-600">Note: {f.adminNote}</p>}
              </div>
              {f.status === "NEW" ? (
                <Button size="sm" onClick={() => review.mutate({ id: f.id, adminNote: prompt("Reply or note (optional)") || undefined })}>
                  Mark reviewed
                </Button>
              ) : (
                <Badge tone="green">Reviewed</Badge>
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
