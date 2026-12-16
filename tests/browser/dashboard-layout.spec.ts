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
      const scroll = page.getByTestId('screen-scroll').filter({has:page.getByTestId('calorie-ring')});
      await scroll.evaluate((element) => { element.scrollTop = element.scrollHeight; });
      const weight = await bounds(page.getByTestId('weight-card'));
      const actionAfter = await bounds(action);
      expect(weight.y + weight.height).toBeLessThanOrEqual(actionAfter.y);
      expect(actionAfter.y).toBe(actionBefore.y);
      expect((await bounds(page.getByRole('tablist'))).y).toBe(tabsBefore.y);
      for (const name of ['index', 'nutrition', 'training', 'ai', 'weight', 'settings']) {
        const tab = page.getByTestId(`tab-${name}`);
        await expect(tab).toBeInViewport({ ratio: 1 });
        await expect(tab).toHaveAttribute('aria-selected', String(name === 'index'));
        const box = await bounds(tab);
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
        const label = page.getByTestId(`tab-label-${name}`);
        if (name !== 'index') {
          await expect(label).not.toBeInViewport();
          continue;
        }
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

for (const theme of ['dark', 'light'] as const) {
  test(`${theme}: only the active destination expands in the six-tab dock`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'no-preference' });
    await page.setViewportSize({ width: theme === 'light' ? 320 : 440, height: 844 });
    await page.goto('/');
    const dock = page.getByRole('tablist');
    const tabs = dock.getByRole('tab');
    await expect(tabs).toHaveCount(6);
    await expect(dock.getByRole('tab', { selected: true })).toHaveAccessibleName('Početna');
    const order = ['index', 'nutrition', 'training', 'ai', 'weight', 'settings'];
    const baseline = await bounds(dock);
    for (const name of ['training', 'weight', 'settings', 'ai', 'nutrition', 'index']) {
      const active = tabs.nth(order.indexOf(name));
      await expect(active).toHaveAttribute('data-testid', 'tab-' + name);
      await active.click();
      await expect(active).toHaveAttribute('aria-selected', 'true');
      await expect(dock.getByRole('tab', { selected: true })).toHaveCount(1);
      if (name === 'training') await expect(page.getByRole('heading', {name:'Treninzi'})).toBeVisible();
      const label = dock.getByTestId('tab-label-' + name);
      await expect(label).toBeInViewport({ ratio: 1 });
      await expect.poll(() => label.evaluate(el => el.clientWidth > 0 && el.scrollWidth <= el.clientWidth)).toBe(true);
      for (const other of order.filter(key => key !== name)) {
        await expect(dock.getByTestId('tab-label-' + other)).not.toBeInViewport();
      }
      const boxes = await Promise.all(order.map(key => bounds(dock.getByTestId('tab-' + key))));
      expect(boxes.every(box => box.width >= 43.9 && box.height >= 44)).toBe(true);
      expect(boxes[order.indexOf(name)].width).toBe(Math.max(...boxes.map(box => box.width)));
      expect((await bounds(dock)).y).toBe(baseline.y);
    }
  });
}
