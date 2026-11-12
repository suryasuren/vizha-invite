export default function initialize(scope, services) {
  services.VizhaNetwork = (() => {
    const pending = new Map();
    function read(url, type = "json", timeoutMs = 15000) {
      const key = `${type}:${url}`;
      if (pending.has(key)) return pending.get(key);
      const controller = new AbortController();
      const timer = scope.setTimeout(() => controller.abort(), timeoutMs);
      const request = (async () => {
        try {
          const response = await scope.fetch(url, {
            signal: controller.signal,
          });
          if (!response.ok)
            throw new Error(
              "The requested resource could not be loaded. Try again.",
            );
          return await response[type]();
        } finally {
          scope.clearTimeout(timer);
          pending.delete(key);
        }
      })();
      pending.set(key, request);
      return request;
    }
    return {
      json: (url, timeout) => read(url, "json", timeout),
      text: (url, timeout) => read(url, "text", timeout),
      blob: (url, timeout) => read(url, "blob", timeout),
    };
  })();
}
