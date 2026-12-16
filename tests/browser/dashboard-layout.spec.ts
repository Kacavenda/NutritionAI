import { test, expect, type Locator } from '@playwright/test';

async function bounds(locator: Locator) {
  const rect = await locator.boundingBox();
  expect(rect).not.toBeNull();
  return rect!;
}

for (const theme of ['light', 'dark'] as const) {
  test(`${theme}: compact two-column dashboard, aligned macros and unobstructed footer`, async ({ page }) => {
    const messages: string[] = [];
    page.on('pageerror', (error) => messages.push(error.message));
    page.on('console', (message) => {
      if (['warning', 'error'].includes(message.type())) messages.push(message.text());
    });
    await page.emulateMedia({ colorScheme: theme });
    await page.clock.install({ time: new Date('2026-10-14T10:00:00Z') });

    // 440x956 is the primary phone-sized preview; smaller usable heights stress
    // scrolling. Browser emulation does not reproduce native iOS safe-area APIs.
    for (const viewport of [{ width: 440, height: 956 }, { width: 440, height: 840 }, { width: 390, height: 844 }, { width: 375, height: 812 }, { width: 320, height: 640 }]) {
      await page.setViewportSize(viewport);
      await page.goto('/');
      await expect(page.getByTestId('calorie-ring')).toBeVisible();
      const ring = await bounds(page.getByTestId('calorie-ring'));
      const remaining = await bounds(page.getByTestId('remaining-calories'));
      const hydration = await bounds(page.getByTestId('hydration-card'));
      expect(ring.x + ring.width).toBeLessThanOrEqual(remaining.x);
      expect(Math.abs(remaining.x - hydration.x)).toBeLessThan(1);
      expect(remaining.y + remaining.height).toBeLessThanOrEqual(hydration.y);
      expect(Math.abs(ring.width - ring.height)).toBeLessThan(1);
      expect((await bounds(page.getByTestId('calorie-card'))).height).toBeLessThan(350);

      for (const part of ['macro-', 'macro-label-', 'macro-value-', 'macro-bar-']) {
        const boxes = await Promise.all(['P', 'UH', 'M'].map((key) => bounds(page.getByTestId(`${part}${key}`))));
        for (const box of boxes.slice(1)) {
          expect(Math.abs(box.y - boxes[0].y)).toBeLessThan(1);
          expect(Math.abs(box.height - boxes[0].height)).toBeLessThan(1);
          if (part === 'macro-') expect(Math.abs(box.width - boxes[0].width)).toBeLessThan(1);
        }
      }
      const carbLabel = page.getByTestId('macro-label-UH');
      expect(await carbLabel.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
      expect(await carbLabel.evaluate((element) => element.scrollHeight <= element.clientHeight)).toBe(true);
      await expect(page.getByRole('button', { name: 'Otvori podešavanja' })).toHaveCount(0);

      const action = page.getByRole('button', { name: 'Piši AI asistentu', exact: true });
      await expect(action).toBeInViewport({ ratio: 1 });
      const actionBefore = await bounds(action);
      expect(actionBefore.height).toBeGreaterThanOrEqual(44);
      const tabsBefore = await bounds(page.getByRole('tablist'));
      expect(actionBefore.y + actionBefore.height).toBeLessThanOrEqual(tabsBefore.y);
      const scroll = page.getByTestId('screen-scroll');
      await scroll.evaluate((element) => { element.scrollTop = element.scrollHeight; });
      const weight = await bounds(page.getByTestId('weight-card'));
      const actionAfter = await bounds(action);
      expect(weight.y + weight.height).toBeLessThanOrEqual(actionAfter.y);
      expect(actionAfter.y).toBe(actionBefore.y);
      expect((await bounds(page.getByRole('tablist'))).y).toBe(tabsBefore.y);
      for (const name of ['index', 'nutrition', 'ai', 'weight', 'settings']) {
        const label = page.getByTestId(`tab-label-${name}`);
        await expect(label).toBeInViewport({ ratio: 1 });
        const rect = await bounds(label);
        expect(rect.y + rect.height).toBeLessThanOrEqual(tabsBefore.y + tabsBefore.height);
        expect(await label.evaluate((element) => element.scrollWidth <= element.clientWidth && element.scrollHeight <= element.clientHeight)).toBe(true);
      }
      if (viewport.width === 440 && viewport.height === 956) {
        await scroll.evaluate((element) => { element.scrollTop = 0; });
        await page.screenshot({ path: `docs/screenshots/dashboard-refined-${theme}.png` });
      }
    }
    expect(messages).toEqual([]);
  });
}
