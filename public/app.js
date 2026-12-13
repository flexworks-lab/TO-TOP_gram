const form = document.getElementById("go");
const input = document.getElementById("address");
const status = document.getElementById("status");

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const value = input.value.trim();
  if (!value) return;
  const target = /^[a-z]+:\/\//i.test(value) ? value :
    /^[\w-]+\.[a-z]{2,}/i.test(value) ? "https://" + value :
    "https://www.google.com/search?q=" + encodeURIComponent(value);
  try {
    const url = new URL(target);
    status.textContent = "Ready to open " + url.hostname + ".";
    status.classList.add("active");
  } catch {
    status.textContent = "Enter a valid website address.";
  }
});