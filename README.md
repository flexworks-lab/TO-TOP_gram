# TO-TOP_gram Proxy

A dark browser-style web proxy built with Node.js, Express, Scramjet, and Wisp.

## Deploy free on Koyeb

The proxy and browser interface run together as one Node.js web service. Koyeb supports WebSockets, which the Wisp transport requires.

1. Create a Koyeb account and choose **Create App**.
2. Select **GitHub** and connect `flexworks-lab/TO-TOP_gram`.
3. Choose the `main` branch and the repository root.
4. Select the **Node.js buildpack**.
5. Set the build command to `npm install` and the run command to `npm start`.
6. Add the environment variable `PROXY_PASSWORD` with a password you choose.
7. Choose the **Free** instance in Washington, D.C., then deploy.

Koyeb supplies HTTPS and the `PORT` environment variable automatically. The app listens on that port and serves both the UI and the `/wisp/` WebSocket endpoint from the same hostname. Do not split the frontend and Wisp server across separate hosts.

### Free-instance limits

Koyeb's free web instance currently includes 512 MB RAM, 0.1 vCPU, and 2 GB SSD. It is intended for testing and hobby use, and it scales to zero after one hour without traffic. The first visit after idle time can therefore take longer while the service starts. Proxying video and multiple heavy pages may exceed this small instance's performance.

Check Koyeb's current [instance limits](https://www.koyeb.com/docs/reference/instances) and [pricing FAQ](https://www.koyeb.com/docs/faqs/pricing) before deploying; free-tier eligibility and limits can change.

## Run locally

Requires Node.js 20 or newer.

```bash
npm install
npm start
```

Open http://localhost:8080.

## Current features

- Browser-style address bar and navigation controls
- Choice of search engine, tabs, bookmarks, history, fullscreen
- Optional password (`PROXY_PASSWORD`), rate limits, ports 80/443 only
- Scramjet service-worker proxy
- Wisp transport with libcurl
- Responsive dark interface
- Health endpoint at `/health`

## Limitations and safety

This is a web proxy interface, not a full Chromium browser. Some websites may block proxied or iframe-based access, and sign-in, video, CAPTCHA challenges, and other site features may vary. The app does not solve or bypass CAPTCHA challenges. Do not enter sensitive credentials or use this for private accounts. Only access websites you are authorized to use.

Scramjet and Wisp are third-party projects. Review their maintenance status and licenses before operating a public service.
