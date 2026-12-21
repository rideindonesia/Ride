// RIDE API Server — build trigger 2026-04-24c
import express, { type Express, type Request, type Response, type NextFunction } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import whatsappWebhookRouter from "./routes/whatsappWebhook";
import { logger } from "./lib/logger";
import { cookieParserMw, sessionMw } from "./lib/session";
import { trackLastActive } from "./middlewares/lastActive";
import path from "path";

if (!process.env.SESSION_SECRET) {
  throw new Error("SESSION_SECRET must be set");
}

const app: Express = express();

app.set("trust proxy", 1);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors({ origin: true, credentials: true }));
app.use("/api/whatsapp/webhook", express.raw({ type: "application/json", limit: "2mb" }), whatsappWebhookRouter);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParserMw);
app.use(sessionMw);
app.use(trackLastActive);

app.use("/uploads", express.static(path.resolve(process.cwd(), "uploads")));
app.use("/api/uploads", express.static(path.resolve(process.cwd(), "uploads")));
app.use("/api", router);

// Digital Asset Links — harus memuat fingerprint sertifikat APK aktif agar TWA
// dapat membuka domain tanpa address bar. Pertahankan fingerprint lama untuk kompatibilitas.
app.get("/.well-known/assetlinks.json", (_req, res) => {
  res.setHeader("Content-Type", "application/json");
  res.json([
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: "id.ride.superapp",
        sha256_cert_fingerprints: [
          "EB:0A:23:68:94:E7:B5:79:FE:C2:0F:FA:3A:AC:B4:AB:B8:FC:A5:A9:87:37:E9:C8:09:79:D8:12:F9:7D:D7:3D",
          "1B:16:63:19:F8:3F:FE:F6:69:15:1D:5A:FE:F7:CC:31:BC:79:D5:A6:29:7A:01:49:D6:A4:C9:83:C4:5C:41:0D"
        ],
      },
    },
  ]);
});

const frontendDist = path.resolve(process.cwd(), "public");
const adminDist = path.resolve(process.cwd(), "public/admin");

// Middleware: no-cache for HTML, 1-year immutable for hashed assets
function noCacheHtml(_req: Request, res: Response, next: NextFunction) {
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  next();
}

// Force Android TWA / browser clients to revalidate the service worker after a release.
app.use("/sw.js", (_req: Request, res: Response, next: NextFunction) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Service-Worker-Allowed", "/");
  next();
});

app.use("/admin/assets", express.static(path.join(adminDist, "assets"), { maxAge: "1y", immutable: true }));
app.use("/admin", express.static(adminDist, { index: false }));
app.get("/admin/{*path}", noCacheHtml, (_req, res) => {
  res.sendFile(path.join(adminDist, "index.html"));
});

app.use("/assets", express.static(path.join(frontendDist, "assets"), { maxAge: "1y", immutable: true }));
app.use(express.static(frontendDist, { index: false }));
app.get("/{*path}", noCacheHtml, (_req, res) => {
  res.sendFile(path.join(frontendDist, "index.html"));
});

export default app;
