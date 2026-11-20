import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { PNG } from "pngjs";
import pixelmatch from "pixelmatch";

export async function cssEquivalence(baselineRoot, outputRoot) {
  if (!baselineRoot) return null;
  const files = ["styles.css", "assets/premium.css"];
  const styles = await Promise.all(
    files.map(async (file) => {
      const before = await readFile(resolve(baselineRoot, file), "utf8");
      const after = await readFile(resolve("public", file), "utf8");
      return { href: "/" + file, before, after };
    }),
  );
  const directory = resolve(outputRoot, "css-equivalence");
  await mkdir(directory, { recursive: true });
  const results = [];
  const report = {
    status: "INCOMPLETE",
    scope:
      "Controlled same-document stylesheet comparison. DOM, artwork, fonts, viewport and interaction state are shared; computed styles include pseudo-elements and geometry. Pixel differences remain reported without threshold relaxation.",
    sources: styles.map(({ href, before, after }) => ({
      href,
      before: createHash("sha256").update(before).digest("hex"),
      after: createHash("sha256").update(after).digest("hex"),
    })),
    results,
  };
  await writeFile(
    resolve(directory, "report.json"),
    JSON.stringify({ ...report, status: "INCOMPLETE" }, null, 2),
  );
  const settled = async (page) => {
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((r) =>
        requestAnimationFrame(() => requestAnimationFrame(r)),
      );
    });
  };
  const fingerprint = (page, phase) =>
    page.evaluate(async (phase) => {
      const elements = [...document.body.querySelectorAll("*")];
      const values = elements.map((element) => {
        const box = element.getBoundingClientRect();
        const styles = [null, "::before", "::after"].map((pseudo) => {
          const css = getComputedStyle(element, pseudo);
          return [...css].map((key) => [key, css.getPropertyValue(key)]);
        });
        return [
          element.tagName,
          element.id,
          element.getAttribute("class"),
          [box.x + scrollX, box.y + scrollY, box.width, box.height],
          styles,
        ];
      });
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(JSON.stringify(values)),
      );
      const differences = [];
      if (phase === "before") window.__vizhaCSSBefore = values;
      else {
        const previous = window.__vizhaCSSBefore;
        for (let i = 0; i < Math.max(previous.length, values.length); i++) {
          const before = previous[i],
            after = values[i];
          if (JSON.stringify(before) === JSON.stringify(after)) continue;
          if (
            !before ||
            !after ||
            JSON.stringify(before.slice(0, 4)) !==
              JSON.stringify(after.slice(0, 4))
          )
            differences.push({
              index: i,
              before: before?.slice(0, 4),
              after: after?.slice(0, 4),
            });
          for (let pseudo = 0; pseudo < 3; pseudo++) {
            const oldStyles = new Map(before?.[4]?.[pseudo] || []);
            const newStyles = new Map(after?.[4]?.[pseudo] || []);
            for (const key of new Set([
              ...oldStyles.keys(),
              ...newStyles.keys(),
            ])) {
              if (oldStyles.get(key) !== newStyles.get(key))
                differences.push({
                  index: i,
                  element: before?.slice(0, 3),
                  pseudo,
                  property: key,
                  before: oldStyles.get(key),
                  after: newStyles.get(key),
                });
            }
          }
        }
        delete window.__vizhaCSSBefore;
      }
      return {
        differences,
        elements: elements.length,
        sha256: [...new Uint8Array(digest)]
          .map((x) => x.toString(16).padStart(2, "0"))
          .join(""),
      };
    }, phase);
  const compare = async (page, name) => {
    assert(/^[a-zA-Z0-9_-]+$/.test(name));
    let result;
    const position = await page.evaluate(() => ({
      left: scrollX,
      top: scrollY,
    }));
    const restorePosition = async () => {
      await page.evaluate(
        (position) => window.scrollTo({ ...position, behavior: "instant" }),
        position,
      );
      await settled(page);
    };
    try {
      await page.evaluate((styles) => {
        window.__vizhaCSSComparison = [];
        for (const item of styles) {
          for (const link of document.querySelectorAll(
            'link[rel="stylesheet"]',
          )) {
            if (new URL(link.href).pathname !== item.href) continue;
            const style = document.createElement("style");
            style.textContent = item.before;
            link.before(style);
            const disabled = link.disabled;
            link.disabled = true;
            window.__vizhaCSSComparison.push({
              link,
              style,
              disabled,
              after: item.after,
            });
          }
        }
      }, styles);
      await settled(page);
      await restorePosition();
      await page.screenshot({ fullPage: false, animations: "disabled" });
      await settled(page);
      await restorePosition();
      const before = PNG.sync.read(
        await page.screenshot({
          path: resolve(directory, name + "-before.png"),
          fullPage: false,
          animations: "disabled",
        }),
      );
      const beforeState = await fingerprint(page, "before");
      await page.evaluate(() => {
        for (const item of window.__vizhaCSSComparison)
          item.style.textContent = item.after;
      });
      await settled(page);

      await restorePosition();
      const after = PNG.sync.read(
        await page.screenshot({
          path: resolve(directory, name + "-after.png"),
          fullPage: false,
          animations: "disabled",
        }),
      );
      const afterState = await fingerprint(page, "after");
      const dimensionsMatch =
        before.width === after.width && before.height === after.height;
      const changedPixels = dimensionsMatch
        ? pixelmatch(
            before.data,
            after.data,
            null,
            before.width,
            before.height,
            { threshold: 0, includeAA: true },
          )
        : null;
      result = {
        name: "Stylesheet equivalence: " + name,
        status:
          dimensionsMatch &&
          beforeState.elements === afterState.elements &&
          beforeState.sha256 === afterState.sha256
            ? "PASS"
            : "FAIL",
        computedStylesAndGeometryEqual:
          beforeState.sha256 === afterState.sha256,
        elements: beforeState.elements,
        differences: afterState.differences,
        dimensionsMatch,
        changedPixels,
        pixelIdentical: changedPixels === 0,
      };
    } finally {
      await page.evaluate(() => {
        for (const item of window.__vizhaCSSComparison || []) {
          item.link.disabled = item.disabled;
          item.style.remove();
        }
        delete window.__vizhaCSSComparison;
        delete window.__vizhaCSSBefore;
      });
      results.push(
        result || { name, status: "FAIL", reason: "Comparison interrupted" },
      );
      await writeFile(
        resolve(directory, "report.json"),
        JSON.stringify(report, null, 2),
      );
    }
    return result;
  };
  compare.finish = async (coverageComplete) => {
    report.status =
      coverageComplete &&
      results.length > 0 &&
      results.every((result) => result.status === "PASS")
        ? "PASS"
        : "FAIL";
    await writeFile(
      resolve(directory, "report.json"),
      JSON.stringify(report, null, 2),
    );
  };
  return compare;
}
