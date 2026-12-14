(() => {
  const dialog = document.getElementById("nova-contact-dialog");
  const form = document.getElementById("nova-contact-form");
  if (!dialog || !form) return;
  const status = document.getElementById("nova-contact-status");
  let returnFocus = null;
  document.addEventListener("click", event => {
    const open = event.target.closest("[data-contact-open]");
    if (open) {
      returnFocus = open;
      if (!dialog.open) dialog.showModal();
      dialog.querySelector("input[name=name]")?.focus();
      return;
    }
    if (event.target.closest("[data-contact-close]") || event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => returnFocus?.focus());
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const submit = form.querySelector('button[type="submit"]');
    const data = Object.fromEntries(new FormData(form).entries());
    status.textContent = "Sending your message…";
    status.dataset.state = "";
    submit.disabled = true;
    try {
      const response = await fetch("/contact", { method: "POST", headers: { "Content-Type": "application/json", "Accept": "application/json" }, body: JSON.stringify(data) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) throw new Error(result.message || "Message could not be sent. Please try again.");
      form.reset();
      status.textContent = "Message sent. Thanks for reaching out.";
      status.dataset.state = "success";
    } catch (error) {
      status.textContent = error.message || "Message delivery failed. Please try again later.";
      status.dataset.state = "error";
    } finally { submit.disabled = false; }
  });
})();
