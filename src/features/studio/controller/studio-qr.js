export default function initialize(scope, services) {
  (() => {
    const kinds = [
      "link",
      "venue",
      "whatsapp",
      "upi",
      "text",
      "phone",
      "email",
      "contact",
      "calendar",
    ];
    const bodies = ["square", "rounded", "dots", "horizontal"];
    const eyes = ["square", "rounded"];
    const clean = (v) => String(v || "").trim();
    function normalize(raw = {}) {
      return {
        kind: kinds.includes(raw.kind) ? raw.kind : "link",
        value: clean(raw.value).slice(0, 1000),
        extra: clean(raw.extra).slice(0, 300),
        name: clean(raw.name).slice(0, 80),
        amount: clean(raw.amount).slice(0, 20),
        body: bodies.includes(raw.body) ? raw.body : "square",
        frame: eyes.includes(raw.frame) ? raw.frame : "square",
        ball: eyes.includes(raw.ball) ? raw.ball : "square",
        color: /^#[\da-f]{6}$/i.test(raw.color) ? raw.color : "#681f35",
      };
    }
    function link(value) {
      let url;
      try {
        url = new URL(
          /^[a-z][a-z\d+.-]*:/i.test(value) ? value : "https://" + value,
        );
      } catch {
        throw Error("Enter a valid website link.");
      }
      if (
        !["https:", "http:"].includes(url.protocol) ||
        !url.hostname.includes(".") ||
        url.username ||
        url.password
      )
        throw Error("Use a complete http or https website link.");
      return url.href;
    }
    function payload(input) {
      const c = normalize(input);
      if (!c.value)
        throw Error("Add the content your guests should see when they scan.");
      let result = c.value;
      if (c.kind === "link") result = link(c.value);
      if (c.kind === "venue")
        result = /^https?:\/\//i.test(c.value)
          ? link(c.value)
          : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.value)}`;
      if (c.kind === "whatsapp") {
        const phone = c.value.replace(/[+\s()-]/g, "");
        if (!/^[1-9]\d{7,14}$/.test(phone))
          throw Error(
            "Enter a phone number with country code, for example +91 followed by the number.",
          );
        result = `https://wa.me/${phone}${c.extra ? "?text=" + encodeURIComponent(c.extra) : ""}`;
      }
      const phone = (v) => {
        const n = v.replace(/[+\s()-]/g, "");
        if (!/^[1-9]\d{7,14}$/.test(n))
          throw Error("Enter a phone number including country code.");
        return "+" + n;
      };
      const email = (v) => {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))
          throw Error("Enter a valid email address.");
        return v;
      };
      const escape = (v) =>
        v
          .replace(/\\/g, "\\\\")
          .replace(/\n/g, "\\n")
          .replace(/[,;]/g, (m) => "\\" + m)
          .replace(/\r/g, "");
      if (c.kind === "phone") result = "tel:" + phone(c.value);
      if (c.kind === "email")
        result =
          "mailto:" +
          email(c.value) +
          (c.extra ? "?subject=" + encodeURIComponent(c.extra) : "");
      if (c.kind === "contact") {
        if (!c.name) throw Error("Enter a contact name.");
        result =
          "BEGIN:VCARD\r\nVERSION:3.0\r\nFN:" +
          escape(c.name) +
          "\r\nTEL:" +
          phone(c.value) +
          (c.extra ? "\r\nEMAIL:" + email(c.extra) : "") +
          "\r\nEND:VCARD";
      }
      if (c.kind === "calendar") {
        if (!c.name) throw Error("Enter an event title.");
        const start = new Date(c.value),
          end = new Date(c.extra);
        if (!Number.isFinite(+start) || !Number.isFinite(+end) || end <= start)
          throw Error("Choose an end time after the start time.");
        const stamp = (d) =>
          d
            .toISOString()
            .replace(/[-:]/g, "")
            .replace(/\.\d{3}/, "");
        result =
          "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Vizha Invites//Invitation//EN\r\nBEGIN:VEVENT\r\nDTSTART:" +
          stamp(start) +
          "\r\nDTEND:" +
          stamp(end) +
          "\r\nSUMMARY:" +
          escape(c.name) +
          "\r\nEND:VEVENT\r\nEND:VCALENDAR";
      }
      if (c.kind === "upi") {
        if (!/^[a-z\d._-]{2,256}@[a-z\d.-]{2,64}$/i.test(c.value))
          throw Error("Enter a valid UPI ID, such as yourname@bank.");
        if (!c.name) throw Error("Enter the recipient’s name.");
        if (c.amount && !/^\d{1,8}(\.\d{1,2})?$/.test(c.amount))
          throw Error("Use a positive amount with up to two decimal places.");
        if (c.amount && Number(c.amount) <= 0)
          throw Error("The amount must be greater than zero, or left blank.");
        const query = new URLSearchParams({
          pa: c.value,
          pn: c.name,
          cu: "INR",
        });
        if (c.amount) query.set("am", c.amount);
        result = "upi://pay?" + query;
      }
      if (new TextEncoder().encode(result).length > 700)
        throw Error(
          "This content is too long for a compact invitation QR code. Use a shorter link or message.",
        );
      return result;
    }
    function contrast(color) {
      const rgb = color
        .slice(1)
        .match(/../g)
        .map((v) => parseInt(v, 16) / 255)
        .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return (
        1.05 / (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2] + 0.05)
      );
    }
    function generate(input) {
      const config = normalize(input),
        value = payload(config);
      if (contrast(config.color) < 4.5)
        throw Error("Choose a darker QR colour so it stays readable on white.");
      services.qrcode.stringToBytes = (s) =>
        Array.from(new TextEncoder().encode(s));
      const qr = services.qrcode(0, "H");
      qr.addData(value, "Byte");
      qr.make();
      const n = qr.getModuleCount(),
        border = 4,
        size = n + border * 2,
        finders = [
          [0, 0],
          [n - 7, 0],
          [0, n - 7],
        ];
      const insideFinder = (x, y) =>
        finders.some(([a, b]) => x >= a && x < a + 7 && y >= b && y < b + 7);
      const protectedModule = (x, y) =>
        x === 6 || y === 6 || x === 8 || y === 8 || x === n - 9 || y === n - 9;
      let ink = "";
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          if (!qr.isDark(y, x) || insideFinder(x, y)) continue;
          const px = x + border,
            py = y + border;
          if (config.body === "dots" && !protectedModule(x, y))
            ink += `<circle cx="${px + 0.5}" cy="${py + 0.5}" r=".48"/>`;
          else if (config.body === "horizontal" && !protectedModule(x, y)) {
            let run = 1;
            while (
              x + run < n &&
              qr.isDark(y, x + run) &&
              !insideFinder(x + run, y) &&
              !protectedModule(x + run, y)
            )
              run++;
            ink += `<rect x="${px}" y="${py + 0.04}" width="${run}" height=".92" rx=".46"/>`;
            x += run - 1;
          } else
            ink += `<rect x="${px}" y="${py}" width="1" height="1"${config.body === "rounded" && !protectedModule(x, y) ? ' rx=".24"' : ""}/>`;
        }
      const shape = (type, x, y, w, fill) =>
        type === "circle"
          ? `<circle cx="${x + w / 2}" cy="${y + w / 2}" r="${w / 2}" fill="${fill}"/>`
          : `<rect x="${x}" y="${y}" width="${w}" height="${w}" rx="${type === "rounded" ? w * 0.22 : 0}" fill="${fill}"/>`;
      for (const [x, y] of finders) {
        ink +=
          shape(config.frame, x + border, y + border, 7, config.color) +
          shape(config.frame, x + border + 1, y + border + 1, 5, "#ffffff") +
          shape(config.ball, x + border + 2, y + border + 2, 3, config.color);
      }
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size * 8}" height="${size * 8}" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" fill="#ffffff"/><g fill="${config.color}">${ink}</g></svg>`;
      return {
        config,
        payload: value,
        modules: n,
        src: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg),
      };
    }
    services.VizhaQR = {
      normalize,
      payload,
      generate,
    };
  })();
}
