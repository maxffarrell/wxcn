import { chromium, expect } from '@playwright/test';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const base = process.env.WXCN_SITE_URL ?? 'http://127.0.0.1:8799';
try {
	for (const path of ['/', '/react', '/vue']) {
		const page = await browser.newPage({
			viewport: { width: 375, height: 750 },
			permissions: ['geolocation'],
			geolocation: { latitude: 40.7, longitude: -74.014 },
			reducedMotion: 'reduce'
		});
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await page.route('**/api/**', (route) => route.fulfill({ status: 503, json: {} }));
		let available = false;
		const lookups: URL[] = [];
		await page.route('https://api.tidesandcurrents.noaa.gov/**', (route) => {
			const url = new URL(route.request().url());
			lookups.push(url);
			const stamp = (minutes: number) =>
				new Date(Date.now() + minutes * 60000).toISOString().slice(0, 16).replace('T', ' ');
			const ok =
				available &&
				url.searchParams.get('station') === '8518750' &&
				url.searchParams.get('interval') === 'hilo';
			return route.fulfill({
				status: ok ? 200 : 503,
				headers: { 'Access-Control-Allow-Origin': '*' },
				json: ok
					? {
							predictions: [
								{ t: stamp(-180), v: '0.2', type: 'L' },
								{ t: stamp(180), v: '4.5', type: 'H' }
							]
						}
					: {}
			});
		});
		await page.goto(new URL(path + '?item=tides', base).href);
		const retry = page.getByRole('button', { name: 'Retry tides' }).first();
		await expect(retry).toBeVisible();
		available = true;
		await retry.click();
		await expect(page.getByText('High/low predictions only').first()).toBeVisible();
		await expect(page.getByText(/The Battery/i).first()).toBeVisible();
		expect(lookups.length).toBeGreaterThan(0);
		for (const url of lookups) {
			expect(url.searchParams.has('latitude') || url.searchParams.has('longitude')).toBe(false);
		}
		expect(errors).toEqual([]);
		await page.close();
	}
} finally {
	await browser.close();
}
