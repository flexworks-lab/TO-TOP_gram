# TO-TOP_gram Proxy

A browser-style web proxy built with Node.js, Express, Scramjet, and Wisp.

## Hosting layout

- **GitHub Pages** serves the public frontend and same-origin Scramjet service-worker runtime.
- **Northflank** runs the Node.js/Wisp backend remotely. Visitors do not host anything on their devices or Wi-Fi.

The backend needs a persistent Node.js service with public HTTPS and WebSocket support. Wisp uses the `/wisp/` WebSocket endpoint.

## Deploy the frontend to GitHub Pages

A GitHub Actions workflow builds the Scramjet, controller, utility, and libcurl runtime files into the Pages artifact. In repository settings, set **Pages → Build and deployment → Source → GitHub Actions**. The workflow publishes `public/`.

After creating the Northflank service, set `public/backend-config.js` to its exact public HTTPS URL:

```js
window.TO_TOP_PROXY_BACKEND = "https://YOUR-SERVICE.code.run";
```

Do not include a path or trailing slash. Commit that change; the Pages workflow will publish it.

## Deploy the backend to Northflank

1. Create a Northflank account and project.
2. Create a service from this GitHub repository, branch `main`.
3. Choose Dockerfile build and use the repository-root `Dockerfile`.
4. Expose HTTP port `8080` publicly. Northflank supports WebSockets on public HTTP services.
5. Deploy, then copy the public `code.run` URL into `public/backend-config.js` as described above.
6. Check `https://YOUR-SERVICE.code.run/health` and confirm it returns JSON with `"ok": true`.

Northflank currently advertises up to $20/month of resources on its free Sandbox plan and always-on services, but requires a valid payment method and has resource quotas. Northflank describes the Sandbox as a developer sandbox, not for production. Monitor usage and billing before making the proxy public. See [Northflank pricing](https://northflank.com/pricing) and [WebSocket networking documentation](https://northflank.com/docs/v1/application/network/networking-on-northflank).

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