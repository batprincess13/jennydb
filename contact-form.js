/* Branding-only contact forms: send through the isolated Hostinger/Resend API. */
(() => {
  const endpoint = "https://jennyforms.shopandhire.net/contact.php";
  for (const form of document.querySelectorAll('form[data-branding-contact]')) {
    const button = form.querySelector('button[type="submit"]');
    const feedback = form.querySelector('[data-form-feedback]');
    if (!button || !feedback || !window.fetch || !window.FormData || !window.URLSearchParams) continue;
    let sending = false, priorBody = "", requestId = "";
    const setFeedback = (message, state) => {
      feedback.hidden = false;
      feedback.dataset.state = state;
      feedback.textContent = message;
    };
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (sending || !form.reportValidity()) return;
      const data = new URLSearchParams(new FormData(form));
      const bodyKey = data.toString();
      if (bodyKey !== priorBody || !requestId) {
        requestId = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() :
          "branding-" + Date.now() + "-" + Math.random().toString(36).slice(2);
        priorBody = bodyKey;
      }
      data.set("requestId", requestId);
      sending = true;
      button.disabled = true;
      form.setAttribute("aria-busy", "true");
      setFeedback("Sending your message…", "pending");
      const controller = typeof AbortController === "function" ? new AbortController() : null;
      const timeout = controller ? setTimeout(() => controller.abort(), 16000) : null;
      try {
        const response = await fetch(endpoint, {
          method: "POST", body: data, headers: {Accept: "application/json"},
          ...(controller ? {signal: controller.signal} : {})
        });
        const result = await response.json();
        if (!response.ok || result.ok !== true) {
          setFeedback(result.message || "Your message wasn't confirmed. Please try again or reach out on LinkedIn.", "error");
          return;
        }
        setFeedback("Your message has been sent. Jenny will respond by email.", "success");
        if (new URLSearchParams(new FormData(form)).toString() === bodyKey) form.reset();
        priorBody = ""; requestId = "";
      } catch {
        setFeedback("Your message could not be confirmed. Your details are still here; please retry or contact Jenny on LinkedIn.", "error");
      } finally {
        if (timeout !== null) clearTimeout(timeout);
        sending = false;
        button.disabled = false;
        form.removeAttribute("aria-busy");
      }
    });
  }
})();
