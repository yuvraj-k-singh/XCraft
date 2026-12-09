(() => {
  "use strict";
  const form = document.querySelector("#newsletterForm");
  const message = document.querySelector("#newsletterMessage");
  if (!form || !message) return;

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const emailInput = document.querySelector("#email");
    const email = emailInput ? emailInput.value.trim() : "";
    if (!email || !emailInput.checkValidity()) {
      if (emailInput) emailInput.reportValidity();
      return;
    }
    message.textContent = "Your email is valid, but newsletter subscriptions are not connected yet.";
    message.style.color = "#ed35e8";
    // Keep the address in the field because no subscription service is connected.
  });
})();
