import { createServer } from "node:http";
import express from "express";
import createBareServer from "@tomphttp/bare-server-node";
import { uvPath } from "@titaniumnetwork-dev/ultraviolet";
import { bareMuxPath } from "@mercuryworkshop/bare-mux";
import { bareModulePath } from "@mercuryworkshop/bare-as-module3";

const app = express();
const server = createServer();
const bare = createBareServer("/bare/");

app.disable("x-powered-by");
app.use(express.static("public", { extensions: ["html"] }));
app.use("/uv/", express.static(uvPath));
app.use("/baremux/", express.static(bareMuxPath));
app.use("/bareasmodule/", express.static(bareModulePath));

app.get("/health", (_req, res) => {
  res.json({ ok: true, name: "TO-TOP_gram Proxy" });
});

app.get("*", (_req, res) => {
  res.sendFile("index.html", { root: "public" });
});

server.on("request", (req, res) => {
  if (bare.shouldRoute(req)) {
    bare.routeRequest(req, res);
  } else {
    app(req, res);
  }
});

server.on("upgrade", (req, socket, head) => {
  if (bare.shouldRoute(req)) {
    bare.routeUpgrade(req, socket, head);
  } else {
    socket.end();
  }
});

const port = Number(process.env.PORT) || 8080;
server.listen(port, "0.0.0.0", () => {
  console.log(`TO-TOP_gram Proxy listening on port ${port}`);
});
