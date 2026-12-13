# TO-TOP_gram Proxy

A dark browser-style web proxy built with Node.js, Express, Scramjet, and Wisp.

## Run locally

Requires Node.js 20 or newer.

```bash
npm install
npm start
```

Open http://localhost:8080.

## Deploy on Render

The repository includes a `render.yaml` Blueprint. Connect this repository to Render and create the service from the Blueprint. It runs as a Node web service and uses the Ohio region. The proxy server requires WebSocket upgrade support for proxied sites that use WebSockets.

## Current features

- Browser-style address bar and navigation controls
- Choice of search engine, tabs, bookmarks, history, fullscreen
- Optional password (`PROXY_PASSWORD`), rate limits, ports 80/443 only
- Shortcuts: Alt+T new tab, Alt+W close tab, Alt+L address bar
- Scramjet service-worker proxy
- Wisp transport with libcurl
- Responsive dark interface
- Render deployment configuration and health endpoint

## Limitations and safety

This is a web proxy interface, not a full Chromium browser. Some websites may block proxied or iframe-based access, and sign-in, video, CAPTCHA challenges, and other site features may vary. The app does not solve or bypass CAPTCHA challenges. Do not enter sensitive credentials or use this for private accounts. Only access websites you are authorized to use.

Scramjet and Wisp are third-party projects. Review their maintenance status and licenses before operating a public service.
