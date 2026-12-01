import { config } from "../config.js";
import { HttpError } from "./errors.js";

export interface MlPrediction {
  prakriti: string;
  dominant_dosha: "Vata" | "Pitta" | "Kapha";
  confidence: number;
  probabilities: Record<string, number>;
  percentages: Record<"Vata" | "Pitta" | "Kapha", number>;
  trait_distribution: Record<"Vata" | "Pitta" | "Kapha", number>;
  model_version: string;
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${config.ML_SERVICE_URL}${path}`, {
      ...init,
      headers: { "content-type": "application/json", "x-internal-key": config.ML_API_KEY, ...init?.headers },
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new HttpError(503, "The dosha prediction service is unavailable. Please try again shortly.");
  }
  const body = await res.json().catch(() => ({}));
  if (res.status === 422) throw new HttpError(400, "Some answers are missing or invalid", body.detail);
  if (!res.ok) throw new HttpError(502, "The dosha prediction service returned an error");
  return body as T;
}

export const ml = {
  questionnaire: () => call<{ version: string; questions: unknown[] }>("/questionnaire"),
  modelInfo: () => call<Record<string, unknown>>("/model"),
  predict: (answers: Record<string, string>) =>
    call<MlPrediction>("/predict", { method: "POST", body: JSON.stringify({ answers }) }),
};
