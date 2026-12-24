import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import type { PrismaClient } from "./db";
import { errorHandler, unknownRoute } from "./errors";
import { appointmentRoutes } from "./routes/appointments";
import { authRoutes } from "./routes/auth";
import { professionalRoutes } from "./routes/professionals";
import { publicRoutes, type PublicLimits } from "./routes/public";
import { serviceRoutes } from "./routes/services";
import { settingsRoutes } from "./routes/settings";
import { userRoutes } from "./routes/users";
import { createSession, requireOwner } from "./session";
import { webRoutes } from "./web";

export type AppOptions = {
  prisma: PrismaClient;
  jwtSecret: string;
  webOrigin: string;
  secureCookie: boolean;
  /** Quantos proxies existem na frente da API, para o limite por IP enxergar o visitante. */
  trustProxy: number;
  /** Pasta do site gerado. Sem ela, a aplicação responde só a API. */
  webDir?: string;
  /** Enquanto a demonstração é recriada, a API espera em vez de mostrar a agenda pela metade. */
  busy?: () => Promise<unknown> | undefined;
  /** Os testes param o relógio para conferir prazos. */
  now?: () => Date;
  limits?: PublicLimits;
};

export function createApp(options: AppOptions): express.Express {
  const { prisma, now = () => new Date(), limits = { requests: 120, bookings: 10 } } = options;
  const session = createSession(prisma, {
    secret: options.jwtSecret,
    secureCookie: options.secureCookie,
  });

  const app = express();
  app.set("trust proxy", options.trustProxy);
  app.use(helmet());
  app.use(cors({ origin: options.webOrigin, credentials: true }));
  app.use(express.json({ limit: "50kb" }));
  app.use(cookieParser());

  if (options.webDir) {
    const web = webRoutes(options.webDir);
    app.use((req, res, next) => (/^\/api(\/|$)/.test(req.path) ? next() : web(req, res, next)));
  }

  app.use("/api", async (_req, _res, next) => {
    await options.busy?.();
    next();
  });
  app.use("/api/public", publicRoutes(prisma, now, limits));
  app.use("/api", authRoutes(prisma, session));

  // Daqui para baixo, só com sessão. O funcionário vê a própria agenda.
  app.use("/api", session.require);
  app.use("/api", appointmentRoutes(prisma, now));

  // Daqui para baixo, só o dono.
  app.use("/api", requireOwner);
  app.use("/api/services", serviceRoutes(prisma));
  app.use("/api/professionals", professionalRoutes(prisma, now));
  app.use("/api/users", userRoutes(prisma));
  app.use("/api/settings", settingsRoutes(prisma));

  app.use(unknownRoute);
  app.use(errorHandler);
  return app;
}
