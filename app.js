const year = document.getElementById("year");
if (year) year.textContent = new Date().getFullYear();

const contactForm = document.getElementById("contact-form");
const contactButton = document.getElementById("contact-submit");
const contactStatus = document.getElementById("contact-status");

if (contactForm && contactButton && contactStatus) {
  contactForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    contactButton.disabled = true;
    contactButton.textContent = "Sending...";
    contactStatus.textContent = "";
    contactStatus.dataset.state = "pending";

    try {
      const response = await fetch(contactForm.action, {
        method: "POST",
        body: new FormData(contactForm),
        headers: { Accept: "application/json" },
      });

      let result;
      try {
        result = await response.json();
      } catch {
        throw new Error("The message service returned an unexpected response. Please try again.");
      }

      if (!response.ok || !result.ok) {
        throw new Error(result.message || "Message could not be sent. Please try again.");
      }

      contactStatus.textContent = result.message || "Thanks. Your message was sent.";
      contactStatus.dataset.state = "success";
      contactForm.reset();
      if (window.turnstile) window.turnstile.reset();
    } catch (error) {
      contactStatus.textContent = error instanceof Error
        ? error.message
        : "Message could not be sent. Please try again.";
      contactStatus.dataset.state = "error";
      if (window.turnstile) window.turnstile.reset();
    } finally {
      contactButton.disabled = false;
      contactButton.textContent = "Send message";
    }
  });
}
