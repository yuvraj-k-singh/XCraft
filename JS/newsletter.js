
const newsletterForm = document.querySelector("#newsletterForm");
const newsletterMessage = document.querySelector("#newsletterMessage");

newsletterForm.addEventListener("submit", (e) => {
    e.preventDefault();

    const email = document.querySelector("#email").value.trim();

    if (!email) return;

    newsletterMessage.textContent =
        "Form validated! Connect an email service to complete your subscription.";

    newsletterMessage.style.color = "#ed35e8";

    newsletterForm.reset();
});
