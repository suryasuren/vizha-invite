import assert from "node:assert/strict";

// WCAG 2.5.8 permits an equivalent, sufficiently sized control on the same page.
// Verify the actual alternative action; never waive target-size for other controls.
export async function verifyStudioTargetAlternatives(page, violations) {
  const exceptions = [];
  const remaining = [];
  for (const violation of violations) {
    if (violation.id !== "target-size") {
      remaining.push(violation);
      continue;
    }
    const unresolved = [];
    for (const node of violation.nodes) {
      const selector =
        node.target.length === 1 && typeof node.target[0] === "string"
          ? node.target[0]
          : null;
      const id =
        selector &&
        (await page
          .locator(selector)
          .evaluate((element) =>
            element.matches(
              "#canvas-wrap .studio-object[role=button][data-layer]",
            )
              ? element.dataset.layer
              : null,
          ));
      if (!id || !/^[a-zA-Z0-9-]+$/.test(id)) {
        unresolved.push(node);
        continue;
      }
      const tools = page.locator('[data-mobile="tools"]');
      if (await tools.isVisible()) await tools.click();
      await page.locator('[data-tab="layers"]').first().click();
      const alternative = page.locator(
        `#layer-list button[data-select="${id}"]`,
      );
      await alternative.scrollIntoViewIfNeeded();
      const bounds = await alternative.boundingBox();
      assert(
        bounds && bounds.width >= 24 && bounds.height >= 24,
        `Equivalent control for ${id} must meet target size`,
      );
      assert.equal(await alternative.isEnabled(), true);
      assert((await alternative.innerText()).trim());
      await alternative.click();
      assert.equal(
        await page
          .locator(`#canvas-wrap [data-layer="${id}"]`)
          .getAttribute("aria-pressed"),
        "true",
      );
      exceptions.push({
        rule: "target-size",
        target: node.target,
        reason:
          "WCAG 2.5.8 Equivalent: the native Layers button selects this same artwork element",
        alternative: `#layer-list button[data-select="${id}"]`,
        width: bounds.width,
        height: bounds.height,
        verifiedSelection: true,
        reference:
          "https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html",
      });
    }
    if (unresolved.length) remaining.push({ ...violation, nodes: unresolved });
  }
  if (exceptions.length) {
    await page.locator('[data-tab="details"]').first().click();
    const canvas = page.locator('[data-mobile="canvas"]');
    if (await canvas.isVisible()) await canvas.click();
  }
  return { remaining, exceptions };
}
