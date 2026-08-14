import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { cookieParser } from "./lib/session";
import { getFrontendOrigin } from "./lib/youtube-oauth";

if (!process.env["SESSION_SECRET"]) {
  throw new Error("SESSION_SECRET environment variable is required");
}

const app: Express = express();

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

// Restrict CORS: only the frontend origin may send credentialed requests.
// For non-credentialed requests (status checks, health), all origins are fine.
const allowedOrigin = (() => {
  try { return getFrontendOrigin(); } catch { return null; }
})();

app.use(
  cors({
    origin(origin, callback) {
      // Same-origin requests (no Origin header) or the known frontend origin
      if (!origin || origin === allowedOrigin) {
        callback(null, true);
      } else {
        // Cross-origin requests without credentials are still allowed (status/health)
        callback(null, false);
      }
    },
    credentials: true,
  }),
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Parse cookies — required for the stateless signed owner-session cookie
app.use(cookieParser());

app.use("/api", router);

export default app;
