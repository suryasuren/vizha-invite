export default function initialize(scope, services) {
  (function () {
    const locale = services.InvitationLocale;
    const chip = scope.querySelector("[data-nav-location]");
    if (!locale || !chip) return;
    const fallback = "Tamil Nadu";
    const name = chip.querySelector("[data-nav-location-name]");
    const askedKey = "vizha-nav-location-asked";
    const codes = {
      "Andaman and Nicobar Islands": "AN",
      "Andhra Pradesh": "AP",
      "Arunachal Pradesh": "AR",
      Assam: "AS",
      Bihar: "BR",
      Chandigarh: "CH",
      Chhattisgarh: "CG",
      "Dadra and Nagar Haveli and Daman and Diu": "DH",
      Delhi: "DL",
      Goa: "GA",
      Gujarat: "GJ",
      Haryana: "HR",
      "Himachal Pradesh": "HP",
      "Jammu and Kashmir": "JK",
      Jharkhand: "JH",
      Karnataka: "KA",
      Kerala: "KL",
      Ladakh: "LA",
      Lakshadweep: "LD",
      "Madhya Pradesh": "MP",
      Maharashtra: "MH",
      Manipur: "MN",
      Meghalaya: "ML",
      Mizoram: "MZ",
      Nagaland: "NL",
      Odisha: "OD",
      Puducherry: "PY",
      Punjab: "PB",
      Rajasthan: "RJ",
      Sikkim: "SK",
      "Tamil Nadu": "TN",
      Telangana: "TG",
      Tripura: "TR",
      "Uttar Pradesh": "UP",
      Uttarakhand: "UK",
      "West Bengal": "WB",
    };
    function render() {
      const state = locale.context().state || fallback;
      name.textContent = state === "Tamil Nadu" ? state : codes[state] || state;
      chip.setAttribute(
        "aria-label",
        `Your location: ${state}. Change state or language`,
      );
      chip.title = `${state} · Change state or language`;
    }
    render();
    scope.listen(window, "invitation-language-change", render);
    let asked = false;
    try {
      asked = sessionStorage.getItem(askedKey) === "1";
      sessionStorage.setItem(askedKey, "1");
    } catch {}
    if (!asked && !locale.context().state) locale.locate().then(render, render);
  })();
}
