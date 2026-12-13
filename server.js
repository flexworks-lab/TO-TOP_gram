import { createServer } from "node:http";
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

app.disable("x-powered-by");

// Required by Scramjet for cross-origin isolation and WebAssembly features.
app.use((_req, res, next) => {
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
  next();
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
  if (req.url?.startsWith("/wisp/")) {
    wisp.routeRequest(req, socket, head);
  } else {
    socket.end();
  }
});

const port = Number(process.env.PORT) || 8080;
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
