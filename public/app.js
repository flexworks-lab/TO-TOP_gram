const form = document.getElementById("go");
const input = document.getElementById("address");
const status = document.getElementById("status");
const frameElement = document.getElementById("view");
const homeScreen = document.getElementById("homeScreen");
const directButton = document.getElementById("openDirect");

let controller = null;
let proxyFrame = null;
let activeUrl = "";
let bootPromise = null;
let keepAliveTimer = null;

function resolveAddress(value) {
  const text = value.trim();
  if (!text) return "";
  if (/^https?:\/\//i.test(text)) return text;
  if (/^[\w-]+\.[a-z]{2,}([/:?#]|$)/i.test(text)) return "https://" + text;
  return "https://www.google.com/search?q=" + encodeURIComponent(text);
}

function waitForWorkerState(worker, timeoutMs = 15000) {
  if (!worker || worker.state === "activated") return Promise.resolve();

  return new Promise((resolve, reject) => {
    const finish = (error) => {
      clearTimeout(timeout);
      worker.removeEventListener("statechange", onChange);
      error ? reject(error) : resolve();
    };

    const onChange = () => {
      if (worker.state === "activated") finish();
      else if (worker.state === "redundant") {
        finish(new Error("The Scramjet service worker became redundant during startup."));
      }
    };

    const timeout = setTimeout(() => {
      finish(new Error("The Scramjet service worker took too long to activate."));
    }, timeoutMs);

    worker.addEventListener("statechange", onChange);
    onChange();
  });
}

function waitForController(timeoutMs = 12000) {
  if (navigator.serviceWorker.controller) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      navigator.serviceWorker.removeEventListener("controllerchange", onChange);
      reject(new Error("The service worker did not take control. Reload the page and try again."));
    }, timeoutMs);

    const onChange = () => {
      clearTimeout(timeout);
      navigator.serviceWorker.removeEventListener("controllerchange", onChange);
      resolve();
    };

    navigator.serviceWorker.addEventListener("controllerchange", onChange, { once: true });
  });
}

// Scramjet's worker can be suspended by the browser when idle. The 15-second
// ping keeps its in-memory route table alive so the next navigation still works.
function pingServiceWorker() {
  const worker = navigator.serviceWorker.controller || controller?.serviceWorkerController;
  if (!worker) return;

  try {
    worker.postMessage("keepalive");
  } catch (error) {
    console.warn("[TO-TOP_gram] Service-worker keepalive failed:", error);
  }
}

function startServiceWorkerKeepalive() {
  if (keepAliveTimer) return;

  pingServiceWorker();
  keepAliveTimer = window.setInterval(pingServiceWorker, 15000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) pingServiceWorker();
  });
  window.addEventListener("pageshow", pingServiceWorker);
}

async function startProxy() {
  if (controller && proxyFrame) return;

  if (!("serviceWorker" in navigator)) {
    throw new Error("This browser does not support service workers.");
  }

  const registration = await navigator.serviceWorker.register("/sw.js", {
    scope: "/",
    updateViaCache: "none"
  });

  // Check for a new worker on each shell load so old runtime code is replaced.
  await registration.update().catch(error => {
    console.warn("[TO-TOP_gram] Service-worker update check failed:", error);
  });

  const pendingWorker = registration.installing || registration.waiting;
  if (pendingWorker) await waitForWorkerState(pendingWorker);

  await navigator.serviceWorker.ready;
  await waitForController();

  const serviceworker = navigator.serviceWorker.controller || registration.active;
  if (!serviceworker) throw new Error("No active Scramjet service worker was found.");

  if (!window.$scramjetController?.Controller || !window.$scramjetUtils) {
    throw new Error("Scramjet runtime files did not load. Refresh the page to update them.");
  }

  const { LibcurlClient } = await import("/libcurl/index.mjs");
  const backendSetting = window.TO_TOP_PROXY_BACKEND || (location.hostname === "localhost" ? location.origin : "");
  if (!backendSetting) {
    throw new Error("The remote proxy server is not connected yet. Set its HTTPS URL in backend-config.js.");
  }
  let backend;
  try {
    backend = new URL(backendSetting);
  } catch {
    throw new Error("The proxy backend URL is invalid. Configure public/backend-config.js.");
  }
  if (!["https:", "http:"].includes(backend.protocol)) {
    throw new Error("The proxy backend must use HTTPS.");
  }
  const websocketScheme = backend.protocol === "https:" ? "wss:" : "ws:";
  const transport = new LibcurlClient({
    websocket: `${websocketScheme}//${backend.host}/wisp/`,
    // Higher parallelism than the transport defaults, without unbounded sockets.
    connections: [100, 80, 10]
  });

  const nextController = new window.$scramjetController.Controller({
    serviceworker,
    transport,
    config: {
      scramjetPath: "/scram/scramjet.js",
      wasmPath: "/scram/scramjet.wasm",
      injectPath: "/controller/controller.inject.js"
    }
  });

  await nextController.wait();

  const plugins = [];
  const utils = window.$scramjetUtils;
  if (utils.HttpCachePlugin) plugins.push(new utils.HttpCachePlugin());
  if (utils.UrlWatcherPlugin) {
    plugins.push(new utils.UrlWatcherPlugin(url => {
      try {
        const parsed = new URL(url);
        if (parsed.protocol === "http:" || parsed.protocol === "https:") {
          activeUrl = parsed.href;
          input.value = parsed.href;
        }
      } catch {
        // Ignore internal or malformed navigation notifications.
      }
    }));
  }

  const nextFrame = nextController.createFrame(frameElement, { plugins });

  // Replace obscure low-level failures with a useful message for the user.
  const tap = window.$scramjet?.Tap;
  if (tap?.tap) {
    tap.tap(nextFrame.hooks.error.request, context => {
      if (
        context.rawrequest?.destination === "document" &&
        context.error?.name !== "AbortError"
      ) {
        status.textContent = "A page request failed. Try Reload or Open directly.";
      }
    });
  }

  controller = nextController;
  proxyFrame = nextFrame;
  startServiceWorkerKeepalive();
}

async function navigate(value) {
  const target = resolveAddress(value);
  if (!target) return;

  let parsed;
  try {
    parsed = new URL(target);
  } catch {
    status.textContent = "That address is not valid.";
    return;
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    status.textContent = "Only HTTP and HTTPS websites are supported.";
    return;
  }

  status.textContent = "Connecting to " + parsed.hostname + "…";

  try {
    if (!bootPromise) {
      bootPromise = startProxy().catch(error => {
        bootPromise = null;
        throw error;
      });
    }
    await bootPromise;

    activeUrl = target;
    input.value = target;
    directButton.classList.remove("hidden");
    homeScreen.classList.add("hidden");
    frameElement.classList.remove("hidden");
    proxyFrame.go(target);
    status.textContent = "Connected to " + parsed.hostname;
  } catch (error) {
    status.textContent = "Proxy startup failed: " + error.message;
    console.error("[TO-TOP_gram] Scramjet startup failed:", error);
  }
}

form.addEventListener("submit", event => {
  event.preventDefault();
  navigate(input.value);
});

document.querySelectorAll("[data-site]").forEach(button => {
  button.addEventListener("click", () => navigate(button.dataset.site));
});

// Opens the real destination in a normal browser tab for sites whose CAPTCHA
// keys or security policies only accept their original hostname.
directButton.addEventListener("click", () => {
  if (!activeUrl) return;
  window.open(activeUrl, "_blank", "noopener");
});

document.getElementById("home").addEventListener("click", () => {
  if (frameElement.contentWindow) frameElement.src = "about:blank";
  frameElement.classList.add("hidden");
  homeScreen.classList.remove("hidden");
  directButton.classList.add("hidden");
  input.value = "";
  activeUrl = "";
  status.textContent = "Your browser workspace is ready.";
});

document.getElementById("reload").addEventListener("click", () => {
  if (proxyFrame && activeUrl) {
    pingServiceWorker();
    proxyFrame.reload();
  }
});

document.getElementById("back").addEventListener("click", () => {
  if (proxyFrame) {
    pingServiceWorker();
    proxyFrame.back();
  }
});

document.getElementById("forward").addEventListener("click", () => {
  if (proxyFrame) {
    pingServiceWorker();
    proxyFrame.forward();
  }
});

frameElement.addEventListener("load", () => {
  if (activeUrl) status.textContent = "Page loaded";
});

// The compact toolbar can slide away while leaving a small arrow tab.
const barToggle = document.getElementById("toggleBar");
barToggle.addEventListener("click", () => {
  const isHidden = document.body.classList.toggle("toolbar-hidden");
  barToggle.textContent = isHidden ? "⌄" : "⌃";
  barToggle.setAttribute("aria-expanded", String(!isHidden));
  barToggle.setAttribute("aria-label", isHidden ? "Show browser bar" : "Hide browser bar");
  barToggle.title = isHidden ? "Show browser bar" : "Hide browser bar";
});
