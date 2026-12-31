import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

test('Astro SVGO still optimizes CSS selectors with the patched selector dependency stack', async () => {
	const webRequire = createRequire(new URL('../apps/web/package.json', import.meta.url));
	const astroRequire = createRequire(webRequire.resolve('astro/package.json'));
	const { optimize } = await import(pathToFileURL(astroRequire.resolve('svgo')).href);
	const result = optimize(
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><style>g > .mark { fill: red; }</style><g><path class="mark" d="M1 1h10v10H1z"/></g></svg>'
	);
	assert.match(result.data, /<svg/);
	assert.match(result.data, /<path/);
	assert.match(result.data, /(?:fill="red"|fill="#f00"|fill:red|fill:#f00)/);
});
