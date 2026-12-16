import assert from "node:assert/strict";

export async function finishEditorSteps(page) {
  const next = page.locator("[data-quick-next]");
  const cart = page.locator("[data-quick-add]");
  await page.locator("#personalize-form").waitFor();
  for (let i = 0; i < 4 && (await next.isVisible()); i++) {
    assert(await cart.isHidden());
    await next.click();
  }
  await cart.waitFor();
  assert(await next.isHidden());
}
