# TO-TOP_gram Proxy

A browser-style web proxy built with Node.js, Express, Scramjet, and Wisp.

## Hosting

The entire app runs on **Northflank** as one remote Node.js service. This keeps the browser UI, Scramjet runtime assets, and Wisp WebSocket endpoint on the same HTTPS origin. Visitors only load the website; the proxy server runs in Northflank, not on their devices or home Wi-Fi. GitHub remains the source repository and automatically triggers deployments when the connected service is configured.

## Deploy to Northflank

1. Sign in at [Northflank](https://northflank.com/) and create a project.
2. Link GitHub and give Northflank access to `flexworks-lab/TO-TOP_gram`.
3. Create a **Combined Service** from branch `main`.
4. Select **Dockerfile** build and use `/Dockerfile` from the repository root.
5. Expose HTTP port `8080` publicly. The service listens on `0.0.0.0` and Northflank provides HTTPS and WebSocket support.
6. Add an HTTP health check for `/health` on port `8080`.
7. Deploy and open the generated HTTPS URL. Confirm `/health` returns `"ok": true`.

Northflank's current Sandbox advertises up to $20/month of free resources and always-on services, but requires a valid payment method. Northflank describes the Sandbox as a developer sandbox and says it should not be used for production. A public proxy can use bandwidth and compute quickly, so check usage and billing before sharing it widely. See [Northflank pricing](https://northflank.com/pricing), [deployment guide](https://northflank.com/docs/v1/application/getting-started/build-and-deploy-your-code), and [WebSocket networking](https://northflank.com/docs/v1/application/network/networking-on-northflank).

## Run locally

Requires Node.js 20 or newer.

```bash
npm install
npm start
```

Open http://localhost:8080.

## Features

- Browser-style address bar and navigation controls
- Search suggestions and browser controls
- Optional password gate (`PROXY_PASSWORD`)
- Scramjet service-worker proxy
- Wisp transport with libcurl
- Health endpoint at `/health`

## Limitations and safety

This is a web proxy interface, not a full Chromium browser. Some websites may block proxied or iframe-based access, and sign-in, video, CAPTCHA challenges, and other site features may vary. The app does not solve or bypass CAPTCHA challenges. Do not enter sensitive credentials or use this for private accounts. Only access websites you are authorized to use.

A public proxy can be abused and may consume bandwidth quickly. Keep resource limits in place, monitor usage, and do not assume the free allowance will cover heavy traffic.