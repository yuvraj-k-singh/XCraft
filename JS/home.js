(() => {
  "use strict";

  document.querySelectorAll(".how-item").forEach((item) => {
    const question = item.querySelector(".question");
    const answer = item.querySelector(".answer");
    const dropdown = item.querySelector(".dropdown");
    if (!question || !answer) return;

    question.setAttribute("role", "button");
    question.setAttribute("tabindex", "0");
    question.setAttribute("aria-expanded", "false");

    const toggle = () => {
      const isOpen = item.classList.toggle("active");
      answer.classList.toggle("active", isOpen);
      if (dropdown) dropdown.classList.toggle("active", isOpen);
      question.setAttribute("aria-expanded", String(isOpen));
    };

    question.addEventListener("click", toggle);
    question.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        toggle();
      }
    });
  });

  const menuToggle = document.querySelector(".menu-toggle");
  const navLinks = document.querySelector(".nav-links");
  if (menuToggle && navLinks) {
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.addEventListener("click", () => {
      const isOpen = navLinks.classList.toggle("active");
      menuToggle.setAttribute("aria-expanded", String(isOpen));
    });
    navLinks.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        navLinks.classList.remove("active");
        menuToggle.setAttribute("aria-expanded", "false");
      });
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        navLinks.classList.remove("active");
        menuToggle.setAttribute("aria-expanded", "false");
      }
    });
  }
})();
