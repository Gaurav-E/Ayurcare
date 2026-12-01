import { ArrowRight, Brain, CalendarCheck, HeartPulse, Leaf, ShoppingBag, Users } from "lucide-react";
import { Link } from "react-router";
import { useAuth } from "../lib/auth";

const DOSHAS = [
  { name: "Vata", el: "Air + Space", traits: "Light, quick, creative", off: "Anxiety, dry skin, irregular habits", color: "#6b8cce" },
  { name: "Pitta", el: "Fire + Water", traits: "Sharp, focused, warm", off: "Anger, acidity, skin rashes", color: "#e0663a" },
  { name: "Kapha", el: "Earth + Water", traits: "Steady, calm, strong", off: "Lethargy, weight gain, congestion", color: "#3f9b7f" },
];

const FEATURES = [
  { icon: Brain, title: "ML Prakriti assessment", body: "17 questions, a trained model, and your Vata/Pitta/Kapha mix with a confidence score." },
  { icon: CalendarCheck, title: "Book certified Vaidyas", body: "See real availability, book, reschedule or cancel. Doctors see your dosha report before you meet." },
  { icon: Leaf, title: "Personal diet & yoga plan", body: "Meals, asanas, routines and remedies chosen for your dosha. Edit it to make it yours." },
  { icon: HeartPulse, title: "Prescriptions & reports", body: "Every consultation note and prescription in one place, downloadable any time." },
  { icon: ShoppingBag, title: "Authentic products", body: "Curated Ayurvedic products filtered by dosha and ailment, with order tracking." },
  { icon: Users, title: "Community & research", body: "Ask questions, share experiences, and read articles from practitioners." },
];

export default function Home() {
  const { user } = useAuth();
  return (
    <div className="space-y-20">
      <section className="grid items-center gap-10 pt-6 lg:grid-cols-2">
        <div>
          <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-leaf-100 px-3 py-1 text-sm font-medium text-leaf-800">
            <Leaf className="size-4" /> Ayurveda, made personal
          </p>
          <h1 className="font-display text-4xl font-semibold leading-tight sm:text-5xl">
            Know your dosha. <br />
            Care for it every day.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-stone-600">
            AyurCare brings Prakriti assessment, consultations with Ayurvedic doctors, personalised diet and yoga plans, and authentic
            products together in one place.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/assessment" className="inline-flex items-center gap-2 rounded-xl bg-leaf-600 px-5 py-3 font-medium text-white hover:bg-leaf-700">
              Take the dosha test <ArrowRight className="size-4" />
            </Link>
            {!user && (
              <Link to="/register" className="rounded-xl border border-stone-300 bg-white px-5 py-3 font-medium hover:bg-stone-50">
                Create a free account
              </Link>
            )}
          </div>
        </div>
        <div className="grid gap-4">
          {DOSHAS.map((d) => (
            <div key={d.name} className="flex items-center gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="grid size-14 shrink-0 place-items-center rounded-2xl font-display text-xl font-semibold text-white" style={{ background: d.color }}>
                {d.name[0]}
              </div>
              <div>
                <p className="font-semibold">
                  {d.name} <span className="font-normal text-stone-500">· {d.el}</span>
                </p>
                <p className="text-sm text-stone-600">{d.traits}</p>
                <p className="text-sm text-stone-500">Out of balance: {d.off}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="font-display text-3xl font-semibold">Everything for holistic care</h2>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-2xl border border-stone-200 bg-white p-6">
              <f.icon className="size-6 text-leaf-600" />
              <h3 className="mt-3 font-semibold">{f.title}</h3>
              <p className="mt-1 text-sm text-stone-600">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-3xl bg-leaf-800 px-8 py-12 text-leaf-50">
        <h2 className="font-display text-3xl font-semibold text-white">How the assessment works</h2>
        <ol className="mt-6 grid gap-6 sm:grid-cols-4">
          {["Answer 17 questions about your body, digestion and mind", "A trained model weighs your answers", "See your Prakriti and Vata/Pitta/Kapha percentages", "Get a plan and share it with your doctor"].map(
            (s, i) => (
              <li key={s}>
                <span className="font-display text-4xl text-saffron-400">0{i + 1}</span>
                <p className="mt-2">{s}</p>
              </li>
            ),
          )}
        </ol>
        <Link to="/about-model" className="mt-8 inline-flex items-center gap-1 text-saffron-400 hover:underline">
          Read how the model was trained <ArrowRight className="size-4" />
        </Link>
      </section>
    </div>
  );
}
