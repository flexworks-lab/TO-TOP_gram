import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import express from "express";
import { server as wisp, logging } from "@mercuryworkshop/wisp-js/server";
import { scramjetPath } from "@mercuryworkshop/scramjet/path";

const require = createRequire(import.meta.url);
const controllerPath = dirname(require.resolve("@mercuryworkshop/scramjet-controller"));
const libcurlPath = dirname(require.resolve("@mercuryworkshop/libcurl-transport"));

const app = express();
const server = createServer(app);

logging.set_level(logging.WARN);

// Wisp carries the browser's encrypted proxy connections over WebSockets.
wisp.options.allow_udp_streams = false;
wisp.options.port_whitelist = [80, 443];
wisp.options.stream_limit_total = 100; // per connection

// Optional password gate (any username). Set PROXY_PASSWORD on public servers.
const password = process.env.PROXY_PASSWORD;
const token = password && createHash("sha256").update("session:" + password).digest("hex");
const hits = new Map();
setInterval(() => hits.clear(), 60_000).unref();

function limited(req, kind, max) {
  const ip = req.headers["x-forwarded-for"]?.split(",").pop().trim() || req.socket.remoteAddress;
  const key = kind + ip;
  hits.set(key, (hits.get(key) || 0) + 1);
  return hits.get(key) > max;
}
const hasSession = req =>
  !token || (req.headers.cookie || "").split("; ").includes("session=" + token);

app.disable("x-powered-by");

// Required by Scramjet for cross-origin isolation and WebAssembly features.
app.use((_req, res, next) => {
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
  next();
});

app.use((req, res, next) => {
  if (req.path === "/health" || hasSession(req)) return next();
  const [scheme, encoded = ""] = (req.headers.authorization || "").split(" ");
  const given = Buffer.from(encoded, "base64").toString().replace(/^[^:]*:/, "");
  if (scheme === "Basic" && given === password) {
    const secure = req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
    res.setHeader("Set-Cookie", `session=${token}; HttpOnly; SameSite=Strict; Path=/${secure}`);
    return next();
  }
  if (scheme && limited(req, "login", 10)) return res.status(429).send("Too many attempts");
  res.setHeader("WWW-Authenticate", 'Basic realm="TO-TOP_gram"');
  res.status(401).send("Password required");
});

app.get("/health", (_req, res) => {
  res.json({ ok: true, name: "TO-TOP_gram", proxy: "Scramjet" });
});

app.use(express.static("public", {
  extensions: ["html"],
  setHeaders(res, filePath) {
    if (filePath.endsWith("/sw.js")) {
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    }
  }
}));

app.use("/scram/", express.static(scramjetPath));
app.use("/controller/", express.static(controllerPath));
app.use("/libcurl/", express.static(libcurlPath));

app.get("*", (_req, res) => {
  res.sendFile("index.html", { root: "public" });
});

server.on("upgrade", (req, socket, head) => {
  if (req.url?.startsWith("/wisp/") && hasSession(req) && !limited(req, "ws", 60)) {
    wisp.routeRequest(req, socket, head);
  } else {
    socket.end();
  }
});

const port = Number(process.env.PORT) || 8080;
if (!password) console.warn("PROXY_PASSWORD is not set: anyone who can reach this server can use it.");
server.listen(port, "0.0.0.0", () => {
  console.log(`TO-TOP_gram Scramjet proxy listening on port ${port}`);
});

function shutdown() {
  console.log("Shutting down TO-TOP_gram...");
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
