export const inr = (n: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);

export const date = (s: string | Date) => new Date(s).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export const dateTime = (s: string | Date) =>
  new Date(s).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export const time = (s: string | Date) => new Date(s).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });

export const titleCase = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

export const DOSHA_COLORS: Record<string, string> = { Vata: "#6b8cce", Pitta: "#e0663a", Kapha: "#3f9b7f" };
