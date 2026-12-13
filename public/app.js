const form = document.getElementById("go");
const input = document.getElementById("address");
const status = document.getElementById("status");
const frame = document.getElementById("view");
const homeScreen = document.getElementById("homeScreen");
const connection = new BareMux.BareMuxConnection("/baremux/worker.js");
const bareUrl = location.origin + "/bare/";
const history = [];
let historyPosition = -1;
let activeUrl = "";

function resolveAddress(value) {
  const text = value.trim();
  if (!text) return "";
  if (/^https?:\/\//i.test(text)) return text;
  if (/^[\w-]+\.[a-z]{2,}([/:?#]|$)/i.test(text)) return "https://" + text;
  return "https://www.google.com/search?q=" + encodeURIComponent(text);
}

async function startProxy() {
  if (!("serviceWorker" in navigator)) throw new Error("Service workers are not supported in this browser.");
  if (!await connection.getTransport()) {
    await connection.setTransport("/bareasmodule/index.mjs", [bareUrl]);
  }
  await navigator.serviceWorker.register("/uv/sw.js", { scope: "/" });
  await navigator.serviceWorker.ready;
}

async function navigate(value, record = true) {
  const target = resolveAddress(value);
  if (!target) return;
  let parsed;
  try { parsed = new URL(target); } catch { status.textContent = "That address is not valid."; return; }
  if (!["http:", "https:"].includes(parsed.protocol)) {
    status.textContent = "Only HTTP and HTTPS websites are supported.";
    return;
  }
  status.textContent = "Connecting to " + parsed.hostname + "…";
  try {
    await startProxy();
    activeUrl = target;
    input.value = target;
    homeScreen.classList.add("hidden");
    frame.classList.remove("hidden");
    frame.src = __uv$config.prefix + __uv$config.encodeUrl(target);
    if (record) {
      history.splice(historyPosition + 1);
      history.push(target);
      historyPosition = history.length - 1;
    }
    status.textContent = "Connected";
  } catch (error) {
    status.textContent = "Proxy startup failed: " + error.message;
  }
}

form.addEventListener("submit", event => {
  event.preventDefault();
  navigate(input.value);
});
document.querySelectorAll("[data-site]").forEach(button => {
  button.addEventListener("click", () => navigate(button.dataset.site));
});
document.getElementById("home").addEventListener("click", () => {
  frame.src = "about:blank";
  frame.classList.add("hidden");
  homeScreen.classList.remove("hidden");
  input.value = "";
  activeUrl = "";
  status.textContent = "Your browser workspace is ready.";
});
document.getElementById("reload").addEventListener("click", () => {
  if (activeUrl) navigate(activeUrl, false);
});
document.getElementById("back").addEventListener("click", () => {
  if (historyPosition > 0) {
    historyPosition--;
    navigate(history[historyPosition], false);
  }
});
document.getElementById("forward").addEventListener("click", () => {
  if (historyPosition < history.length - 1) {
    historyPosition++;
    navigate(history[historyPosition], false);
  }
});
frame.addEventListener("load", () => {
  if (activeUrl) status.textContent = "Page loaded";
});