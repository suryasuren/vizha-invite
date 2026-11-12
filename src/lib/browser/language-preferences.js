export default function initialize(scope, services) {
  (() => {
    const labels = {
      all: "All languages",
      ta: "Tamil",
      te: "Telugu",
      kn: "Kannada",
      ml: "Malayalam",
      hi: "Hindi",
      en: "English",
    };
    const preferenceKey = "vow-and-bloom-language-v1";
    const regionKey = "vow-and-bloom-region-v1";
    const states = [
      "Andaman and Nicobar Islands",
      "Andhra Pradesh",
      "Arunachal Pradesh",
      "Assam",
      "Bihar",
      "Chandigarh",
      "Chhattisgarh",
      "Dadra and Nagar Haveli and Daman and Diu",
      "Delhi",
      "Goa",
      "Gujarat",
      "Haryana",
      "Himachal Pradesh",
      "Jammu and Kashmir",
      "Jharkhand",
      "Karnataka",
      "Kerala",
      "Ladakh",
      "Lakshadweep",
      "Madhya Pradesh",
      "Maharashtra",
      "Manipur",
      "Meghalaya",
      "Mizoram",
      "Nagaland",
      "Odisha",
      "Puducherry",
      "Punjab",
      "Rajasthan",
      "Sikkim",
      "Tamil Nadu",
      "Telangana",
      "Tripura",
      "Uttar Pradesh",
      "Uttarakhand",
      "West Bengal",
    ];
    const stateLanguages = {
      "Tamil Nadu": "ta",
      Kerala: "ml",
      Lakshadweep: "ml",
      Karnataka: "kn",
      "Andhra Pradesh": "te",
      Telangana: "te",
      Bihar: "hi",
      Chhattisgarh: "hi",
      Delhi: "hi",
      Haryana: "hi",
      "Himachal Pradesh": "hi",
      Jharkhand: "hi",
      "Madhya Pradesh": "hi",
      Rajasthan: "hi",
      "Uttar Pradesh": "hi",
      Uttarakhand: "hi",
    };
    let explicit = null;
    let region = null;
    let revision = 0;
    let boundaryPromise;
    let locating = false;
    const valid = (value) => Object.hasOwn(labels, value);
    function read() {
      try {
        const value = localStorage.getItem(preferenceKey);
        explicit = valid(value) ? value : null;
      } catch {}
      try {
        const value = JSON.parse(localStorage.getItem(regionKey) || "null");
        region =
          value &&
          states.includes(value.state) &&
          ["manual", "location"].includes(value.source) &&
          Number.isFinite(value.time) &&
          Date.now() - value.time < 7 * 86400000
            ? value
            : null;
      } catch {}
    }
    function persist(key, value) {
      try {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
        return true;
      } catch {
        return false;
      }
    }
    function context() {
      if (explicit !== null)
        return {
          language: explicit,
          source: "choice",
          state: region?.state || null,
        };
      if (region)
        return {
          language: stateLanguages[region.state] || "all",
          source: region.source,
          state: region.state,
        };
      const browser = (navigator.languages || [navigator.language])
        .map((code) => code.toLowerCase().split("-")[0])
        .find((code) => ["ta", "te", "kn", "ml", "hi"].includes(code));
      return {
        language: browser || "all",
        source: browser ? "browser" : "default",
        state: null,
      };
    }
    function publish() {
      window.dispatchEvent(
        new CustomEvent("invitation-language-change", {
          detail: context(),
        }),
      );
    }
    function choose(language) {
      if (!valid(language)) return false;
      revision += 1;
      explicit = language;
      const stored = persist(preferenceKey, language);
      publish();
      return stored;
    }
    function chooseState(state) {
      if (!states.includes(state)) return false;
      revision += 1;
      region = {
        state,
        source: "manual",
        time: Date.now(),
      };
      const stored = persist(regionKey, JSON.stringify(region));
      publish();
      return stored;
    }
    function useSuggestion() {
      revision += 1;
      explicit = null;
      const stored = persist(preferenceKey, null);
      publish();
      return stored;
    }
    function clearState() {
      revision += 1;
      region = null;
      const stored = persist(regionKey, null);
      publish();
      return stored;
    }
    function inRing(x, y, ring) {
      let inside = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i],
          [xj, yj] = ring[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
          inside = !inside;
      }
      return inside;
    }
    async function stateAt(latitude, longitude) {
      if (!boundaryPromise) {
        const controller = new AbortController();
        const timeout = scope.setTimeout(() => controller.abort(), 10000);
        boundaryPromise = scope
          .fetch("/assets/location/india-states.json", {
            signal: controller.signal,
          })
          .then((response) => {
            if (!response.ok) throw new Error("boundaries");
            return response.json();
          })
          .catch((error) => {
            boundaryPromise = null;
            throw error;
          })
          .finally(() => scope.clearTimeout(timeout));
      }
      const data = await boundaryPromise;
      const match = data.states.find((state) => {
        const [west, south, east, north] = state.bbox;
        return (
          longitude >= west &&
          longitude <= east &&
          latitude >= south &&
          latitude <= north &&
          state.polygons.some(
            (poly) =>
              inRing(longitude, latitude, poly[0]) &&
              !poly.slice(1).some((hole) => inRing(longitude, latitude, hole)),
          )
        );
      });
      return match && states.includes(match.name) ? match.name : null;
    }
    async function locate() {
      if (locating)
        return {
          error: "Location lookup is already in progress.",
        };
      if (!isSecureContext || !navigator.geolocation)
        return {
          error:
            "Location isn’t available here. Choose your state or language instead.",
        };
      locating = true;
      const startedRevision = revision;
      try {
        const position = await new Promise((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: false,
            timeout: 10000,
            maximumAge: 0,
          }),
        );
        if (
          !Number.isFinite(position.coords.latitude) ||
          !Number.isFinite(position.coords.longitude) ||
          !Number.isFinite(position.coords.accuracy) ||
          position.coords.accuracy > 25000
        )
          return {
            error:
              "Your location is too approximate to suggest a state. Please choose one below.",
          };
        const state = await stateAt(
          position.coords.latitude,
          position.coords.longitude,
        );
        if (startedRevision !== revision)
          return {
            error:
              "Kept your latest choice. Use location again if you want a new suggestion.",
          };
        if (!state)
          return {
            error:
              "We couldn’t confidently match your location to an Indian state. Choose your state or language instead.",
          };
        region = {
          state,
          source: "location",
          time: Date.now(),
        };
        const stored = persist(regionKey, JSON.stringify(region));
        publish();
        return {
          state,
          language: stateLanguages[state] || "all",
          keptChoice: explicit !== null,
          stored,
        };
      } catch (error) {
        return {
          error:
            error.code === 1
              ? "Location permission wasn’t granted. You can still choose your state or language."
              : error.code === 3
                ? "Location took too long. Try again, or choose your state below."
                : "We couldn’t find your state right now. Try again, or choose it below.",
        };
      } finally {
        locating = false;
      }
    }
    async function refreshGrantedLocation() {
      if (
        explicit !== null ||
        region?.source === "manual" ||
        (region && Date.now() - region.time < 86400000) ||
        !navigator.permissions
      )
        return;
      try {
        const permission = await navigator.permissions.query({
          name: "geolocation",
        });
        if (permission.state === "granted" && explicit === null) await locate();
      } catch {}
    }
    read();
    services.InvitationLocale = {
      labels,
      states,
      stateLanguages,
      context,
      choose,
      chooseState,
      clearState,
      useSuggestion,
      locate,
      refreshGrantedLocation,
    };
    scope.listen(window, "storage", (event) => {
      if ([preferenceKey, regionKey, null].includes(event.key)) {
        revision += 1;
        read();
        publish();
      }
    });
  })();
}
