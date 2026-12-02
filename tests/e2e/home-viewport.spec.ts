import { test, expect } from '@playwright/test';

for (const [width, height, zoom] of [
  [390, 844, 1],
  [1440, 900, 1],
  [1440, 1100, 1],
  [1280, 600, 1],
  [320, 500, 1],
  [390, 600, 2],
]) {
  test(`Home preenche viewport sem cortar conteúdo ${width}x${height} fonte ${zoom}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: width!, height: height! });
    await page.goto('/');
    await page.evaluate(async (zoom) => {
      await document.fonts.ready;
      if (zoom === 2) document.documentElement.style.fontSize = '200%';
    }, zoom);
    const hero = (await page.locator('.portal-hero').boundingBox())!;
    const scrollRail = (await page
      .locator('.portal-scroll-rail')
      .boundingBox())!;
    expect(hero.y + hero.height).toBeGreaterThanOrEqual(height! - 1);
    expect(scrollRail.y + scrollRail.height).toBeLessThanOrEqual(
      hero.y + hero.height + 1,
    );
    if (
      (width === 1440 && height === 1100) ||
      (width === 390 && height === 844)
    )
      expect(hero.y + hero.height).toBeLessThanOrEqual(height! + 24);
    for (const element of await page
      .locator(
        '.portal-center > *, .portal-primary-row a, .portal-dock, .portal-scroll-cue',
      )
      .all()) {
      const box = (await element.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(hero.y);
      expect(box.y + box.height).toBeLessThanOrEqual(hero.y + hero.height + 1);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    if ((zoom === 1 && width === 1440) || (width === 390 && height === 844))
      await page.screenshot({
        path: `test-results/home/home-first-${width}x${height}.png`,
        animations: 'disabled',
      });
  });
}
