import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { config, isTest } from "./config.js";
import { logger } from "./lib/logger.js";
import { errorHandler, notFoundHandler } from "./middleware/error.js";
import { adminRouter } from "./modules/admin.routes.js";
import { appointmentsRouter } from "./modules/appointments.routes.js";
import { assessmentsRouter } from "./modules/assessments.routes.js";
import { authRouter } from "./modules/auth.routes.js";
import { articlesRouter, forumRouter } from "./modules/community.routes.js";
import { doctorsRouter } from "./modules/doctors.routes.js";
import { feedbackRouter } from "./modules/feedback.routes.js";
import { lifestyleRouter } from "./modules/lifestyle.routes.js";
import { reportsRouter } from "./modules/reports.routes.js";
import { cartRouter, ordersRouter, shopRouter } from "./modules/shop.routes.js";

export function createApp() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(cors({ origin: config.CORS_ORIGIN.split(","), credentials: true }));
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());
  if (!isTest) app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === "/api/health" } }));

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.use("/api/auth", authRouter);
  app.use("/api/doctors", doctorsRouter);
  app.use("/api/appointments", appointmentsRouter);
  app.use("/api/assessments", assessmentsRouter);
  app.use("/api/reports", reportsRouter);
  app.use("/api/lifestyle", lifestyleRouter);
  app.use("/api/shop", shopRouter);
  app.use("/api/cart", cartRouter);
  app.use("/api/orders", ordersRouter);
  app.use("/api/forum", forumRouter);
  app.use("/api/articles", articlesRouter);
  app.use("/api/feedback", feedbackRouter);
  app.use("/api/admin", adminRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
