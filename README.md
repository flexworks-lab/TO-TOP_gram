# TO-TOP_gram Proxy

A browser-style web proxy built with Node.js, Express, Scramjet, and Wisp.

## Hosting

The entire app runs as **one remote Render web service**. This keeps the browser UI, Scramjet runtime assets, and Wisp WebSocket endpoint on the same HTTPS origin. Visitors only load the website; the proxy server runs on Render, not on their devices or home Wi-Fi. GitHub remains the source repository and Render can automatically deploy new commits from the connected branch.

## Deploy to Render

1. Sign in to [Render](https://render.com/) and choose **New → Web Service**.
2. Connect GitHub and select `flexworks-lab/TO-TOP_gram`.
3. Choose branch `main`.
4. Set the runtime/build method to **Docker** (use the repository's root `Dockerfile`).
5. Leave the Dockerfile path as `./Dockerfile` and the root directory blank.
6. Create the service. The app listens on Render's assigned `PORT` (falling back to `8080`) and binds to `0.0.0.0`.
7. In the service's Health Check Path setting, enter `/health`.
8. Deploy and open the generated HTTPS URL. Confirm that `/health` returns `{"ok":true}` (or equivalent JSON with `ok: true`).

Keep the frontend and Wisp WebSocket endpoint on this same Render service and origin. Do not host the frontend separately on GitHub Pages: the proxy transport is configured to use the current site's hostname.

Render's free web services may spin down after inactivity and have usage limits. Check the current [Render pricing](https://render.com/pricing) and [Docker deployment documentation](https://render.com/docs/docker) before choosing a plan. A public proxy can consume bandwidth and compute quickly, so monitor usage and billing before sharing it widely.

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

A public proxy can be abused and may consume bandwidth quickly. Keep resource limits in place, monitor usage, and do not assume a free allowance will cover heavy traffic.