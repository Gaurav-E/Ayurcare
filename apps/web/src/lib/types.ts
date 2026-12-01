export type Role = "ADMIN" | "DOCTOR" | "PATIENT";
export type Dosha = "VATA" | "PITTA" | "KAPHA";
export type DoshaName = "Vata" | "Pitta" | "Kapha";

export interface User {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  role: Role;
  isActive: boolean;
  createdAt: string;
  patient?: { id: number; dateOfBirth: string | null; gender: "MALE" | "FEMALE" | "OTHER" | null; heightCm: number | null; weightKg: number | null; bloodGroup: string | null };
  doctor?: Doctor;
}

export interface Doctor {
  id: number;
  name?: string;
  specialization: string;
  experienceYears: number;
  qualification: string | null;
  bio: string | null;
  consultationFee: number;
  isVerified: boolean;
  rating?: number | null;
  reviews?: number;
}

export interface Slot {
  id: number;
  startsAt: string;
  endsAt: string;
  booked?: boolean;
}

export interface Appointment {
  id: number;
  scheduledAt: string;
  status: "SCHEDULED" | "COMPLETED" | "CANCELLED";
  reason: string | null;
  consultationNotes: string | null;
  patient: { id: number; name: string; email: string; phone: string };
  doctor: { id: number; name: string; specialization: string };
  reports: { id: number; diagnosis: string; reportDate: string; fileName: string | null }[];
}

export interface Question {
  id: string;
  category: string;
  text: string;
  options: { value: string; label: string; dosha: DoshaName }[];
}

export interface DoshaProfile {
  dosha: Dosha;
  name: DoshaName;
  elements: string;
  qualities: string[];
  whenBalanced: string[];
  whenImbalanced: string[];
  favour: string[];
  reduce: string[];
  meals: Meals;
  yoga: string[];
  lifestyle: string[];
  remedies: string[];
}

export interface Meals {
  breakfast: string[];
  lunch: string[];
  dinner: string[];
  snacks: string[];
}

export interface Assessment {
  id: number;
  prakriti: string;
  dominantDosha: Dosha;
  confidence: number;
  percentages: Record<DoshaName, number>;
  probabilities: Record<string, number>;
  answers: Record<string, string>;
  modelVersion: string;
  createdAt: string;
  traitDistribution?: Record<DoshaName, number>;
  profile?: DoshaProfile;
}

export interface Report {
  id: number;
  reportDate: string;
  diagnosis: string;
  prescription: string;
  appointmentId: number | null;
  fileName: string | null;
  hasFile: boolean;
  doctorName: string;
  patientName: string;
  patientId: number;
}

export interface Content {
  id: number;
  type: "DIET" | "YOGA" | "LIFESTYLE" | "REMEDY";
  dosha: Dosha | null;
  title: string;
  body: string;
  ailments: string[];
  isPublished: boolean;
}

export interface DietPlan {
  id: number;
  title: string;
  dosha: Dosha;
  meals: Meals;
  yoga: string[];
  lifestyle: string[];
  remedies: string[];
  notes: string | null;
  isCustom: boolean;
  prescribedBy: string | null;
  updatedAt: string;
}

export interface Product {
  id: number;
  name: string;
  description: string;
  price: number;
  stock: number;
  imageUrl: string | null;
  doshas: Dosha[];
  ailments: string[];
  isActive: boolean;
  category: { id: number; name: string };
}

export interface Category {
  id: number;
  name: string;
  productCount: number;
}

export interface Cart {
  items: { productId: number; quantity: number; product: Product; lineTotal: number; available: boolean }[];
  subtotal: number;
  count: number;
}

export type OrderStatus = "PENDING" | "PAID" | "SHIPPED" | "DELIVERED" | "CANCELLED";
export interface Order {
  id: number;
  status: OrderStatus;
  totalAmount: number;
  shippingAddress: string;
  paymentRef: string | null;
  trackingNumber: string | null;
  createdAt: string;
  customer: { name: string; email: string };
  items: { productId: number; name: string; quantity: number; priceAtOrder: number; lineTotal: number }[];
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface Author {
  id: number;
  name: string;
  role?: Role;
}

export interface ForumPostSummary {
  id: number;
  title: string;
  excerpt: string;
  tags: string[];
  createdAt: string;
  author: Author;
  commentCount: number;
  likeCount: number;
  likedByMe: boolean;
}

export interface Article {
  id: number;
  kind: "ARTICLE" | "BLOG" | "VIDEO" | "TALK";
  title: string;
  summary: string;
  body?: string;
  mediaUrl: string | null;
  createdAt: string;
  author: Author;
}
