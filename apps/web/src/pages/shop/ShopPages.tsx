import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Leaf, Minus, Plus, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { Badge, Button, Card, Empty, ErrorNote, Field, Input, PageHeader, Select, Spinner, Textarea, cx, doshaTone, statusTone } from "../../components/ui";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { date, dateTime, inr, titleCase } from "../../lib/format";
import type { Cart, Category, Order, Paged, Product } from "../../lib/types";

function ProductImage({ p, className }: { p: Product; className?: string }) {
  return p.imageUrl ? (
    <img src={p.imageUrl} alt={p.name} className={cx("object-cover", className)} />
  ) : (
    <div className={cx("grid place-items-center bg-gradient-to-br from-leaf-100 to-sand-100", className)}>
      <Leaf className="size-10 text-leaf-400" />
    </div>
  );
}

function useAddToCart() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { productId: number; quantity: number }) => api.post<Cart>("/cart", v),
    onSuccess: (cart) => qc.setQueryData(["cart"], cart),
  });
}

export function Shop() {
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const [text, setText] = useState(params.get("q") ?? "");
  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    next.delete("page");
    setParams(next);
  };
  const qs = params.toString();
  const cats = useQuery({ queryKey: ["categories"], queryFn: () => api.get<Category[]>("/shop/categories") });
  const products = useQuery({ queryKey: ["products", qs], queryFn: () => api.get<Paged<Product>>(`/shop/products?pageSize=12&${qs}`) });
  const add = useAddToCart();
  const page = Number(params.get("page") ?? 1);

  return (
    <div className="grid gap-6 lg:grid-cols-4">
      <aside className="space-y-5">
        <h1 className="font-display text-3xl font-semibold">Shop</h1>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            set("q", text.trim());
          }}
          className="relative"
        >
          <Search className="absolute left-3 top-2.5 size-5 text-stone-400" />
          <Input className="pl-10" placeholder="Product or ailment" value={text} onChange={(e) => setText(e.target.value)} />
        </form>
        <div>
          <p className="mb-2 text-sm font-medium text-stone-600">Category</p>
          <div className="flex flex-wrap gap-2 lg:flex-col lg:items-start">
            <button onClick={() => set("categoryId", "")} className={cx("text-sm", !params.get("categoryId") ? "font-semibold text-leaf-700" : "text-stone-600 hover:text-stone-900")}>
              All products
            </button>
            {cats.data?.map((c) => (
              <button
                key={c.id}
                onClick={() => set("categoryId", String(c.id))}
                className={cx("text-sm", params.get("categoryId") === String(c.id) ? "font-semibold text-leaf-700" : "text-stone-600 hover:text-stone-900")}
              >
                {c.name} <span className="text-stone-400">({c.productCount})</span>
              </button>
            ))}
          </div>
        </div>
        <Field label="Good for">
          <Select value={params.get("dosha") ?? ""} onChange={(e) => set("dosha", e.target.value)}>
            <option value="">Any dosha</option>
            <option value="VATA">Vata</option>
            <option value="PITTA">Pitta</option>
            <option value="KAPHA">Kapha</option>
          </Select>
        </Field>
        <Field label="Sort">
          <Select value={params.get("sort") ?? "newest"} onChange={(e) => set("sort", e.target.value)}>
            <option value="newest">Newest</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
            <option value="name">Name</option>
          </Select>
        </Field>
      </aside>
      <div className="lg:col-span-3">
        {products.isLoading && <Spinner />}
        <ErrorNote error={products.error ?? add.error} />
        {products.data?.items.length === 0 && <Empty title="No products match these filters" />}
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {products.data?.items.map((p) => (
            <Card key={p.id} className="flex flex-col overflow-hidden p-0">
              <Link to={`/shop/${p.id}`}>
                <ProductImage p={p} className="h-40 w-full" />
              </Link>
              <div className="flex flex-1 flex-col p-4">
                <p className="text-xs text-stone-500">{p.category.name}</p>
                <Link to={`/shop/${p.id}`} className="font-semibold hover:underline">
                  {p.name}
                </Link>
                <div className="mt-2 flex flex-wrap gap-1">
                  {p.doshas.map((d) => (
                    <Badge key={d} tone={doshaTone(d)}>
                      {titleCase(d)}
                    </Badge>
                  ))}
                </div>
                <div className="mt-auto flex items-center justify-between pt-4">
                  <span className="text-lg font-semibold">{inr(p.price)}</span>
                  {user?.role === "PATIENT" &&
                    (p.stock > 0 ? (
                      <Button size="sm" loading={add.isPending && add.variables?.productId === p.id} onClick={() => add.mutate({ productId: p.id, quantity: 1 })}>
                        Add to cart
                      </Button>
                    ) : (
                      <Badge tone="red">Out of stock</Badge>
                    ))}
                </div>
              </div>
            </Card>
          ))}
        </div>
        {products.data && products.data.totalPages > 1 && (
          <div className="mt-6 flex items-center justify-center gap-3">
            <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => set("page", String(page - 1))}>
              Previous
            </Button>
            <span className="text-sm text-stone-600">
              Page {page} of {products.data.totalPages}
            </span>
            <Button size="sm" variant="secondary" disabled={page >= products.data.totalPages} onClick={() => set("page", String(page + 1))}>
              Next
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

export function ProductDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const [qty, setQty] = useState(1);
  const q = useQuery({ queryKey: ["product", id], queryFn: () => api.get<Product>(`/shop/products/${id}`) });
  const add = useAddToCart();
  if (q.isLoading) return <Spinner />;
  if (q.error) return <ErrorNote error={q.error} />;
  const p = q.data!;
  return (
    <div className="grid gap-8 md:grid-cols-2">
      <ProductImage p={p} className="aspect-square w-full rounded-2xl" />
      <div>
        <Link to={`/shop?categoryId=${p.category.id}`} className="text-sm text-leaf-700 hover:underline">
          {p.category.name}
        </Link>
        <h1 className="mt-1 font-display text-3xl font-semibold">{p.name}</h1>
        <p className="mt-3 text-2xl font-semibold">{inr(p.price)}</p>
        <p className="mt-4 text-stone-700">{p.description}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {p.doshas.map((d) => (
            <Badge key={d} tone={doshaTone(d)}>
              Good for {titleCase(d)}
            </Badge>
          ))}
          {p.ailments.map((a) => (
            <Badge key={a}>{a}</Badge>
          ))}
        </div>
        <p className="mt-4 text-sm text-stone-600">{p.stock > 0 ? `${p.stock} in stock` : "Out of stock"}</p>
        {user?.role === "PATIENT" && p.stock > 0 && (
          <div className="mt-6 flex items-center gap-3">
            <Qty value={qty} max={Math.min(20, p.stock)} onChange={setQty} />
            <Button loading={add.isPending} onClick={() => add.mutate({ productId: p.id, quantity: qty })}>
              Add to cart
            </Button>
            {add.isSuccess && (
              <Link to="/cart" className="text-sm text-leaf-700 underline">
                View cart
              </Link>
            )}
          </div>
        )}
        {!user && (
          <p className="mt-6 text-sm">
            <Link to="/login" className="text-leaf-700 underline">
              Sign in
            </Link>{" "}
            to order.
          </p>
        )}
        <ErrorNote error={add.error} />
      </div>
    </div>
  );
}

function Qty({ value, max, onChange }: { value: number; max: number; onChange: (n: number) => void }) {
  return (
    <div className="inline-flex items-center rounded-lg border border-stone-300 bg-white">
      <button className="p-2 disabled:text-stone-300" disabled={value <= 1} onClick={() => onChange(value - 1)} aria-label="Decrease">
        <Minus className="size-4" />
      </button>
      <span className="w-8 text-center tabular-nums">{value}</span>
      <button className="p-2 disabled:text-stone-300" disabled={value >= max} onClick={() => onChange(value + 1)} aria-label="Increase">
        <Plus className="size-4" />
      </button>
    </div>
  );
}

export function CartPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [address, setAddress] = useState("");
  const cart = useQuery({ queryKey: ["cart"], queryFn: () => api.get<Cart>("/cart") });
  const update = useMutation({
    mutationFn: ({ productId, quantity }: { productId: number; quantity: number }) => api.patch<Cart>(`/cart/${productId}`, { quantity }),
    onSuccess: (c) => qc.setQueryData(["cart"], c),
  });
  const remove = useMutation({ mutationFn: (productId: number) => api.del<Cart>(`/cart/${productId}`), onSuccess: (c) => qc.setQueryData(["cart"], c) });
  const checkout = useMutation({
    mutationFn: () => api.post<Order>("/orders/checkout", { shippingAddress: address }),
    onSuccess: (o) => {
      qc.invalidateQueries({ queryKey: ["cart"] });
      navigate(`/orders/${o.id}`);
    },
  });

  if (cart.isLoading) return <Spinner />;
  const c = cart.data!;
  if (!c.items.length)
    return (
      <>
        <PageHeader title="Your cart" />
        <Empty title="Your cart is empty">
          <Link to="/shop" className="text-leaf-700 underline">
            Browse products
          </Link>
        </Empty>
      </>
    );

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-3 lg:col-span-2">
        <PageHeader title="Your cart" />
        {c.items.map((i) => (
          <Card key={i.productId} className="flex items-center gap-4">
            <ProductImage p={i.product} className="size-16 shrink-0 rounded-xl" />
            <div className="flex-1">
              <Link to={`/shop/${i.productId}`} className="font-medium hover:underline">
                {i.product.name}
              </Link>
              <p className="text-sm text-stone-500">{inr(i.product.price)} each</p>
              {!i.available && <p className="text-sm text-red-600">Not enough stock</p>}
            </div>
            <Qty value={i.quantity} max={Math.min(20, i.product.stock)} onChange={(q) => update.mutate({ productId: i.productId, quantity: q })} />
            <span className="w-20 text-right font-semibold tabular-nums">{inr(i.lineTotal)}</span>
            <button onClick={() => remove.mutate(i.productId)} className="text-stone-400 hover:text-red-600" aria-label="Remove">
              <Trash2 className="size-5" />
            </button>
          </Card>
        ))}
      </div>
      <div className="lg:pt-[76px]">
        <Card>
          <h2 className="font-semibold">Checkout</h2>
          <div className="mt-3 flex justify-between">
            <span>Subtotal ({c.count} items)</span>
            <span className="font-semibold">{inr(c.subtotal)}</span>
          </div>
          <p className="text-sm text-stone-500">Free delivery across India</p>
          <div className="mt-4">
            <Field label="Shipping address">
              <Textarea rows={3} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="House, street, city, state, PIN" />
            </Field>
          </div>
          <div className="mt-3">
            <ErrorNote error={checkout.error ?? update.error} />
          </div>
          <Button className="mt-3 w-full" disabled={address.trim().length < 10 || c.items.some((i) => !i.available)} loading={checkout.isPending} onClick={() => checkout.mutate()}>
            Place order
          </Button>
        </Card>
      </div>
    </div>
  );
}

const STEPS = ["PENDING", "PAID", "SHIPPED", "DELIVERED"] as const;

export function Orders() {
  const q = useQuery({ queryKey: ["orders"], queryFn: () => api.get<Paged<Order>>("/orders?pageSize=50") });
  return (
    <div>
      <PageHeader title="My orders" />
      {q.isLoading && <Spinner />}
      {q.data?.items.length === 0 && <Empty title="No orders yet" />}
      <div className="space-y-3">
        {q.data?.items.map((o) => (
          <Link key={o.id} to={`/orders/${o.id}`} className="block">
            <Card className="flex flex-wrap items-center justify-between gap-3 hover:border-leaf-300">
              <div>
                <p className="font-semibold">Order #{o.id}</p>
                <p className="text-sm text-stone-600">
                  {date(o.createdAt)} · {o.items.map((i) => i.name).join(", ")}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-semibold">{inr(o.totalAmount)}</span>
                <Badge tone={statusTone(o.status)}>{titleCase(o.status)}</Badge>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function OrderDetail() {
  const { id } = useParams();
  const qc = useQueryClient();
  const [method, setMethod] = useState("UPI");
  const q = useQuery({ queryKey: ["order", id], queryFn: () => api.get<Order>(`/orders/${id}`) });
  const onDone = (o: Order) => {
    qc.setQueryData(["order", id], o);
    qc.invalidateQueries({ queryKey: ["orders"] });
  };
  const pay = useMutation({ mutationFn: (fail: boolean) => api.post<Order>(`/orders/${id}/pay`, { method, simulateFailure: fail }), onSuccess: onDone });
  const cancel = useMutation({ mutationFn: () => api.post<Order>(`/orders/${id}/cancel`), onSuccess: onDone });
  if (q.isLoading) return <Spinner />;
  if (q.error) return <ErrorNote error={q.error} />;
  const o = q.data!;
  const stepIndex = STEPS.indexOf(o.status as (typeof STEPS)[number]);

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <PageHeader title={`Order #${o.id}`} subtitle={`Placed ${dateTime(o.createdAt)}`} action={<Badge tone={statusTone(o.status)}>{titleCase(o.status)}</Badge>} />
        {o.status !== "CANCELLED" && (
          <Card>
            <ol className="flex items-center">
              {STEPS.map((s, i) => (
                <li key={s} className="flex flex-1 items-center last:flex-none">
                  <div className="flex flex-col items-center">
                    <span className={cx("grid size-8 place-items-center rounded-full text-sm font-semibold", i <= stepIndex ? "bg-leaf-600 text-white" : "bg-stone-200 text-stone-500")}>{i + 1}</span>
                    <span className="mt-1 text-xs text-stone-600">{titleCase(s)}</span>
                  </div>
                  {i < STEPS.length - 1 && <div className={cx("mx-2 h-0.5 flex-1", i < stepIndex ? "bg-leaf-600" : "bg-stone-200")} />}
                </li>
              ))}
            </ol>
            {o.trackingNumber && <p className="mt-4 text-sm">Tracking number: <span className="font-mono">{o.trackingNumber}</span></p>}
          </Card>
        )}
        <Card>
          <table className="w-full text-sm">
            <tbody>
              {o.items.map((i) => (
                <tr key={i.productId} className="border-b border-stone-100 last:border-0">
                  <td className="py-2">
                    <Link to={`/shop/${i.productId}`} className="hover:underline">
                      {i.name}
                    </Link>{" "}
                    × {i.quantity}
                  </td>
                  <td className="py-2 text-right tabular-nums">{inr(i.lineTotal)}</td>
                </tr>
              ))}
              <tr>
                <td className="pt-3 font-semibold">Total</td>
                <td className="pt-3 text-right font-semibold">{inr(o.totalAmount)}</td>
              </tr>
            </tbody>
          </table>
          <p className="mt-4 text-sm text-stone-600">Ship to: {o.shippingAddress}</p>
          {o.paymentRef && <p className="text-sm text-stone-600">Payment ref: {o.paymentRef}</p>}
        </Card>
      </div>
      <div className="space-y-4 lg:pt-[76px]">
        {o.status === "PENDING" && (
          <Card>
            <h2 className="font-semibold">Payment</h2>
            <p className="mt-1 text-sm text-stone-500">Demo gateway: no real money moves.</p>
            <div className="mt-3">
              <Select value={method} onChange={(e) => setMethod(e.target.value)}>
                <option value="UPI">UPI</option>
                <option value="CARD">Credit / debit card</option>
                <option value="NETBANKING">Net banking</option>
                <option value="COD">Cash on delivery</option>
              </Select>
            </div>
            <div className="mt-3">
              <ErrorNote error={pay.error} />
            </div>
            <Button className="mt-3 w-full" loading={pay.isPending && !pay.variables} onClick={() => pay.mutate(false)}>
              Pay {inr(o.totalAmount)}
            </Button>
            <button className="mt-2 w-full text-xs text-stone-500 underline" onClick={() => pay.mutate(true)}>
              Simulate a declined payment
            </button>
          </Card>
        )}
        {["PENDING", "PAID"].includes(o.status) && (
          <Button variant="secondary" className="w-full" loading={cancel.isPending} onClick={() => confirm("Cancel this order?") && cancel.mutate()}>
            Cancel order
          </Button>
        )}
        <ErrorNote error={cancel.error} />
      </div>
    </div>
  );
}
