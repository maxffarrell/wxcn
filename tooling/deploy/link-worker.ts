import { access, mkdir, readFile, writeFile } from 'node:fs/promises';

// Astro 7.4+ with @astrojs/cloudflare 15 writes Cloudflare Build Output
// instead of the old generated Wrangler config. Keep the existing Workers
// Builds root deploy command working until that project switches to cf.
const output = new URL('../../apps/web/.cloudflare/output/v1/', import.meta.url);
const rootConfig = JSON.parse(await readFile(new URL('config.json', output), 'utf8'));
const workerDir = new URL('workers/default/', output);
const worker = JSON.parse(await readFile(new URL('worker.config.json', workerDir), 'utf8'));
const mode = rootConfig.buildContext?.mode;
if (
	rootConfig.buildContext?.isPreview !== false ||
	mode !== 'production' ||
	worker.name !== 'wxcn' ||
	worker.domains?.length !== 1 ||
	worker.domains[0] !== 'wxcn.dev' ||
	worker.env?.ASSETS?.type !== 'assets' ||
	Object.keys(worker.env ?? {}).length !== 1 ||
	worker.manifest?.type !== 'partial' ||
	typeof worker.manifest.mainModule !== 'string' ||
	!/^[\w.-]+\.mjs$/.test(worker.manifest.mainModule)
) {
	throw new Error('Unexpected Cloudflare production build output; refusing Wrangler redirect.');
}

const main = `./bundle/${worker.manifest.mainModule}`;
await access(new URL(main, workerDir));
await access(new URL('assets/r/weather-forecast.json', workerDir));

// The new Vite plugin has already bundled the Worker. Include its emitted
// ESM chunks as modules, and never expose the server bundle as static assets.
await writeFile(
	new URL('wrangler.json', workerDir),
	JSON.stringify({
		name: worker.name,
		account_id: rootConfig.settings.accountId,
		main,
		base_dir: './bundle',
		no_bundle: true,
		find_additional_modules: true,
		rules: [{ type: 'ESModule', globs: ['**/*.mjs'], fallthrough: true }],
		compatibility_date: worker.compatibilityDate,
		compatibility_flags: worker.compatibilityFlags,
		...(typeof worker.workersDev === 'boolean' ? { workers_dev: worker.workersDev } : {}),
		assets: { directory: './assets', binding: 'ASSETS' },
		routes: worker.domains.map((pattern: string) => ({ pattern, custom_domain: true })),
		observability: worker.observability
	})
);
const directory = new URL('../../.wrangler/deploy/', import.meta.url);
await mkdir(directory, { recursive: true });
await writeFile(
	new URL('config.json', directory),
	JSON.stringify({
		configPath: '../../apps/web/.cloudflare/output/v1/workers/default/wrangler.json'
	})
);
