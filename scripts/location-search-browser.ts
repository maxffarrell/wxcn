import { chromium, expect } from '@playwright/test';

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
	const page = await browser.newPage({
		viewport: { width: 375, height: 580 },
		reducedMotion: 'reduce'
	});
	page.on('pageerror', (error) => console.error(error.message));
	await page.route('**/api/tides?*', (route) => route.fulfill({ json: { predictions: [] } }));
	let available = true;
	await page.route('**/api/forecast?*', (route) =>
		route.fulfill(
			available
				? {
						json: {
							location: { latitude: 41.88, longitude: -87.63, timeZone: 'America/Chicago' },
							forecast: [
								{
									name: 'Today',
									temperature: 70,
									temperatureUnit: 'F',
									shortForecast: 'Sunny',
									isDaytime: true
								}
							]
						}
					}
				: { status: 503, json: { message: 'Unavailable' } }
		)
	);
	await page.goto(process.env.WXCN_SITE_URL ?? 'http://127.0.0.1:8799', {
		waitUntil: 'domcontentloaded',
		timeout: 60000
	});
	await page.locator('astro-island:not([ssr]) [data-slot=designer]').waitFor();
	const trigger = page.getByRole('button', { name: /Change location/ });
	const input = page.getByRole('combobox', { name: 'Search US cities' });
	await trigger.click();
	await input.fill('san');
	const options = page.getByRole('option');
	await expect(options).toHaveCount(8);
	await input.press('ArrowUp');
	await expect(options.last()).toHaveAttribute('aria-selected', 'true');
	await expect(options.last()).toBeInViewport({ ratio: 0.95 });
	await input.press('ArrowDown');
	await expect(options.first()).toHaveAttribute('aria-selected', 'true');
	await expect(options.first()).toBeInViewport({ ratio: 0.95 });
	await input.fill('Chicago IL');
	await expect(options.first()).toHaveText('Chicago, IL');
	await input.press('ArrowDown');
	await input.press('Enter');
	await expect(trigger).toHaveAccessibleName(/Chicago, IL/);
	available = false;
	await trigger.click();
	await input.fill('Boston MA');
	await page.getByRole('option', { name: 'Boston, MA', exact: true }).click();
	await expect(page.getByText(/Could not load weather for Boston, MA/)).toBeVisible();
	await expect(trigger).toHaveAccessibleName(/Austin, TX/);
} finally {
	await browser.close();
}
