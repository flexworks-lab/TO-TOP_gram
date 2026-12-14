import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import express from "express";
import { server as wisp, logging } from "@mercuryworkshop/wisp-js/server";
import { scramjetPath } from "@mercuryworkshop/scramjet/path";

const require = createRequire(import.meta.url);
const controllerPath = dirname(require.resolve("@mercuryworkshop/scramjet-controller"));
const utilsPath = dirname(require.resolve("@mercuryworkshop/scramjet-utils"));
const libcurlPath = dirname(require.resolve("@mercuryworkshop/libcurl-transport"));

const app = express();
const server = createServer(app);

logging.set_level(logging.WARN);

// Wisp carries browser proxy connections over WebSockets.
// Keep resource limits finite so one browser cannot exhaust the Render instance.
wisp.options.allow_tcp_streams = true;
wisp.options.allow_udp_streams = false;
wisp.options.allow_private_ips = false;
wisp.options.allow_loopback_ips = false;
wisp.options.port_whitelist = [80, 443];
wisp.options.stream_limit_total = 128;
wisp.options.stream_limit_per_host = 16;

// Optional password gate. Configure PROXY_PASSWORD in Render for a private instance.
const password = process.env.PROXY_PASSWORD;
const token = password && createHash("sha256").update("session:" + password).digest("hex");
const hits = new Map();

setInterval(() => hits.clear(), 60_000).unref();

function limited(req, kind, max) {
  const forwarded = req.headers["x-forwarded-for"];
  const ip = (forwarded ? forwarded.split(",")[0].trim() : req.socket.remoteAddress) || "unknown";
  const key = kind + ":" + ip;
  const count = (hits.get(key) || 0) + 1;
  if (hits.size > 10000) hits.clear();
  hits.set(key, count);
  return count > max;
}

const hasSession = req =>
  !token || (req.headers.cookie || "").split(/;\s*/).includes("session=" + token);

app.disable("x-powered-by");

// Required by Scramjet for cross-origin isolation and WebAssembly features.
app.use((_req, res, next) => {
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
  res.setHeader("Origin-Agent-Cluster", "?1");
  next();
});

// Check the optional password gate before serving the shell or runtime files.
app.use((req, res, next) => {
  if (req.path === "/health" || hasSession(req)) return next();

  const [scheme, encoded = ""] = (req.headers.authorization || "").split(" ");
  const given = Buffer.from(encoded, "base64").toString("utf8").replace(/^[^:]*:/, "");

  if (scheme === "Basic" && given === password) {
    const forwardedProto = String(req.headers["x-forwarded-proto"] || "");
    const secure = forwardedProto.split(",")[0].trim() === "https" ? "; Secure" : "";
    res.setHeader("Set-Cookie", `session=${token}; HttpOnly; SameSite=Strict; Path=/${secure}`);
    return next();
  }

  if (scheme && limited(req, "login", 10)) {
    return res.status(429).send("Too many attempts. Please try again shortly.");
  }

  res.setHeader("WWW-Authenticate", 'Basic realm="TO-TOP_gram"');
  return res.status(401).send("Password required");
});

app.get("/health", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({
    ok: true,
    name: "TO-TOP_gram",
    engine: "Scramjet 2.1.0",
    controller: "0.1.0",
    transport: "Libcurl 2.0.6",
    tunnel: "Wisp 0.5.4"
  });
});

const runtimeStaticOptions = {
  setHeaders(res) {
    // Keep core, controller, and transport builds in sync after deployments.
    res.setHeader("Cache-Control", "no-cache, must-revalidate");
  }
};

app.use(express.static("public", {
  extensions: ["html"],
  setHeaders(res, filePath) {
    if (filePath.endsWith("/sw.js") || filePath.endsWith("/app.js")) {
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    }
  }
}));

app.use("/scram/", express.static(scramjetPath, runtimeStaticOptions));
app.use("/controller/", express.static(controllerPath, runtimeStaticOptions));
app.use("/utils/", express.static(utilsPath, runtimeStaticOptions));
app.use("/libcurl/", express.static(libcurlPath, runtimeStaticOptions));

app.get("*", (_req, res) => {
  res.setHeader("Cache-Control", "no-cache");
  res.sendFile("index.html", { root: "public" });
});

// Only accept the exact Wisp endpoint. Normalize req.url before passing it
// into Wisp so query strings or absolute-form targets cannot confuse routing.
server.on("upgrade", (req, socket, head) => {
  let requestPath = "";
  try {
    requestPath = new URL(req.url || "/", "http://localhost").pathname;
  } catch {
    socket.destroy();
    return;
  }

  if (requestPath !== "/wisp/" || !hasSession(req)) {
    socket.end();
    return;
  }

  req.url = requestPath;
  socket.setNoDelay(true);
  socket.setKeepAlive(true, 30_000);
  socket.on("error", error => {
    // Client disconnects and network resets are normal for long-lived proxy sockets.
    if (!["ECONNRESET", "EPIPE", "ETIMEDOUT"].includes(error.code)) {
      console.warn("[Wisp] Socket error:", error.code || error.message);
    }
  });

  try {
    wisp.routeRequest(req, socket, head);
  } catch (error) {
    console.error("[Wisp] WebSocket upgrade failed:", error?.message || error);
    socket.destroy();
  }
});

server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;
server.requestTimeout = 120_000;

const port = Number(process.env.PORT) || 8080;
if (!password) {
  console.warn("PROXY_PASSWORD is not set: anyone who can reach this server can use it.");
}

server.listen(port, "0.0.0.0", () => {
  console.log(`TO-TOP_gram Scramjet proxy listening on port ${port}`);
});

function shutdown() {
  console.log("Shutting down TO-TOP_gram...");
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
