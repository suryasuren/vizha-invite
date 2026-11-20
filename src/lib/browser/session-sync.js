const channelName = "vizha-session-change-v1";
let publishedToken = null;
const validToken = (value) =>
  typeof value === "string" && /^[0-9a-f-]{36}$/.test(value);

function storedToken() {
  try {
    return window.localStorage.getItem(channelName);
  } catch {
    return null;
  }
}

// Only an opaque invalidation token is shared. Authentication remains server-side.
export function publishSessionChange() {
  const token = crypto.randomUUID();
  publishedToken = token;
  try {
    window.localStorage.setItem(channelName, token);
  } catch {}
  try {
    const channel = new BroadcastChannel(channelName);
    channel.postMessage(token);
    channel.close();
  } catch {}
}

export function invalidateLocalSession() {
  window.dispatchEvent(new Event("vizha:session-invalidated"));
}

export function observeSessionChanges(scope, invalidate) {
  let current = storedToken();
  const receive = (token) => {
    if (scope.disposed || !validToken(token) || token === current) return;
    current = token;
    if (token === publishedToken) return;
    invalidate();
  };
  try {
    const channel = new BroadcastChannel(channelName);
    scope.listen(channel, "message", (event) => receive(event.data));
    scope.onDispose(() => channel.close());
  } catch {}
  scope.listen(window, "storage", (event) => {
    if (event.key === channelName) receive(event.newValue);
  });
  scope.listen(window, "focus", () => receive(storedToken()));
  scope.listen(window, "pageshow", (event) => {
    if (event.persisted) receive(storedToken());
  });
  scope.listen(window, "vizha:session-invalidated", invalidate);
}
