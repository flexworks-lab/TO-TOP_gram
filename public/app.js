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

function resolveAddress(value) {
  const text = value.trim();
  if (!text) return "";
  if (/^https?:\/\//i.test(text)) return text;
  if (/^[\w-]+\.[a-z]{2,}([/:?#]|$)/i.test(text)) return "https://" + text;
  return "https://www.google.com/search?q=" + encodeURIComponent(text);
}

function waitForWorkerState(worker) {
  if (!worker || worker.state === "activated") return Promise.resolve();
  return new Promise((resolve, reject) => {
    const onChange = () => {
      if (worker.state === "activated") {
        worker.removeEventListener("statechange", onChange);
        resolve();
      } else if (worker.state === "redundant") {
        worker.removeEventListener("statechange", onChange);
        reject(new Error("The Scramjet service worker could not activate."));
      }
    };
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

async function startProxy() {
  if (controller && proxyFrame) return;

  if (!("serviceWorker" in navigator)) {
    throw new Error("This browser does not support service workers.");
  }

  const registration = await navigator.serviceWorker.register("/sw.js", {
    scope: "/",
    updateViaCache: "none"
  });

  // Force a fresh check so browsers replace any older proxy worker.
  await registration.update().catch(() => {});
  const installingWorker = registration.installing;
  if (installingWorker) await waitForWorkerState(installingWorker);

  await navigator.serviceWorker.ready;
  await waitForController();

  const serviceworker = navigator.serviceWorker.controller || registration.active;
  if (!serviceworker) throw new Error("No active Scramjet service worker was found.");

  const { LibcurlClient } = await import("/libcurl/index.mjs");
  controller = new window.$scramjetController.Controller({
    serviceworker,
    transport: new LibcurlClient({
      websocket: location.origin.replace(/^http/, "ws") + "/wisp/"
    })
  });

  await controller.wait();
  proxyFrame = controller.createFrame(frameElement);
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

// Opens the real destination in a normal browser tab. This is the reliable
// fallback for sites whose CAPTCHA keys only accept their own hostname.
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
  if (proxyFrame && activeUrl) proxyFrame.reload();
});

document.getElementById("back").addEventListener("click", () => {
  if (proxyFrame) proxyFrame.back();
});

document.getElementById("forward").addEventListener("click", () => {
  if (proxyFrame) proxyFrame.forward();
});

frameElement.addEventListener("load", () => {
  if (activeUrl) status.textContent = "Page loaded";
});

// The compact browser bar can slide away while leaving a small arrow tab.
const barToggle = document.getElementById("toggleBar");
barToggle.addEventListener("click", () => {
  const isHidden = document.body.classList.toggle("toolbar-hidden");
  barToggle.textContent = isHidden ? "⌄" : "⌃";
  barToggle.setAttribute("aria-expanded", String(!isHidden));
  barToggle.setAttribute("aria-label", isHidden ? "Show browser bar" : "Hide browser bar");
  barToggle.title = isHidden ? "Show browser bar" : "Hide browser bar";
});
