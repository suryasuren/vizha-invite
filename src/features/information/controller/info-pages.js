import { notify } from "@/lib/notifications";
import { clearDraftRecovery } from "@/features/studio/controller/studio-document";

export default function initialize(scope) {
  (() => {
    const faq = scope.querySelector(".ip-faq");
    if (faq && scope.getElementById("faq-search")) {
      const input = scope.getElementById("faq-search");
      const chips = [...scope.querySelectorAll("[data-faq-topic]")];
      const groups = [...faq.querySelectorAll("[data-faq-group]")];
      const empty = scope.querySelector(".ip-faq-empty");
      let topic = "all";
      const filter = () => {
        const terms = input.value
          .trim()
          .toLocaleLowerCase()
          .split(/\s+/)
          .filter(Boolean);
        let shown = 0;
        groups.forEach((group) => {
          let groupShown = 0;
          const topicMatch =
            topic === "all" || group.dataset.faqGroup === topic;
          group.querySelectorAll(".ip-q").forEach((item) => {
            const text = item.textContent.toLocaleLowerCase();
            const match =
              topicMatch && terms.every((term) => text.includes(term));
            item.hidden = !match;
            if (terms.length) item.open = match;
            if (match) groupShown++;
          });
          group.hidden = !groupShown;
          shown += groupShown;
        });
        empty.hidden = shown > 0;
        chips.forEach((chip) =>
          chip.setAttribute(
            "aria-pressed",
            String(chip.dataset.faqTopic === topic),
          ),
        );
      };
      scope.listen(input, "input", filter);
      chips.forEach((chip) =>
        scope.listen(chip, "click", () => {
          topic = chip.dataset.faqTopic;
          filter();
        }),
      );
      scope.querySelector("[data-faq-reset]")?.addEventListener("click", () => {
        input.value = "";
        topic = "all";
        filter();
        input.focus();
      });
      const q = new URLSearchParams(location.search).get("q");
      if (q) {
        input.value = q;
        filter();
      }
    }
    const clear = scope.querySelector("[data-clear-local]");
    if (clear) {
      const status = scope.querySelector(".ip-clear-status");
      scope.listen(clear, "click", async () => {
        if (
          !confirm(
            "Remove Vizha’s saved designs, drafts and preferences from this browser? This cannot be undone.",
          )
        )
          return;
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
              status.textContent =
                "Close other Vizha tabs to finish clearing saved projects and original uploads.";
            };
          });
          status.textContent =
            "Done. Vizha’s saved site data, projects and original uploads in this browser have been cleared. Refresh any other open Vizha tabs.";
          scope
            .querySelectorAll(".saved-count,[data-saved-count]")
            .forEach((badge) => {
              badge.hidden = true;
              badge.textContent = "0";
            });
        } catch {
          status.textContent =
            "Your browser blocked access to its storage. You can clear site data from your browser settings.";
          notify(status.textContent);
        }
      });
    }
    const tocLinks = [...scope.querySelectorAll("[data-toc]")];
    if (tocLinks.length) {
      const toc = scope.querySelector(".lg-toc");
      const small = matchMedia("(max-width:900px)");
      const syncOpen = () => {
        toc.open = !small.matches;
      };
      syncOpen();
      small.addEventListener?.("change", syncOpen);
      tocLinks.forEach((link) =>
        scope.listen(link, "click", () => {
          if (small.matches) toc.open = false;
        }),
      );
      const sections = tocLinks
        .map((link) => scope.getElementById(link.dataset.toc))
        .filter(Boolean);
      const mark = (id) =>
        tocLinks.forEach((link) => {
          const on = link.dataset.toc === id;
          link.classList.toggle("is-active", on);
          if (on) link.setAttribute("aria-current", "location");
          else link.removeAttribute("aria-current");
        });
      let frame = 0;
      const update = () => {
        frame = 0;
        let current = sections[0]?.id;
        for (const section of sections)
          if (section.getBoundingClientRect().top <= innerHeight * 0.3)
            current = section.id;
        if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4)
          current = sections.at(-1)?.id;
        mark(current);
      };
      scope.listen(
        window,
        "scroll",
        () => {
          if (!frame) frame = scope.requestAnimationFrame(update);
        },
        {
          passive: true,
        },
      );
      update();
    }
    const tabs = [...scope.querySelectorAll("[data-av-lang]")];
    if (tabs.length) {
      const word = scope.getElementById("av-word");
      const reduce = matchMedia("(prefers-reduced-motion: reduce)");
      let index = 0,
        timer = 0,
        visible = false,
        held = false;
      const show = (i, focus) => {
        index = (i + tabs.length) % tabs.length;
        const tab = tabs[index];
        tabs.forEach((t) => {
          const on = t === tab;
          t.setAttribute("aria-selected", String(on));
          t.tabIndex = on ? 0 : -1;
        });
        word.classList.remove("is-in");
        void word.offsetWidth;
        word.textContent = tab.dataset.avWord;
        word.lang = tab.dataset.avLang;
        word.setAttribute("aria-labelledby", tab.id);
        word.classList.add("is-in");
        if (focus) tab.focus();
      };
      const schedule = () => {
        scope.clearInterval(timer);
        if (visible && !held && !reduce.matches)
          timer = scope.setInterval(() => show(index + 1), 2600);
      };
      tabs.forEach((tab, i) =>
        scope.listen(tab, "click", () => {
          held = true;
          show(i);
          schedule();
        }),
      );
      scope.listen(tabs[0].parentElement, "keydown", (e) => {
        const move = {
          ArrowRight: 1,
          ArrowLeft: -1,
        }[e.key];
        if (move) {
          e.preventDefault();
          held = true;
          show(index + move, true);
          schedule();
        }
      });
      scope
        .observe(
          IntersectionObserver,
          ([entry]) => {
            visible = entry.isIntersecting;
            schedule();
          },
          {
            threshold: 0.4,
          },
        )
        .observe(word);
    }
  })();
}
