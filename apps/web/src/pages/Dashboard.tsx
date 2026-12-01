import { useQuery } from "@tanstack/react-query";
import { Activity, CalendarClock, ClipboardList, IndianRupee, MessageSquareWarning, ShoppingBag, Stethoscope, Users } from "lucide-react";
import { Link } from "react-router";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { DoshaBars } from "../components/DoshaBars";
import { Badge, Card, Empty, PageHeader, Spinner, StatCard, doshaTone, statusTone } from "../components/ui";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { DOSHA_COLORS, date, dateTime, inr, titleCase } from "../lib/format";
import type { Appointment, Assessment, Order, Paged, Report } from "../lib/types";

export default function Dashboard() {
  const { user } = useAuth();
  if (user?.role === "ADMIN") return <AdminDashboard />;
  if (user?.role === "DOCTOR") return <DoctorDashboard />;
  return <PatientDashboard />;
}

function PatientDashboard() {
  const { user } = useAuth();
  const latest = useQuery({ queryKey: ["assessment", "latest"], queryFn: () => api.get<Assessment | null>("/assessments/latest") });
  const appts = useQuery({ queryKey: ["appointments", "upcoming"], queryFn: () => api.get<Appointment[]>("/appointments?scope=upcoming&status=SCHEDULED") });
  const reports = useQuery({ queryKey: ["reports"], queryFn: () => api.get<Report[]>("/reports") });
  const orders = useQuery({ queryKey: ["orders"], queryFn: () => api.get<Paged<Order>>("/orders?pageSize=3") });
  const a = latest.data;
  const tip = a?.profile?.lifestyle[new Date().getDate() % (a.profile.lifestyle.length || 1)];

  return (
    <div className="space-y-6">
      <PageHeader title={`Namaste, ${user?.firstName}`} subtitle="Here's your wellness at a glance." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <h2 className="font-semibold">Your Prakriti</h2>
          {latest.isLoading ? (
            <Spinner />
          ) : a ? (
            <>
              <p className="mt-2 font-display text-3xl font-semibold" style={{ color: DOSHA_COLORS[a.profile?.name ?? "Vata"] }}>
                {a.prakriti}
              </p>
              <p className="text-sm text-stone-500">Assessed {date(a.createdAt)}</p>
              <div className="mt-4">
                <DoshaBars values={a.percentages} />
              </div>
              <div className="mt-4 flex gap-3 text-sm">
                <Link to={`/assessment/${a.id}`} className="text-leaf-700 underline">
                  Full report
                </Link>
                <Link to="/assessment" className="text-leaf-700 underline">
                  Retake
                </Link>
              </div>
            </>
          ) : (
            <div className="mt-3">
              <p className="text-stone-600">Find out your body constitution in 3 minutes.</p>
              <Link to="/assessment" className="mt-3 inline-block rounded-lg bg-leaf-600 px-4 py-2 font-medium text-white">
                Take the dosha test
              </Link>
            </div>
          )}
        </Card>
        <div className="space-y-6 lg:col-span-2">
          {tip && (
            <Card className="border-leaf-200 bg-leaf-50">
              <p className="text-sm font-medium text-leaf-800">Today's tip for {a?.profile?.name}</p>
              <p className="mt-1 text-lg">{tip}</p>
              <Link to="/wellness" className="mt-2 inline-block text-sm text-leaf-700 underline">
                Open your diet & yoga plan
              </Link>
            </Card>
          )}
          <Card>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Upcoming appointments</h2>
              <Link to="/doctors" className="text-sm text-leaf-700 underline">
                Book
              </Link>
            </div>
            {appts.data?.length ? (
              <ul className="mt-3 divide-y divide-stone-100">
                {appts.data.slice(0, 3).map((x) => (
                  <li key={x.id}>
                    <Link to={`/appointments/${x.id}`} className="flex justify-between py-2 hover:underline">
                      <span>{x.doctor.name}</span>
                      <span className="text-sm text-stone-600">{dateTime(x.scheduledAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-stone-500">No upcoming appointments.</p>
            )}
          </Card>
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">Latest prescriptions</h2>
                <Link to="/reports" className="text-sm text-leaf-700 underline">
                  All
                </Link>
              </div>
              {reports.data?.length ? (
                <ul className="mt-2 space-y-2 text-sm">
                  {reports.data.slice(0, 3).map((r) => (
                    <li key={r.id}>
                      <p className="font-medium">{r.diagnosis}</p>
                      <p className="text-stone-500">
                        {r.doctorName} · {date(r.reportDate)}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-stone-500">None yet.</p>
              )}
            </Card>
            <Card>
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">Recent orders</h2>
                <Link to="/orders" className="text-sm text-leaf-700 underline">
                  All
                </Link>
              </div>
              {orders.data?.items.length ? (
                <ul className="mt-2 space-y-2 text-sm">
                  {orders.data.items.map((o) => (
                    <li key={o.id} className="flex items-center justify-between">
                      <Link to={`/orders/${o.id}`} className="hover:underline">
                        #{o.id} · {inr(o.totalAmount)}
                      </Link>
                      <Badge tone={statusTone(o.status)}>{titleCase(o.status)}</Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-stone-500">No orders yet.</p>
              )}
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}

function DoctorDashboard() {
  const { user } = useAuth();
  const appts = useQuery({ queryKey: ["appointments", "upcoming"], queryFn: () => api.get<Appointment[]>("/appointments?scope=upcoming&status=SCHEDULED") });
  const patients = useQuery({ queryKey: ["my-patients"], queryFn: () => api.get<{ id: number }[]>("/doctors/me/patients") });
  const today = appts.data?.filter((a) => new Date(a.scheduledAt).toDateString() === new Date().toDateString()) ?? [];
  return (
    <div className="space-y-6">
      <PageHeader title={`Welcome, Dr. ${user?.lastName}`} subtitle={user?.doctor?.specialization} />
      {user?.doctor && !user.doctor.isVerified && (
        <Card className="border-amber-200 bg-amber-50">
          <p className="font-medium text-amber-900">Your profile is awaiting admin verification.</p>
          <p className="text-sm text-amber-800">You can set up availability now; patients will see you once you're verified.</p>
        </Card>
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Today" value={today.length} icon={<CalendarClock className="size-5" />} hint="consultations" />
        <StatCard label="Upcoming" value={appts.data?.length ?? "—"} icon={<ClipboardList className="size-5" />} />
        <StatCard label="Patients" value={patients.data?.length ?? "—"} icon={<Users className="size-5" />} />
      </div>
      <Card>
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Upcoming consultations</h2>
          <Link to="/doctor/slots" className="text-sm text-leaf-700 underline">
            Manage availability
          </Link>
        </div>
        {appts.isLoading && <Spinner />}
        {appts.data?.length === 0 && <Empty title="No upcoming consultations" />}
        <ul className="mt-3 divide-y divide-stone-100">
          {appts.data?.slice(0, 10).map((a) => (
            <li key={a.id}>
              <Link to={`/appointments/${a.id}`} className="flex flex-wrap items-center justify-between gap-2 py-3 hover:bg-stone-50">
                <div>
                  <p className="font-medium">{a.patient.name}</p>
                  <p className="text-sm text-stone-500">{a.reason ?? "No reason given"}</p>
                </div>
                <span className="text-sm tabular-nums">{dateTime(a.scheduledAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

interface Stats {
  patients: number;
  doctors: number;
  pendingDoctors: number;
  appointments: number;
  upcomingAppointments: number;
  orders: number;
  revenue30d: number;
  assessments: number;
  newFeedback: number;
  prakritiBreakdown: { prakriti: string; count: number }[];
}

function AdminDashboard() {
  const q = useQuery({ queryKey: ["admin-stats"], queryFn: () => api.get<Stats>("/admin/stats") });
  if (q.isLoading) return <Spinner />;
  const s = q.data!;
  return (
    <div className="space-y-6">
      <PageHeader title="Admin overview" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Patients" value={s.patients} icon={<Users className="size-5" />} />
        <StatCard label="Doctors" value={s.doctors} icon={<Stethoscope className="size-5" />} hint={s.pendingDoctors ? `${s.pendingDoctors} awaiting verification` : undefined} />
        <StatCard label="Revenue (30 days)" value={inr(s.revenue30d)} icon={<IndianRupee className="size-5" />} />
        <StatCard label="Orders" value={s.orders} icon={<ShoppingBag className="size-5" />} />
        <StatCard label="Appointments" value={s.appointments} icon={<CalendarClock className="size-5" />} hint={`${s.upcomingAppointments} upcoming`} />
        <StatCard label="Dosha assessments" value={s.assessments} icon={<Activity className="size-5" />} />
        <StatCard label="New feedback" value={s.newFeedback} icon={<MessageSquareWarning className="size-5" />} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="font-semibold">Prakriti of assessed users</h2>
          {s.prakritiBreakdown.length ? (
            <div className="h-64">
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={s.prakritiBreakdown} dataKey="count" nameKey="prakriti" innerRadius={50} outerRadius={90} label={(e) => String(e.name)}>
                    {s.prakritiBreakdown.map((d) => (
                      <Cell key={d.prakriti} fill={DOSHA_COLORS[d.prakriti.split("-")[0]] ?? "#a8a29e"} fillOpacity={d.prakriti.includes("-") ? 0.6 : 1} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="mt-2 text-sm text-stone-500">No assessments yet.</p>
          )}
        </Card>
        <Card>
          <h2 className="font-semibold">Quick links</h2>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {[
              ["/admin/users?role=DOCTOR", "Verify doctors"],
              ["/admin/orders", "Process orders"],
              ["/admin/products", "Update stock"],
              ["/admin/sales", "Sales report"],
              ["/admin/content", "Lifestyle content"],
              ["/admin/feedback", "Review feedback"],
            ].map(([to, label]) => (
              <Link key={to} to={to} className="rounded-xl border border-stone-200 px-4 py-3 text-sm font-medium hover:border-leaf-300 hover:bg-leaf-50">
                {label}
              </Link>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {s.prakritiBreakdown.map((d) => (
              <Badge key={d.prakriti} tone={doshaTone(d.prakriti)}>
                {d.prakriti}: {d.count}
              </Badge>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
