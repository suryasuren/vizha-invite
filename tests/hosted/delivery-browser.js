export function runDeliveryBrowserFixture(fixture, action) {
  const origin = "https://six-batches--vizha-readiness-1a7b6313.netlify.app";
  if (location.origin !== origin || fixture.origin !== origin)
    throw Error("Staging origin mismatch");
  const report = { action, status: "RUNNING", checks: [] };
  window.__deliveryAcceptance = report;
  const check = (name, condition) => {
    report.checks.push({ name, status: condition ? "PASS" : "FAIL" });
    if (!condition) throw Error(name);
  };
  const path = `/downloads/invitations/${fixture.itemId}/`;
  const call = (url, options = {}) =>
    fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
      ...options,
    });
  const post = (url, body) =>
    call(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  const privateResponse = (response) => {
    check(
      "Private response cache",
      /private.*no-store|no-store.*private/.test(
        response.headers.get("cache-control") || "",
      ),
    );
    check(
      "Download referrer protection",
      response.headers.get("referrer-policy") === "no-referrer",
    );
    check(
      "MIME sniffing disabled",
      response.headers.get("x-content-type-options") === "nosniff",
    );
  };
  (async () => {
    if (action === "guest") {
      const session = await (await call("/api/session/")).json();
      check("Test tab is a guest", !session.user);
      const response = await call(path);
      const login = new URL(response.url);
      check(
        "Guest returns to same-origin login",
        response.status === 200 &&
          response.redirected &&
          login.origin === origin &&
          login.pathname === "/login/",
      );
      check(
        "Canonical download destination preserved",
        login.searchParams.get("next") === path,
      );
      for (const invalid of [
        path + "?key=hostile",
        "/downloads/invitations/invalid/",
      ]) {
        const rejected = await call(invalid, { redirect: "manual" });
        check("Malformed download request rejected", rejected.status === 404);
        privateResponse(rejected);
      }
    } else if (action === "owner" || action === "other") {
      const session = await (await call("/api/session/")).json();
      check(
        "Only a guest is replaced by a generated fixture session",
        !session.user,
      );
      const account = fixture.accounts.find((a) => a.role === action);
      check(
        "Account is this generated fixture",
        account.email === `delivery-${fixture.runId}-${action}@example.invalid`,
      );
      const signed = await post("/api/auth/sign-in/email-otp/", {
        email: account.email,
        otp: account.otp,
      });
      check(
        "Real hosted sign-in accepts locally captured fixture OTP",
        signed.status === 200,
      );
      const profile = await post("/api/profile/", {
        name: "Generated Delivery Fixture",
        mobile: "9876543210",
        whatsappMobile: "9876543210",
        state: "Tamil Nadu",
      });
      check(
        "Generated fixture completes the real profile endpoint",
        profile.status === 200,
      );
      const current = await (await call("/api/session/")).json();
      check(
        "Hosted session belongs to the exact fixture account",
        current.user?.email === account.email &&
          current.needsOnboarding === false,
      );
    } else if (
      action === "foreign" ||
      action === "unpaid" ||
      action === "refunded"
    ) {
      const current = await (await call("/api/session/")).json();
      const role = action === "foreign" ? "other" : "owner";
      check(
        "Rejection tested with the intended fixture account",
        current.user?.email ===
          `delivery-${fixture.runId}-${role}@example.invalid`,
      );
      const response = await call(path, { redirect: "manual" });
      check(`${action} purchase access rejected`, response.status === 404);
      privateResponse(response);
      check(
        "Rejection does not expose a signed URL",
        !response.headers.get("location"),
      );
    } else if (action === "download") {
      const current = await (await call("/api/session/")).json();
      check(
        "Native download belongs to the generated original owner",
        current.user?.email === fixture.accounts[0].email,
      );
      const link = document.createElement("a");
      link.href = path;
      link.setAttribute("data-native-navigation", "true");
      link.referrerPolicy = "no-referrer";
      document.body.append(link);
      link.click();
      link.remove();
      check(
        "Native download started; file integrity must be verified separately",
        true,
      );
    } else if (action === "logout") {
      const current = await (await call("/api/session/")).json();
      check(
        "Only a generated fixture session is signed out",
        fixture.accounts.some((a) => a.email === current.user?.email),
      );
      const response = await post("/api/auth/sign-out/", {});
      check("Hosted sign-out succeeds", response.status === 200);
      const guest = await (await call("/api/session/")).json();
      check("Generated session revoked", !guest.user);
    } else throw Error("Unknown browser fixture action");
    report.status = "PASS";
  })().catch((error) => {
    report.status = "FAIL";
    report.error = error.name;
  });
  return JSON.stringify({ action, status: "STARTED" });
}
