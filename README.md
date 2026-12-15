# TO-TOP_gram Proxy

A dark browser-style web proxy built with Node.js, Express, Scramjet, and Wisp.

## Hosting

The Render deployment configuration has been removed. The app needs a persistent Node.js host with WebSocket upgrade support because Wisp carries proxied traffic over `/wisp/`.

A possible no-monthly-compute-cost host is **Oracle Cloud Always Free Compute**. It provides eligible VM resources that remain free within the published limits, but account signup requires a credit/debit card for identity verification. A VM also needs HTTPS configured before browser service workers will work correctly. See Oracle's [Always Free resources](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) and [Free Tier FAQ](https://www.oracle.com/cloud/free/faq/).

Do not deploy this app to a generic edge Worker without porting the Wisp server: this project currently uses a normal Node.js HTTP server and WebSocket upgrade handler.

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
