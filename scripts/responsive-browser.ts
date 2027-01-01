import { chromium, expect } from '@playwright/test';

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const base = process.env.WXCN_SITE_URL ?? 'http://127.0.0.1:8799';

try {
	const page = await browser.newPage({ hasTouch: true, reducedMotion: 'reduce' });
	await page.route('**/api/**', (route) => route.fulfill({ status: 503, json: {} }));
	for (const [path, width, height] of [
		['/', 320, 568],
		['/react', 667, 375],
		['/vue', 768, 900],
		['/', 1536, 900],
		['/vue/docs/components', 375, 740],
		['/react/docs/endpoints', 320, 640],
		['/shader-preview', 360, 740]
	] as const) {
		await page.setViewportSize({ width, height });
		await page.goto(new URL(path, base).href);
		await page.locator('astro-island:not([ssr]) main').first().waitFor();
		const overflow = await page
			.locator(
				'html, header, [data-slot="preview-scroll"], [aria-label="Card collection"], [data-slot="preview"]'
			)
			.evaluateAll((nodes) =>
				nodes
					.filter((node) => node.scrollWidth > node.clientWidth + 1)
					.map((node) => node.outerHTML.slice(0, 120))
			);
		expect(overflow, `${path} at ${width}px`).toEqual([]);
		if (path.includes('/docs/')) {
			const links = page.getByRole('navigation', { name: 'On this page' }).getByRole('link');
			await expect(links).toHaveCount(4);
			for (const link of await links.all()) {
				const href = await link.getAttribute('href');
				await expect(page.locator(`h2${href}`)).toHaveCount(1);
			}
			continue;
		}
		if (path === '/shader-preview') {
			await expect(page.getByRole('navigation', { name: 'Sky conditions' })).toBeVisible();
			continue;
		}
		await expect(page.getByRole('button', { name: 'Reset appearance' })).toBeInViewport();
		await page.getByText('Get Code', { exact: true }).click();
		await expect(page.getByRole('dialog')).toBeInViewport({ ratio: 0.98 });
		await page.keyboard.press('Escape');
		const preview = page.locator('[data-slot="preview-scroll"]');
		await preview.evaluate((node) => (node.scrollTop = node.scrollHeight));
		await page.getByRole('button', { name: 'Moon', exact: true }).click();
		await expect(preview).toHaveJSProperty('scrollTop', 0);
	}
} finally {
	await browser.close();
}
