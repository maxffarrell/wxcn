<script lang="ts">
	import WeatherShaderBackground, {
		type WeatherShaderMode
	} from '@wxcn/svelte/components/wxcn/WeatherShaderBackground.svelte';
	import { getPage } from '$lib/page.svelte.js';
	const page = getPage();

	const modes: WeatherShaderMode[] = [
		'sunrise',
		'sunset',
		'clear',
		'partly-cloudy',
		'haze',
		'fog',
		'wind',
		'cloudy',
		'thunderstorm',
		'rain',
		'heavy-rain',
		'drizzle',
		'snow',
		'heavy-snow',
		'wintry-mix',
		'clear-night',
		'partly-cloudy-night',
		'drizzle-night'
	];

	function label(mode: WeatherShaderMode) {
		return mode[0].toUpperCase() + mode.slice(1).replaceAll('-', ' ');
	}

	const requestedMode = $derived(page.url.searchParams.get('mode'));
	const mode = $derived(
		modes.includes(requestedMode as WeatherShaderMode)
			? (requestedMode as WeatherShaderMode)
			: 'rain'
	);
</script>

<svelte:head>
	<title>Shader preview</title>
</svelte:head>

<main class="min-h-[calc(100dvh-4rem)] bg-background p-4 text-foreground">
	<div class="mx-auto grid max-w-[1180px] grid-cols-1 gap-4 md:grid-cols-[180px_minmax(0,1fr)]">
		<nav
			aria-label="Sky conditions"
			class="grid grid-cols-2 content-start gap-1.5 sm:grid-cols-3 md:grid-cols-1"
		>
			{#each modes as item (item)}
				<a
					href={`/shader-preview?mode=${item}`}
					aria-current={mode === item ? 'page' : undefined}
					class="flex min-h-10 items-center rounded-lg border px-2 py-1 text-left text-sm transition-colors hover:bg-muted data-[active=true]:bg-primary data-[active=true]:text-primary-foreground"
					data-active={mode === item}
				>
					{label(item)}
				</a>
			{/each}
		</nav>

		<section
			class="relative row-start-1 h-[45svh] overflow-hidden rounded-xl border bg-card shadow-sm md:row-auto md:h-[720px]"
		>
			<WeatherShaderBackground {mode} />
			<div
				class="absolute top-5 left-5 rounded-md bg-black/50 px-3 py-2 text-sm font-medium text-white backdrop-blur"
			>
				{label(mode)}
			</div>
		</section>
	</div>
</main>
