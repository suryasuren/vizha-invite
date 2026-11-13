import { notify, dismissNotification } from "@/lib/notifications";

export default function initialize(scope) {
  const $ = (selector) => scope.querySelector(selector);
  const tabs = [...scope.querySelectorAll('[role="tab"]')];
  const emailForm = $("#auth-form");
  const email = $("#email");
  const code = $("#verification-code");
  let mode = "login";
  let step = "email";
  let cooldown = 0;
  let previewExpiresAt = 0;
  let timer;
  emailForm.querySelector('[type="submit"]').disabled = false;
  function clearError(input, error) {
    dismissNotification("login");
    input.removeAttribute("aria-invalid");
    error.hidden = true;
    error.textContent = "";
  }
  function showError(input, error, message) {
    error.textContent = message;
    error.hidden = false;
    input.setAttribute("aria-invalid", "true");
    input.focus();
    notify(message, "error", "login");
  }
  function clearCooldown() {
    scope.clearInterval(timer);
    cooldown = 0;
    $("#resend-code").disabled = false;
    $("#resend-code").textContent = "Reset preview code";
    $("#resend-status").textContent = "";
  }
  function showStep(next, focus = true) {
    step = next;
    const creating = mode === "create";
    emailForm.hidden = next !== "email";
    $("#verification-step").hidden = next !== "code";
    $("#complete-step").hidden = next !== "complete";
    $("#preview-note").hidden = next === "complete";
    clearError(email, $("#email-error"));
    clearError(code, $("#code-error"));
    const content =
      next === "code"
        ? [
            "CODE VERIFICATION · PREVIEW",
            "One little step.",
            "A simple code, and you’re on your way.",
          ]
        : next === "complete"
          ? [
              "SIGN-IN JOURNEY · PREVIEW",
              "A beautiful start.",
              "Explore your celebration space.",
            ]
          : creating
            ? [
                "YOUR CELEBRATION STARTS HERE",
                "Begin something beautiful.",
                "A place for your next celebration to begin.",
              ]
            : [
                "YOUR NEXT BEAUTIFUL BEGINNING",
                "Welcome back.",
                "A little closer to celebrating your way.",
              ];
    ["#auth-eyebrow", "#auth-title", "#auth-intro"].forEach(
      (selector, i) => ($(selector).textContent = content[i]),
    );
    document.title = `${next === "code" ? "Verify code preview" : next === "complete" ? "Account preview ready" : creating ? "Create account" : "Log in"} — Vizha Invites`;
    scope.motion.enter($("#auth-panel"));
    if (focus) $("#auth-title").focus();
  }
  function selectMode(tab) {
    if (mode === tab.dataset.mode && step === "email") return;
    mode = tab.dataset.mode;
    tabs.forEach((item) => {
      item.setAttribute("aria-selected", String(item === tab));
      item.tabIndex = item === tab ? 0 : -1;
    });
    $("#auth-panel").setAttribute("aria-labelledby", tab.id);
    code.value = "";
    clearCooldown();
    showStep("email", false);
  }
  tabs.forEach((tab, index) => {
    scope.listen(tab, "click", () => selectMode(tab));
    scope.listen(tab, "keydown", (event) => {
      let next;
      if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
      else if (event.key === "ArrowLeft")
        next = (index - 1 + tabs.length) % tabs.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = tabs.length - 1;
      else return;
      event.preventDefault();
      selectMode(tabs[next]);
      tabs[next].focus();
    });
  });
  scope.listen(email, "input", () => clearError(email, $("#email-error")));
  scope.listen(emailForm, "submit", (event) => {
    event.preventDefault();
    email.value = email.value.trim();
    if (!email.validity.valid) {
      showError(
        email,
        $("#email-error"),
        email.validity.valueMissing
          ? "Enter your email address to continue."
          : "Enter a valid email address, such as you@example.com.",
      );
      return;
    }
    $("#verification-email").textContent = email.value;
    previewExpiresAt = Date.now() + 5 * 60 * 1000;
    code.value = "";
    showStep("code");
  });
  scope.listen(code, "input", () => {
    code.value = code.value.replace(/\D/g, "").slice(0, 6);
    clearError(code, $("#code-error"));
  });
  scope.listen(code, "paste", (event) => {
    const pasted = event.clipboardData?.getData("text");
    if (pasted === undefined) return;
    event.preventDefault();
    code.value = pasted.replace(/\D/g, "").slice(0, 6);
    clearError(code, $("#code-error"));
  });
  scope.listen($("#code-form"), "submit", (event) => {
    event.preventDefault();
    if (Date.now() >= previewExpiresAt) {
      showError(
        code,
        $("#code-error"),
        "This preview code has expired. Reset the preview code to try again.",
      );
    } else if (!code.validity.valid) {
      showError(
        code,
        $("#code-error"),
        "Enter all 6 digits of the preview code.",
      );
    } else if (code.value !== "123456") {
      showError(
        code,
        $("#code-error"),
        "That code doesn’t match. For this preview, use 123456.",
      );
    } else {
      clearCooldown();
      code.value = "";
      showStep("complete");
    }
  });
  scope.listen($("#change-email"), "click", () => {
    clearCooldown();
    code.value = "";
    showStep("email", false);
    email.focus();
  });
  scope.listen($("#resend-code"), "click", () => {
    if (cooldown) return;
    previewExpiresAt = Date.now() + 5 * 60 * 1000;
    code.value = "";
    clearError(code, $("#code-error"));
    $("#resend-status").textContent =
      "Preview reset. Use 123456 again. No email was sent.";
    cooldown = 30;
    const button = $("#resend-code");
    button.disabled = true;
    button.textContent = `Try again in ${cooldown}s`;
    code.focus();
    timer = scope.setInterval(() => {
      cooldown -= 1;
      button.textContent = cooldown
        ? `Try again in ${cooldown}s`
        : "Reset preview code";
      if (!cooldown) {
        scope.clearInterval(timer);
        button.disabled = false;
      }
    }, 1000);
  });
  scope.listen($("#restart-login"), "click", () => {
    email.value = "";
    $("#verification-email").textContent = "";
    showStep("email");
  });
  scope.listen(window, "pagehide", () => scope.clearInterval(timer));
  scope.listen(window, "pageshow", () => {
    clearCooldown();
    if (step === "complete") {
      email.value = "";
      showStep("email", false);
    }
  });
}
