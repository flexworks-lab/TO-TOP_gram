const form = document.getElementById("go");
const input = document.getElementById("address");
const status = document.getElementById("status");
const homeScreen = document.getElementById("homeScreen");
const directButton = document.getElementById("openDirect");
const tabStrip = document.getElementById("tabs");
const tabViews = document.getElementById("tabViews");

let controller = null;
let bootPromise = null;
let keepAliveTimer = null;
let tabs = [];
let activeTabId = null;
let nextTabId = 1;

function getActiveTab() {
  return tabs.find(tab => tab.id === activeTabId) || null;
}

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
    const finish = error => {
      clearTimeout(timeout);
      worker.removeEventListener("statechange", onChange);
      error ? reject(error) : resolve();
    };
    const onChange = () => {
      if (worker.state === "activated") finish();
      else if (worker.state === "redundant") finish(new Error("The Scramjet service worker became redundant during startup."));
    };
    const timeout = setTimeout(() => finish(new Error("The Scramjet service worker took too long to activate.")), timeoutMs);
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

function pingServiceWorker() {
  const worker = navigator.serviceWorker.controller || controller?.serviceWorkerController;
  if (!worker) return;
  try { worker.postMessage("keepalive"); }
  catch (error) { console.warn("[TO-TOP_gram] Service-worker keepalive failed:", error); }
}

function startServiceWorkerKeepalive() {
  if (keepAliveTimer) return;
  pingServiceWorker();
  keepAliveTimer = window.setInterval(pingServiceWorker, 15000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) pingServiceWorker(); });
  window.addEventListener("pageshow", pingServiceWorker);
}

async function startProxy() {
  if (controller) return;
  if (!("serviceWorker" in navigator)) throw new Error("This browser does not support service workers.");

  const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  await registration.update().catch(error => console.warn("[TO-TOP_gram] Service-worker update check failed:", error));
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
  const scheme = location.protocol === "https:" ? "wss:" : "ws:";
  const transport = new LibcurlClient({
    websocket: `${scheme}//${location.host}/wisp/`,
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
  controller = nextController;
  startServiceWorkerKeepalive();
}

function createTab(options = {}) {
  const tab = {
    id: nextTabId++,
    title: options.title || "New tab",
    url: options.url || "",
    frameElement: document.createElement("iframe"),
    homeElement: homeScreen.cloneNode(true),
    proxyFrame: null
  };
  tab.homeElement.classList.remove("hidden");
  homeScreen.classList.add("hidden");
  tab.homeElement.removeAttribute("id");
  tab.homeElement.id = `tab-home-${tab.id}`;
  tab.frameElement.id = `tab-frame-${tab.id}`;
  tab.homeElement.classList.add("tab-home");
  tab.homeElement.querySelector("#status").id = `status-${tab.id}`;
  tab.homeElement.querySelectorAll("[data-site]").forEach(button => {
    button.addEventListener("click", () => navigate(button.dataset.site));
  });
  tabViews.appendChild(tab.homeElement);
  tab.frameElement.title = "Proxied website";
  tab.frameElement.className = "tab-frame tab-frame-inactive";
  tab.frameElement.setAttribute("allow", "autoplay; clipboard-read; clipboard-write; encrypted-media; fullscreen; picture-in-picture");
  tabViews.appendChild(tab.frameElement);
  tabs.push(tab);
  activateTab(tab.id);
  renderTabs();
  return tab;
}

function renderTabs() {
  tabStrip.replaceChildren();
  tabs.forEach(tab => {
    const item = document.createElement("div");
    item.className = "tab" + (tab.id === activeTabId ? " active" : "");
    item.title = tab.url || "New tab";
    item.setAttribute("role", "presentation");
    const select = document.createElement("button");
    select.className = "tab-select";
    select.type = "button";
    select.setAttribute("role", "tab");
    select.setAttribute("aria-selected", String(tab.id === activeTabId));
    select.setAttribute("aria-controls", tab.url ? `tab-frame-${tab.id}` : `tab-home-${tab.id}`);
    select.textContent = tab.title;
    select.addEventListener("click", () => activateTab(tab.id));
    const close = document.createElement("button");
    close.className = "tab-close";
    close.type = "button";
    close.setAttribute("aria-label", "Close tab");
    close.textContent = "×";
    close.addEventListener("click", event => {
      event.stopPropagation();
      closeTab(tab.id);
    });
    item.append(select, close);
    tabStrip.appendChild(item);
  });
  const add = document.createElement("button");
  add.className = "new-tab";
  add.type = "button";
  add.title = "New tab";
  add.setAttribute("aria-label", "New tab");
  add.textContent = "+";
  add.addEventListener("click", () => createTab());
  tabStrip.appendChild(add);
}

function activateTab(id) {
  const tab = tabs.find(item => item.id === id);
  if (!tab) return;
  activeTabId = id;
  // Only the selected tab's home or page is visible. Keep inactive proxy
  // iframes mounted so switching tabs does not reset their browsing context.
  tabs.forEach(item => {
    const isActive = item.id === id;
    const hasPage = Boolean(item.proxyFrame && item.url);
    item.homeElement.classList.toggle("hidden", !isActive || hasPage);
    item.frameElement.classList.toggle("tab-frame-inactive", !isActive || !hasPage);
  });
  const hasPage = Boolean(tab.proxyFrame && tab.url);
  directButton.classList.toggle("hidden", !hasPage);
  input.value = tab.url;
  const tabStatus = tab.homeElement.querySelector("[id^=status-]");
  if (tabStatus) tabStatus.textContent = hasPage ? "Ready · " + new URL(tab.url).hostname : "Your browser workspace is ready.";
  renderTabs();
}

function closeTab(id) {
  const index = tabs.findIndex(tab => tab.id === id);
  if (index < 0) return;
  const wasActive = tabs[index].id === activeTabId;
  const [removed] = tabs.splice(index, 1);
  removed.frameElement.remove();
  removed.homeElement.remove();

  if (!tabs.length) {
    createTab();
    return;
  }
  if (wasActive) activateTab(tabs[Math.min(index, tabs.length - 1)].id);
  else renderTabs();
}

// Browser-style tab shortcuts: Ctrl+Tab / Ctrl+Shift+Tab and Ctrl+1…8.
document.addEventListener("keydown", event => {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
  if (event.key === "Tab" && tabs.length > 1) {
    event.preventDefault();
    const current = tabs.findIndex(tab => tab.id === activeTabId);
    const direction = event.shiftKey ? -1 : 1;
    activateTab(tabs[(current + direction + tabs.length) % tabs.length].id);
  } else if (/^[1-8]$/.test(event.key)) {
    const tab = tabs[Number(event.key) - 1];
    if (tab) {
      event.preventDefault();
      activateTab(tab.id);
    }
  }
});

async function navigate(value) {
  const target = resolveAddress(value);
  if (!target) return;
  let parsed;
  try { parsed = new URL(target); }
  catch { status.textContent = "That address is not valid."; return; }
  if (!["http:", "https:"].includes(parsed.protocol)) {
    status.textContent = "Only HTTP and HTTPS websites are supported.";
    return;
  }

  let tab = getActiveTab();
  if (!tab) tab = createTab();
  const setStatus = message => {
    const current = tab.homeElement.querySelector("[id^=status-]");
    if (current) current.textContent = message;
  };
  setStatus("Connecting to " + parsed.hostname + "…");
  try {
    if (!bootPromise) bootPromise = startProxy().catch(error => { bootPromise = null; throw error; });
    await bootPromise;
    if (!tab.proxyFrame) {
      const plugins = [];
      const utils = window.$scramjetUtils;
      if (utils.HttpCachePlugin) plugins.push(new utils.HttpCachePlugin());
      if (utils.UrlWatcherPlugin) {
        plugins.push(new utils.UrlWatcherPlugin(url => {
          try {
            const changed = new URL(url);
            if (changed.protocol === "http:" || changed.protocol === "https:") {
              tab.url = changed.href;
              tab.title = changed.hostname;
              if (tab.id === activeTabId) input.value = changed.href;
              renderTabs();
            }
          } catch {}
        }));
      }
      tab.proxyFrame = controller.createFrame(tab.frameElement, { plugins });
      const tap = window.$scramjet?.Tap;
      if (tap?.tap) {
        tap.tap(tab.proxyFrame.hooks.error.request, context => {
          if (context.rawrequest?.destination === "document" && context.error?.name !== "AbortError" && tab.id === activeTabId) {
            setStatus("A page request failed. Try Reload or Open directly.");
          }
        });
      }
    }
    tab.url = target;
    tab.title = parsed.hostname;
    // Do not steal focus back if the user switched tabs while this page was connecting.
    if (tab.id === activeTabId) activateTab(tab.id);
    tab.proxyFrame.go(target);
    if (tab.id === activeTabId) input.value = target;
    setStatus("Connected to " + parsed.hostname);
  } catch (error) {
    setStatus("Proxy startup failed: " + error.message);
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

directButton.addEventListener("click", () => {
  const tab = getActiveTab();
  if (tab?.url) window.open(tab.url, "_blank", "noopener");
});

document.getElementById("home").addEventListener("click", () => {
  const tab = getActiveTab();
  if (!tab) return;
  tab.url = "";
  tab.title = "New tab";
  if (tab.frameElement.contentWindow) tab.frameElement.src = "about:blank";
  tab.proxyFrame = null;
  activateTab(tab.id);
});

document.getElementById("reload").addEventListener("click", () => {
  const tab = getActiveTab();
  if (tab?.proxyFrame) { pingServiceWorker(); tab.proxyFrame.reload(); }
});
document.getElementById("back").addEventListener("click", () => {
  const tab = getActiveTab();
  if (tab?.proxyFrame) { pingServiceWorker(); tab.proxyFrame.back(); }
});
document.getElementById("forward").addEventListener("click", () => {
  const tab = getActiveTab();
  if (tab?.proxyFrame) { pingServiceWorker(); tab.proxyFrame.forward(); }
});

const barToggle = document.getElementById("toggleBar");
barToggle.addEventListener("click", () => {
  const isHidden = document.body.classList.toggle("toolbar-hidden");
  barToggle.textContent = isHidden ? "⌄" : "⌃";
  barToggle.setAttribute("aria-expanded", String(!isHidden));
  barToggle.setAttribute("aria-label", isHidden ? "Show browser bar" : "Hide browser bar");
  barToggle.title = isHidden ? "Show browser bar" : "Hide browser bar";
});

createTab();
