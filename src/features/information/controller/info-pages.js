import { notify } from "@/lib/notifications";
import { clearDraftRecovery } from "@/features/studio/controller/studio-document";

export default function initialize(scope) {
  const clear = scope.querySelector("[data-clear-local]");
  if (clear) {
    const status = scope.querySelector(".ip-clear-status");
    let clearing = false;
    scope.listen(clear, "click", async () => {
      if (clearing) return;
      if (
        !confirm(
          "Remove Vizha’s saved designs, drafts and preferences from this browser? This cannot be undone.",
        )
      )
        return;
      clearing = true;
      clear.disabled = true;
      clearDraftRecovery();
      try {
        Object.keys(localStorage)
          .filter(
            (key) =>
              key.startsWith("vow-and-bloom-") || key.startsWith("vizha-"),
          )
          .forEach((key) => {
            localStorage.removeItem(key);
          });
        Object.keys(sessionStorage)
          .filter((key) => key.startsWith("vizha-"))
          .forEach((key) => sessionStorage.removeItem(key));
        status.textContent = "Clearing saved projects and original uploads…";
        await new Promise((resolve, reject) => {
          const request = indexedDB.deleteDatabase("vizha-studio-library");
          request.onsuccess = resolve;
          request.onerror = () => reject(request.error);
          request.onblocked = () => {
            if (!scope.disposed)
              status.textContent =
                "Close other Vizha tabs to finish clearing saved projects and original uploads.";
          };
        });
        if (scope.disposed) return;
        status.textContent =
          "Done. Vizha’s saved site data, projects and original uploads in this browser have been cleared. Refresh any other open Vizha tabs.";
        scope
          .querySelectorAll(".saved-count,[data-saved-count]")
          .forEach((badge) => {
            badge.hidden = true;
            badge.textContent = "0";
          });
      } catch {
        if (scope.disposed) return;
        status.textContent =
          "Your browser blocked access to its storage. You can clear site data from your browser settings.";
        notify(status.textContent);
      } finally {
        clearing = false;
        if (!scope.disposed) clear.disabled = false;
      }
    });
  }
}
