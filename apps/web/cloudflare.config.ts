import { bindings, defineConfig } from 'cf/config';

// The Cloudflare Vite plugin collects client assets from Astro's build output.
// Preserve the existing Worker identity and settings in both modes.
export default defineConfig(({ mode }) => ({
	accountId: 'ecb6cf90208469786cff01f71ef0a8cd',
	worker: {
		name: mode === 'preview' ? 'wxcn-preview' : 'wxcn',
		compatibilityDate: '2026-09-06',
		compatibilityFlags: ['nodejs_compat'],
		entrypoint: '@astrojs/cloudflare/entrypoints/server',
		observability: { enabled: true },
		...(mode === 'preview' ? { workersDev: true } : { domains: ['wxcn.dev'] }),
		env: { ASSETS: bindings.assets() }
	}
}));
