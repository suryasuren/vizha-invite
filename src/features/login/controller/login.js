import { requestJSON } from "../../../lib/browser/http.js";
import { clearAccountCart } from "../../personalization/account-cart";
import { publishSessionChange } from "@/lib/browser/session-sync";
import { notify, dismissNotification } from "@/lib/notifications";
import {
  loginDestination,
  isInvitationDownload,
} from "../../../lib/login-destination.js";
export default function initialize(scope) {
  const $ = (selector) => scope.querySelector(selector);
  const email = $("#email"),
    code = $("#verification-code");
  let step = "email",
    busy = false,
    cooldown = 0,
    cooldownTimer,
    redirectTimer,
    attempt = 0;
  const requestedNext = new URL(location.href).searchParams.get("next");
  const destination = loginDestination(requestedNext);
  function error(message, input) {
    $("#login-error").textContent = message;
    $("#login-error").hidden = false;
    if (input) {
      input.setAttribute("aria-invalid", "true");
      const descriptions = new Set(
        (input.getAttribute("aria-describedby") || "")
          .split(/\s+/)
          .filter(Boolean),
      );
      descriptions.add("login-error");
      input.setAttribute("aria-describedby", [...descriptions].join(" "));
      input.focus();
    }
    notify(message, "error", "login");
  }
  function clearError() {
    dismissNotification("login");
    $("#login-error").hidden = true;
    $("#login-error").textContent = "";
    scope.querySelectorAll("[aria-invalid]").forEach((e) => {
      e.removeAttribute("aria-invalid");
      const descriptions = (e.getAttribute("aria-describedby") || "")
        .split(/\s+/)
        .filter((id) => id && id !== "login-error");
      if (descriptions.length)
        e.setAttribute("aria-describedby", descriptions.join(" "));
      else e.removeAttribute("aria-describedby");
    });
  }
  function resetCooldown() {
    scope.clearInterval(cooldownTimer);
    cooldown = 0;
    $("#resend-code").textContent = "Resend code";
    $("#resend-code").disabled = busy;
  }
  function startCooldown(seconds = 60) {
    resetCooldown();
    cooldown = seconds;
    $("#resend-code").disabled = true;
    $("#resend-code").textContent = `Resend in ${cooldown}s`;
    cooldownTimer = scope.setInterval(() => {
      cooldown--;
      $("#resend-code").textContent = cooldown
        ? `Resend in ${cooldown}s`
        : "Resend code";
      if (!cooldown) {
        scope.clearInterval(cooldownTimer);
        $("#resend-code").disabled = busy;
      }
    }, 1000);
  }
  function showStep(next) {
    scope.clearTimeout(redirectTimer);
    step = next;
    clearError();
    for (const [id, value] of [
      ["auth-form", "email"],
      ["verification-step", "code"],
      ["profile-step", "profile"],
      ["complete-step", "complete"],
    ])
      $(`#${id}`).hidden = next !== value;
    $("#login-alternatives").hidden = next !== "email";
    $(".login-caption").hidden = next !== "email";
    $("#preview-note").hidden = next === "complete";
    const labels = {
      email: ["Welcome back", "Sign in or create an account with your email."],
      code: ["Check your email", "Enter your six-digit sign-in code."],
      profile: [
        "Make yourself at home.",
        "A few details to create your account.",
      ],
      complete: [
        "A beautiful start.",
        "You’re signed in. Your celebration starts here.",
      ],
    };
    $("#auth-title").textContent = labels[next][0];
    $("#auth-intro").textContent = labels[next][1];
    document.title = `${next === "complete" ? "Signed in" : next === "profile" ? "Complete your account" : "Sign in"} — Vizha Invites`;
    scope.motion.enter($("#auth-panel"));
    $("#auth-title").focus();
  }
  async function request(path, body, method = "POST") {
    return requestJSON(
      scope,
      path,
      {
        method: body ? method : "GET",
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      },
      {
        timeoutMs: 25000,
        maxBytes: 65536,
        message: "Please try again shortly.",
      },
    );
  }

  async function action(button, message, run) {
    if (busy) return;
    busy = true;
    clearError();
    attempt++;
    const current = attempt;
    const text = button.querySelector("span") || button;
    const old = text.textContent;
    button.setAttribute("aria-busy", "true");
    text.textContent = message;
    $("#login-loading-status").textContent = message;
    scope
      .querySelectorAll(".login-form-column button")
      .forEach((e) => (e.disabled = true));
    email.readOnly = true;
    code.readOnly = true;
    try {
      await run();
    } catch (failure) {
      if (!scope.disposed && current === attempt) {
        if (failure.retryAfter > 0) startCooldown(failure.retryAfter);
        error(
          failure.name === "TimeoutError"
            ? "The request took too long. Check your email before requesting another code."
            : failure.message,
          step === "code" ? code : step === "email" ? email : null,
        );
      }
    } finally {
      if (!scope.disposed && current === attempt) {
        busy = false;
        button.removeAttribute("aria-busy");
        text.textContent = old;
        $("#login-loading-status").textContent = "";
        scope
          .querySelectorAll(".login-form-column button")
          .forEach((e) => (e.disabled = false));
        $("#google-signin").disabled = true;
        $("#resend-code").disabled = cooldown > 0;
        email.readOnly = false;
        code.readOnly = false;
      }
    }
  }
  function complete() {
    resetCooldown();
    showStep("complete");
    $("#complete-step a").href = destination;
    $("#complete-step a").toggleAttribute(
      "data-native-navigation",
      isInvitationDownload(destination),
    );
    $("#login-success-message").textContent = isInvitationDownload(destination)
      ? "Preparing your invitation download…"
      : destination === "/"
        ? "Taking you to the home page…"
        : "Taking you back to your account…";
    redirectTimer = scope.setTimeout(
      () =>
        isInvitationDownload(destination)
          ? window.location.assign(destination)
          : scope.navigate(destination, true),
      2400,
    );
  }
  function acceptSession(session) {
    if (!session.user)
      throw new Error(
        "Your session could not be confirmed. Please sign in again.",
      );
    clearAccountCart();
    if (session.needsOnboarding) {
      $("#profile-email").value = session.user.email;
      $("#profile-name").value = session.user.name || "";
      showStep("profile");
    } else complete();
  }
  $('#auth-form [type="submit"]').disabled = false;
  scope.listen($("#auth-form"), "submit", (event) => {
    event.preventDefault();
    if (busy) return;
    email.value = email.value.trim();
    if (!email.validity.valid) {
      error(
        email.value
          ? "Enter a valid email address."
          : "Enter your email address to continue.",
        email,
      );
      return;
    }
    action($('#auth-form [type="submit"]'), "Sending your code…", async () => {
      await request("/api/auth/email-otp/send-verification-otp/", {
        email: email.value,
      });
      if (scope.disposed) return;
      $("#verification-email").textContent = email.value;
      code.value = "";
      showStep("code");
      startCooldown();
    });
  });
  scope.listen($("#code-form"), "submit", (event) => {
    event.preventDefault();
    if (busy) return;
    if (!/^\d{6}$/.test(code.value)) {
      error("Enter all six digits from your email.", code);
      return;
    }
    action(
      $('#code-form [type="submit"]'),
      "Verifying your code…",
      async () => {
        await request("/api/auth/sign-in/email-otp/", {
          email: email.value,
          otp: code.value,
        });
        code.value = "";
        const session = await request("/api/session/");
        if (!scope.disposed) {
          acceptSession(session);
          publishSessionChange();
        }
      },
    );
  });
  scope.listen(code, "input", () => {
    code.value = code.value.replace(/\D/g, "").slice(0, 6);
    clearError();
  });
  scope.listen(email, "input", clearError);
  scope.listen($("#change-email"), "click", () => {
    if (busy) return;
    resetCooldown();
    code.value = "";
    showStep("email");
    email.focus();
  });
  scope.listen($("#resend-code"), "click", () => {
    if (busy || cooldown) return;
    action($("#resend-code"), "Sending…", async () => {
      await request("/api/auth/email-otp/send-verification-otp/", {
        email: email.value,
      });
      if (scope.disposed) return;
      code.value = "";
      $("#resend-status").textContent =
        "A new code has been sent. Use the most recent email.";
      startCooldown();
    });
  });
  scope.listen($("#create-account"), "click", () => {
    if (busy) return;
    showStep("email");
    $("#auth-title").textContent = "Create your account";
    email.focus();
  });
  scope.listen($("#profile-same-whatsapp"), "change", () => {
    $("#profile-whatsapp-field").hidden = $("#profile-same-whatsapp").checked;
    $("#profile-whatsapp").required = !$("#profile-same-whatsapp").checked;
  });
  scope.listen($("#profile-form"), "submit", (event) => {
    event.preventDefault();
    if (busy) return;
    if (!$("#profile-form").reportValidity()) return;
    const body = {
      name: $("#profile-name").value,
      mobile: $("#profile-mobile").value,
      state: $("#profile-state").value,
      whatsappMobile: $("#profile-same-whatsapp").checked
        ? $("#profile-mobile").value
        : $("#profile-whatsapp").value,
    };
    action(
      $('#profile-form [type="submit"]'),
      "Saving your account…",
      async () => {
        await request("/api/profile/", body);
        if (!scope.disposed) complete();
      },
    );
  });
  scope.listen(window, "pagehide", () => {
    scope.clearInterval(cooldownTimer);
    scope.clearTimeout(redirectTimer);
  });
  // Confirm an existing session on reload; incomplete users resume onboarding.
  const initialAttempt = attempt;
  request("/api/session/")
    .then((session) => {
      if (
        !scope.disposed &&
        attempt === initialAttempt &&
        !busy &&
        session.user
      )
        acceptSession(session);
    })
    .catch(() => {});
}
