import { notify, dismissNotification } from "@/lib/notifications";

export default function initialize(scope) {
  const $ = (selector) => scope.querySelector(selector);
  const emailForm = $("#auth-form");
  const email = $("#email");
  const code = $("#verification-code");
  let step = "email";
  let creating = false;
  let cooldown = 0;
  let previewExpiresAt = 0;
  let timer;
  let redirectTimer;
  let pendingAction;
  let loadingTimer;
  emailForm.querySelector('[type="submit"]').disabled = false;
  function clearLoading() {
    scope.clearTimeout(loadingTimer);
    if (!pendingAction) return;
    const { button, label, controls } = pendingAction;
    button.removeAttribute("aria-busy");
    button.querySelector("span").textContent = label;
    controls.forEach(([control, property, previous]) => {
      control[property] = previous;
    });
    $("#resend-code").disabled = cooldown > 0;
    $("#login-loading-status").textContent = "";
    pendingAction = null;
  }
  // Simulate network latency only while this flow remains a UI preview.
  function runPreviewAction(button, message, action) {
    if (pendingAction) return;
    const controls = [
      ...scope.querySelectorAll(
        ".login-form-column button, .login-form-column input",
      ),
    ].map((control) => {
      const property = control.tagName === "INPUT" ? "readOnly" : "disabled";
      const previous = control[property];
      control[property] = true;
      return [control, property, previous];
    });
    pendingAction = {
      button,
      label: button.querySelector("span").textContent,
      controls,
    };
    button.setAttribute("aria-busy", "true");
    button.querySelector("span").textContent = message;
    $("#login-loading-status").textContent = message;
    loadingTimer = scope.setTimeout(() => {
      clearLoading();
      action();
    }, 2500);
  }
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
    clearLoading();
    scope.clearTimeout(redirectTimer);
    step = next;
    emailForm.hidden = next !== "email";
    $("#verification-step").hidden = next !== "code";
    $("#complete-step").hidden = next !== "complete";
    $("#preview-note").hidden = next === "complete";
    $(".login-caption").hidden = next === "complete";
    $("#login-alternatives").hidden = next !== "email";
    $("#google-status").hidden = true;
    clearError(email, $("#email-error"));
    clearError(code, $("#code-error"));
    const content =
      next === "code"
        ? ["One little step.", "A simple code, and you’re on your way."]
        : next === "complete"
          ? ["A beautiful start.", "Your preview code is verified."]
          : creating
            ? [
                "Create your account",
                "Start with your email to try the signup preview",
              ]
            : [
                "Welcome back",
                "Sign in or create a new account to get started",
              ];
    ["#auth-title", "#auth-intro"].forEach(
      (selector, i) => ($(selector).textContent = content[i]),
    );
    document.title = `${next === "code" ? "Verify code preview" : next === "complete" ? "Account preview ready" : creating ? "Create account" : "Log in or sign up"} — Vizha Invites`;
    scope.motion.enter($("#auth-panel"));
    if (focus) $("#auth-title").focus();
  }
  scope.listen($("#create-account"), "click", () => {
    if (pendingAction) return;
    creating = true;
    clearCooldown();
    code.value = "";
    showStep("email", false);
    email.focus();
  });
  scope.listen($("#google-signin"), "click", () => {
    if (pendingAction) return;
    $("#google-status").hidden = true;
    runPreviewAction($("#google-signin"), "Connecting…", () => {
      const status = $("#google-status");
      status.textContent =
        "Google sign-in isn’t connected yet. You can try the email preview instead.";
      status.hidden = false;
    });
  });
  scope.listen(email, "input", () => clearError(email, $("#email-error")));
  scope.listen(emailForm, "submit", (event) => {
    event.preventDefault();
    if (step !== "email" || pendingAction) return;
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
    clearError(email, $("#email-error"));
    $("#google-status").hidden = true;
    runPreviewAction(
      emailForm.querySelector('[type="submit"]'),
      "Preparing your code…",
      () => {
        $("#verification-email").textContent = email.value;
        previewExpiresAt = Date.now() + 5 * 60 * 1000;
        code.value = "";
        showStep("code");
      },
    );
  });
  scope.listen(code, "input", () => {
    code.value = code.value.replace(/\D/g, "").slice(0, 6);
    clearError(code, $("#code-error"));
  });
  scope.listen(code, "paste", (event) => {
    if (pendingAction) {
      event.preventDefault();
      return;
    }
    const pasted = event.clipboardData?.getData("text");
    if (pasted === undefined) return;
    event.preventDefault();
    code.value = pasted.replace(/\D/g, "").slice(0, 6);
    clearError(code, $("#code-error"));
  });
  scope.listen($("#code-form"), "submit", (event) => {
    event.preventDefault();
    if (step !== "code" || pendingAction) return;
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
    } else {
      clearError(code, $("#code-error"));
      runPreviewAction(
        $("#code-form").querySelector('[type="submit"]'),
        "Verifying your code…",
        () => {
          if (Date.now() >= previewExpiresAt) {
            showError(
              code,
              $("#code-error"),
              "This preview code has expired. Reset the preview code to try again.",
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
            redirectTimer = scope.setTimeout(
              () => scope.navigate("/", true),
              2400,
            );
          }
        },
      );
    }
  });
  scope.listen($("#change-email"), "click", () => {
    if (pendingAction) return;
    clearCooldown();
    code.value = "";
    showStep("email", false);
    email.focus();
  });
  scope.listen($("#resend-code"), "click", () => {
    if (cooldown || pendingAction) return;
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
        if (!pendingAction) button.disabled = false;
      }
    }, 1000);
  });
  scope.listen(window, "pagehide", () => {
    clearLoading();
    scope.clearInterval(timer);
    scope.clearTimeout(redirectTimer);
  });
  scope.listen(window, "pageshow", () => {
    clearCooldown();
    if (step === "complete") {
      email.value = "";
      showStep("email", false);
    }
  });
}
