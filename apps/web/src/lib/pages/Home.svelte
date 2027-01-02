<script lang="ts">
	import { decodePreset as decodeReactPreset } from 'shadcn/preset';
	import ReactForecast from '$lib/components/react-forecast.svelte';
	import VueForecast from '$lib/components/vue-forecast.svelte';
	import LocationSearch from '$lib/components/site/location-search.svelte';
	import { getContext, onMount } from 'svelte';
	import { getPage } from '$lib/page.svelte.js';
	const page = getPage();
	const isReact = $derived(page.framework === 'react');
	const NativeForecast = $derived(page.framework === 'vue' ? VueForecast : ReactForecast);

	import * as Card from '@wxcn/svelte/components/ui/card/index.js';
	import FrameworkTabs from '$lib/components/site/framework-tabs.svelte';
	import {
		decodePreset,
		generateRandomConfig,
		DEFAULT_PRESET_CONFIG,
		PRESET_STYLES,
		PRESET_BASE_COLOR_KEYS,
		PRESET_THEME_KEYS,
		PRESET_CHART_COLORS,
		PRESET_FONTS,
		PRESET_RADII,
		type Preset
	} from '$lib/preset.js';
	import { fontLoaders } from '$lib/upstream/load-fonts.js';
	import { buildRegistryTheme } from '$lib/upstream/theme.js';
	import { FONT_DEFINITIONS } from '$lib/upstream/font-definitions.js';
	import { mode } from 'mode-watcher';
	import { Button } from '@wxcn/svelte/components/ui/button/index.js';
	import * as Dialog from '@wxcn/svelte/components/ui/dialog/index.js';
	import Picker from '$lib/components/site/picker.svelte';
	import PMBlock from '$lib/components/site/pm-block.svelte';
	import Logo from '$lib/components/site/logo.svelte';
	import WeatherForecast from '@wxcn/svelte/components/wxcn/WeatherForecast.svelte';
	import MoonForecast from '@wxcn/svelte/components/wxcn/MoonForecast.svelte';
	import TideForecast from '@wxcn/svelte/components/wxcn/TideForecast.svelte';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import LayoutGrid from '@lucide/svelte/icons/layout-grid';
	import CloudSun from '@lucide/svelte/icons/cloud-sun';
	import Moon from '@lucide/svelte/icons/moon';
	import Waves from '@lucide/svelte/icons/waves';
	import { getSkyPreviewTime, type SkyPeriod } from '@wxcn/core/sky.js';
	import { sampleWeather, sampleCurrentWeather } from '@wxcn/core/weather.js';
	import { sampleTides } from '@wxcn/core/tides.js';
	import { getMoonForecast, sampleMoon } from '@wxcn/core/moon.js';
	import type {
		IconSet,
		LocationInput,
		WeatherPeriod,
		TidePrediction,
		TidePoint,
		TideReading,
		WeatherUnit,
		WeatherBackground,
		TideUnit,
		CardDensity,
		ForecastType
	} from '@wxcn/core/types.js';
	const icons = getContext<{ value: IconSet }>('wxcn-icons');
	let theme = $state('neutral'),
		radius = $state('default'),
		density = $state<CardDensity>('comfortable'),
		unit = $state<WeatherUnit>('fahrenheit'),
		background = $state('realistic');
	let scene = $state('live');
	let skyTime = $state('live');
	let tideUnit = $state<TideUnit>('ft'),
		windUnit = $state<'mph' | 'km/h' | 'm/s' | 'knots'>('mph');
	let base = $state('neutral'),
		chartColor = $state('neutral'),
		font = $state('inter'),
		heading = $state('inherit');
	let presetOpen = $state(false),
		presetInput = $state('');
	let style = $state('nova'),
		menuAccent = $state('subtle'),
		menuColor = $state('default');
	const config = $derived({
		style,
		baseColor: base,
		theme,
		chartColor,
		font,
		fontHeading: heading,
		iconLibrary:
			icons.value === 'phosphor-svelte'
				? 'phosphor'
				: icons.value === 'remix'
					? 'remixicon'
					: icons.value,
		radius,
		menuAccent,
		menuColor
	} as Preset);
	const nextPreset = $derived(
		decodeFrameworkPreset(presetInput.trim().replace(/^--preset\s+/, ''))
	);
	function decodeFrameworkPreset(value: string): Preset | null {
		if (!isReact) return decodePreset(value);
		const decoded = decodeReactPreset(value);
		if (
			!decoded ||
			!(PRESET_BASE_COLOR_KEYS as readonly string[]).includes(decoded.baseColor) ||
			!(PRESET_THEME_KEYS as readonly string[]).includes(decoded.theme) ||
			(decoded.chartColor !== undefined &&
				!(PRESET_CHART_COLORS as readonly string[]).includes(decoded.chartColor))
		)
			return null;
		return decoded as Preset;
	}
	function applyPreset(p: Preset) {
		style = p.style;
		base = p.baseColor;
		theme = p.theme;
		chartColor = p.chartColor ?? DEFAULT_PRESET_CONFIG.chartColor!;
		font = p.font;
		heading = p.fontHeading;
		radius = p.radius;
		menuAccent = p.menuAccent;
		menuColor = p.menuColor;
		icons.value =
			p.iconLibrary === 'phosphor'
				? 'phosphor-svelte'
				: p.iconLibrary === 'remixicon'
					? 'remix'
					: p.iconLibrary;
	}
	function shuffle() {
		applyPreset(generateRandomConfig());
	}
	const options = (values: readonly string[]) =>
		values.map((value) => ({
			value,
			label: value
				.split('-')
				.map((w) => w[0].toUpperCase() + w.slice(1))
				.join(' ')
		}));
	function openPreset() {
		if (nextPreset) {
			applyPreset(nextPreset);
			presetOpen = false;
			presetInput = '';
		}
	}
	let visitorTimeZone = $state('UTC');
	let codeOpen = $state(false),
		ready = $state(false);
	const item = $derived(
		['weather', 'moon', 'tides'].includes(page.url.searchParams.get('item') ?? '')
			? page.url.searchParams.get('item')!
			: 'all'
	);
	const sampleLocation: LocationInput = {
		label: 'Austin, TX',
		latitude: 30.2672,
		longitude: -97.7431,
		timeZone: 'America/Chicago'
	};
	let location = $state<LocationInput>(sampleLocation);
	let hourlyForecast = $state<WeatherPeriod[]>([]);
	let forecast = $state<WeatherPeriod[]>(sampleWeather),
		moon = $state(sampleMoon),
		tides = $state<TidePrediction[]>(sampleTides);
	let tideSeries = $state<TidePoint[] | undefined>(undefined);
	let tideReading = $state<TideReading | null>(null);
	let tideLocation = $state<LocationInput>({
		label: 'Galveston Pier 21, TX',
		latitude: 29.31,
		longitude: -94.7933,
		station: '8771450',
		timeZone: 'America/Chicago'
	});
	let currentWeather = $state<import('@wxcn/core/types.js').CurrentWeather | null>(
		sampleCurrentWeather
	);
	let showTemperatureTrend = $state(true);
	let showHighLow = $state(false);
	let interaction = $state('on');
	let status = $state<'sample' | 'locating' | 'loading' | 'live' | 'forecast-error' | 'error'>(
		'sample'
	);
	let message = $state('Use your location to see your forecast in every card.'),
		tideSource = $state('Coastal example · station time');
	let locationRequest = 0;
	let previewScroll: HTMLDivElement;

	let tideLoading = $state(false);
	let retryTides = $state<(() => void) | null>(null);
	let tideRequest = 0;
	$effect(() => {
		for (const name of [font, heading]) {
			const definition = FONT_DEFINITIONS.find((f) => f.name === name);
			if (definition) void fontLoaders[definition.dependency]();
		}
	});
	const registryTheme = $derived(buildRegistryTheme(config));
	const previewStyle = $derived.by(() => {
		const vars = {
			...registryTheme.cssVars.light,
			...(mode.current === 'dark' ? registryTheme.cssVars.dark : {})
		};
		const family = FONT_DEFINITIONS.find((f) => f.name === font)?.family;
		const headingFamily =
			heading === 'inherit' ? family : FONT_DEFINITIONS.find((f) => f.name === heading)?.family;
		return (
			Object.entries(vars)
				.map(([k, v]) => `--${k}:${v}`)
				.join(';') +
			`;font-family:${family};--font-sans:${family};--font-heading:${headingFamily};--preview-heading:${headingFamily}`
		);
	});
	const conditions: Record<string, string> = {
		rain: 'Rain',
		snow: 'Snow',
		clear: 'Sunny',
		night: 'Clear',
		clouds: 'Partly Cloudy'
	};
	const displayedForecast = $derived(
		scene === 'live'
			? forecast
			: forecast.map((p, i) =>
					i
						? p
						: {
								...p,
								shortForecast: conditions[scene] ?? 'Partly Cloudy',
								temperature:
									scene === 'snow' ? (p.temperatureUnit === 'C' ? -2 : 28) : p.temperature,
								isDaytime: scene !== 'night'
							}
				)
	);
	const skyPreview = $derived(
		skyTime !== 'live' || scene === 'night'
			? getSkyPreviewTime(
					location.latitude,
					location.longitude,
					status === 'live' ? Date.now() : Date.parse(sampleCurrentWeather.observedAt),
					(skyTime === 'live' ? 'night' : skyTime) as SkyPeriod
				)
			: null
	);
	const weatherSource = $derived(
		scene !== 'live'
			? 'Condition preview'
			: status === 'live'
				? 'NWS · live forecast'
				: 'Sample forecast'
	);
	function selectItem(value: string) {
		const url = new URL(page.url);
		if (value === 'all') url.searchParams.delete('item');
		else url.searchParams.set('item', value);
		page.replace(url);
		previewScroll.scrollTop = 0;
	}
	function reset() {
		applyPreset(DEFAULT_PRESET_CONFIG);
		density = 'comfortable';
		unit = 'fahrenheit';
		tideUnit = 'ft';
		windUnit = 'mph';
		background = 'realistic';
		interaction = 'on';
		scene = 'live';
		skyTime = 'live';
		showTemperatureTrend = true;
		showHighLow = false;
	}
	async function updateLocation(
		coords: { latitude: number; longitude: number; label?: string },
		request: number
	) {
		resetWeather();
		status = 'loading';
		message = coords.label
			? `Loading the forecast for ${coords.label}…`
			: 'Loading your local forecast…';
		void updateTides(coords);
		const query = new URLSearchParams({
			latitude: coords.latitude.toFixed(4),
			longitude: coords.longitude.toFixed(4)
		});
		try {
			const response = await fetch(`/api/forecast?${query}`, {
				signal: AbortSignal.timeout(26000)
			});
			const data = await response.json();
			if (!response.ok) throw new Error(data.message);
			if (request !== locationRequest) return;
			location = { ...data.location, label: coords.label ?? data.location.label };
			forecast = data.forecast;
			hourlyForecast = data.hourlyForecast ?? [];
			currentWeather = data.currentWeather ?? null;
			moon = getMoonForecast(new Date());
			status = 'live';
			message = `Forecast for ${location.label}.`;
		} catch {
			if (request !== locationRequest) return;
			status = 'forecast-error';
			message = `Could not load weather for ${coords.label ?? 'your location'}. Showing the Austin example.`;
			return;
		}
	}
	async function updateTides(coords: { latitude: number; longitude: number; label?: string }) {
		const request = ++tideRequest;
		const query = new URLSearchParams({
			latitude: String(coords.latitude),
			longitude: String(coords.longitude)
		});
		retryTides = null;
		tideLoading = true;
		tides = [];
		tideSeries = [];
		tideReading = null;
		tideLocation = { ...coords, label: 'Finding the nearest station with live tides' };
		tideSource = 'Checking station readings and predictions…';
		try {
			const response = await fetch(`/api/tides?${query}`, { signal: AbortSignal.timeout(14000) });
			if (request !== tideRequest) return;
			let data;
			if (response.status === 503) {
				// NOAA may be reachable from the visitor even when the worker cannot reach it.
				// Rank locally so only station IDs, never coordinates, go to NOAA.
				const { nearestTides, fallbackStations } = await import('$lib/tide-data.js');
				if (request !== tideRequest) return;
				data = await nearestTides(coords, fallbackStations, fetch, AbortSignal.timeout(6000));
			} else {
				if (!response.ok) throw new Error('Tide service unavailable');
				data = await response.json();
			}
			if (request !== tideRequest) return;
			tides = data.predictions;
			tideSeries = data.series ?? [];
			tideReading = data.reading ?? null;
			tideLocation = data.station
				? {
						...data.station,
						timeZone: data.station.timeZone
					}
				: { ...coords, label: 'No nearby coastal station' };
			tideSource = data.station
				? `Nearest available NOAA station · ${data.station.distanceKm} km from ${coords.label ?? 'selected coordinates'}`
				: 'No station with usable tide data returned';
		} catch {
			if (request !== tideRequest) return;
			tideLocation = { ...coords, label: 'Tide service unavailable' };
			tideSource = 'Unable to load local tides';
			retryTides = () => void updateTides(coords);
		} finally {
			if (request === tideRequest) tideLoading = false;
		}
	}
	function resetWeather() {
		location = sampleLocation;
		forecast = sampleWeather;
		hourlyForecast = [];
		currentWeather = sampleCurrentWeather;
	}
	function resetLocationData() {
		resetWeather();
		++tideRequest;
		retryTides = null;
		tideLoading = false;
		tides = sampleTides;
		tideSeries = undefined;
		tideReading = null;
		tideLocation = {
			label: 'Galveston Pier 21, TX',
			latitude: 29.31,
			longitude: -94.7933,
			station: '8771450',
			timeZone: 'America/Chicago'
		};
		tideSource = 'Coastal example · station time';
	}

	function useLocation() {
		const request = ++locationRequest;
		scene = 'live';
		resetLocationData();
		if (!navigator.geolocation) {
			message =
				'Location is unavailable in this browser. Showing Austin and its nearest coastal station.';
			void updateTides(location);
			status = 'error';
			return;
		}
		status = 'locating';
		message = 'Waiting for location permission…';
		navigator.geolocation.getCurrentPosition(
			(position) => {
				if (request === locationRequest) void updateLocation(position.coords, request);
			},
			(error) => {
				if (request !== locationRequest) return;
				status = 'error';
				message =
					error.code === 1
						? 'Location permission was declined. Showing Austin weather and its nearest coastal station.'
						: 'Could not determine your location. Showing the Austin example.';
				void updateTides(location);
			},
			{ enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
		);
	}
	onMount(() => {
		const saved = decodeFrameworkPreset(page.url.searchParams.get('preset') ?? '');
		if (saved) applyPreset(saved);
		visitorTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
		ready = true;
		moon = getMoonForecast(new Date());
		useLocation();
		return () => {
			locationRequest++;
			tideRequest++;
		};
	});
	const registryName = $derived(
		item === 'all' ? 'forecast-dashboard' : item === 'tides' ? 'tide-forecast' : `${item}-forecast`
	);
</script>

<svelte:head>
	<title>wxcn — Make the forecast your own</title><meta
		name="description"
		content={`Customize weather, moon, and tide cards for your ${isReact ? 'shadcn/ui React' : page.framework === 'vue' ? 'shadcn-vue' : 'shadcn-svelte'} project. Explore sizes, data density, themes, and icons.`}
	/>
</svelte:head>

{#snippet card(
	collection: string,
	variant: 'simple' | 'summary' | 'detailed' = 'summary',
	size: 'sm' | 'default' | 'lg' = 'default',
	cardDensity: CardDensity = density
)}
	{@const tidePending = collection === 'tides' && (tideLoading || retryTides !== null)}
	{#if tidePending}
		<Card.Root size={size === 'sm' ? 'sm' : 'default'}>
			<Card.Header><Card.Title>Tides</Card.Title></Card.Header>
			<Card.Content class="grid min-h-28 place-items-center gap-3 text-center">
				<p class="text-sm text-muted-foreground" role="status">
					{tideLoading
						? 'Loading NOAA tide predictions…'
						: 'Could not reach a station with current predictions.'}
				</p>
				{#if retryTides}<Button size="sm" variant="outline" onclick={retryTides}>
						Retry tides
					</Button>{/if}
			</Card.Content>
		</Card.Root>
	{/if}
	{#if page.framework !== 'svelte'}
		<!-- Keep the native root mounted while its server markup hydrates. -->
		<div class={tidePending ? 'hidden' : 'contents'}>
			<NativeForecast
				kind={collection as 'weather' | 'moon' | 'tides'}
				props={{
					interactive: interaction === 'on',
					size,
					type: variant,
					density: cardDensity,
					iconType: icons.value,
					...(collection === 'weather'
						? {
								unit,
								windUnit,
								forecast: displayedForecast,
								hourlyForecast,
								currentWeather:
									scene === 'live'
										? currentWeather
										: {
												...sampleCurrentWeather,
												...displayedForecast[0],
												name: 'Now',
												observedAt: sampleCurrentWeather.observedAt
											},
								showTemperatureTrend,
								showHighLow,
								at:
									skyPreview ??
									(status === 'live' && scene === 'live'
										? undefined
										: Date.parse(sampleCurrentWeather.observedAt)),
								location,
								sourceLabel: weatherSource,
								background
							}
						: collection === 'moon'
							? { forecast: moon, location }
							: {
									unit: tideUnit,
									predictions: tides,
									example: tideSeries === undefined,
									series: tideSeries,
									reading: tideReading,
									location: tideLocation,
									sourceLabel: `${tideSource.replace(' · station time', '')} · ${visitorTimeZone}`
								})
				}}
			/>
		</div>
	{:else if collection === 'weather'}<WeatherForecast
			{size}
			interactive={interaction === 'on'}
			type={variant}
			density={cardDensity}
			{unit}
			{windUnit}
			iconType={icons.value}
			forecast={displayedForecast}
			{hourlyForecast}
			currentWeather={scene === 'live'
				? currentWeather
				: {
						...sampleCurrentWeather,
						...displayedForecast[0],
						name: 'Now',
						observedAt: sampleCurrentWeather.observedAt
					}}
			{showTemperatureTrend}
			{showHighLow}
			at={skyPreview ??
				(status === 'live' && scene === 'live'
					? undefined
					: Date.parse(sampleCurrentWeather.observedAt))}
			{location}
			sourceLabel={weatherSource}
			background={background as WeatherBackground}
		/>
	{:else if collection === 'moon'}<MoonForecast
			{size}
			interactive={interaction === 'on'}
			type={variant}
			density={cardDensity}
			iconType={icons.value}
			forecast={moon}
			{location}
		/>
	{:else if !tidePending}<TideForecast
			{size}
			interactive={interaction === 'on'}
			type={variant}
			density={cardDensity}
			unit={tideUnit}
			iconType={icons.value}
			predictions={tides}
			example={tideSeries === undefined}
			series={tideSeries}
			reading={tideReading}
			location={tideLocation}
			sourceLabel={`${tideSource.replace(' · station time', '')} · ${visitorTimeZone}`}
		/>{/if}
{/snippet}
<main
	class="flex h-[calc(100dvh-4rem)] min-h-0 flex-col gap-3 overflow-hidden bg-background p-3 pt-0 pb-[max(.75rem,env(safe-area-inset-bottom))] md:flex-row-reverse md:gap-6 md:p-6 md:pt-1"
	data-slot="designer"
>
	<h1 class="sr-only">wxcn — weather, moon, and tide components</h1>
	<section class="flex min-h-0 min-w-0 flex-1 flex-col gap-3" aria-label="Forecast previews">
		<div
			data-slot="preview-frame"
			class={`preview-surface style-${style} relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl ring ring-foreground/10`}
			style={previewStyle}
		>
			<div
				class="flex shrink-0 flex-nowrap items-center gap-1 border-b bg-background px-1.5 py-1.5 sm:gap-2 sm:px-3"
			>
				<nav
					class="flex min-w-0 flex-1 gap-0.5 overflow-x-auto sm:gap-1"
					aria-label="Card collection"
				>
					{#each [{ value: 'all', label: 'All cards', icon: LayoutGrid }, { value: 'weather', label: 'Weather', icon: CloudSun }, { value: 'moon', label: 'Moon', icon: Moon }, { value: 'tides', label: 'Tides', icon: Waves }] as entry (entry.value)}<Button
							size="sm"
							variant={item === entry.value ? 'secondary' : 'ghost'}
							aria-pressed={item === entry.value}
							class="h-9 w-8 shrink-0 px-0 min-[360px]:w-9 sm:h-8 sm:w-auto sm:px-1.5 lg:px-3"
							title={entry.label}
							onclick={() => selectItem(entry.value)}
						>
							<entry.icon class="size-4 sm:hidden" aria-hidden="true" /><span
								class="sr-only sm:not-sr-only"
							>
								{entry.label}
							</span>
						</Button>{/each}
				</nav>
				<LocationSearch
					label={location.label ?? ''}
					onselect={(place) => {
						scene = 'live';
						void updateLocation(place, ++locationRequest);
					}}
					onlocate={useLocation}
				/>
				<FrameworkTabs />
			</div>
			<p
				class={status === 'loading' || status === 'forecast-error'
					? 'border-b bg-background px-3 py-2 text-xs text-muted-foreground'
					: 'sr-only'}
				role="status"
			>
				{message}
			</p>
			<div
				class="@container min-h-0 flex-1 overflow-auto overscroll-contain bg-muted/60 dark:bg-background"
				bind:this={previewScroll}
				data-slot="preview-scroll"
				role="region"
				aria-label={item === 'all' ? 'Component canvas, scroll to explore' : 'Component examples'}
			>
				{#if item === 'all'}
					<div class="mx-auto w-full max-w-[100rem]">
						<div
							class="mx-auto grid max-w-md grid-cols-1 items-start gap-4 p-3 @sm:p-5 @min-[37rem]:max-w-5xl @min-[37rem]:grid-cols-2 @min-[37rem]:gap-6 @min-[72rem]:max-w-none @min-[72rem]:grid-cols-[1fr_1.2fr_1fr_1.2fr] @min-[72rem]:p-8"
							data-slot="capture-target"
						>
							<div class="flex min-w-0 flex-col gap-[inherit]">
								{@render card('weather', 'simple', 'sm')}{@render card(
									'moon',
									'summary'
								)}{@render card('tides', 'simple', 'sm')}
							</div>
							<div class="flex min-w-0 flex-col gap-[inherit]">
								{@render card('tides', 'summary')}{@render card('weather', 'summary')}{@render card(
									'moon',
									'simple',
									'sm'
								)}
							</div>
							<div class="flex min-w-0 flex-col gap-[inherit]">
								{@render card('moon', 'detailed', 'lg')}{@render card(
									'weather',
									'simple'
								)}{@render card('tides', 'simple')}
							</div>
							<div class="flex min-w-0 flex-col gap-[inherit]">
								{@render card('weather', 'detailed', 'lg')}{@render card('tides', 'detailed', 'lg')}
							</div>
						</div>
					</div>
				{:else}
					<div
						data-slot="example-wrapper"
						class="mx-auto grid min-h-full w-full max-w-md min-w-0 grid-cols-1 content-center items-start gap-6 p-3 @sm:p-5 @min-[37rem]:max-w-5xl @min-[37rem]:grid-cols-2 @min-[37rem]:gap-8 @min-[55rem]:p-10"
					>
						{#each [{ label: 'Default', type: 'summary', size: 'default' }, { label: 'Small', type: 'simple', size: 'sm' }, { label: 'Detailed', type: 'detailed', size: 'lg' }, { label: 'Compact', type: 'summary', size: 'sm' }] as example (example.label)}
							<section class="grid min-w-0 grid-cols-1 gap-2.5">
								<h2 class="text-sm font-medium">{example.label}</h2>
								<div
									class="max-w-full min-w-[min(220px,100%)] md:[resize:horizontal] md:overflow-auto"
									aria-label="Card preview"
								>
									{@render card(
										item,
										example.type as ForecastType,
										example.size as 'sm' | 'default' | 'lg',
										example.label === 'Compact' ? 'compact' : density
									)}
								</div>
							</section>
						{/each}
					</div>
				{/if}
			</div>
		</div>
	</section>
	<div class="isolate z-10 flex min-h-0 w-full flex-col gap-2 md:w-48 2xl:w-56">
		<Card.Root
			data-customizer
			class="dark isolate z-10 max-h-full min-h-0 w-full self-start rounded-2xl bg-card/90 shadow-md backdrop-blur-xl md:w-48 2xl:w-56"
			size="sm"
		>
			<Card.Header class="hidden items-center justify-between gap-2 border-b md:flex">
				<span class="text-sm font-medium">Customize</span><Button
					size="icon-xs"
					variant="ghost"
					aria-label="Reset appearance"
					onclick={reset}
				>
					<RotateCcw class="size-3.5" />
				</Button>
			</Card.Header>
			<Card.Content
				data-slot="picker-scroll"
				class="no-scrollbar min-h-0 flex-1 touch-pan-x overflow-x-auto overflow-y-hidden overscroll-x-contain md:touch-pan-y md:overflow-x-hidden md:overflow-y-auto"
			>
				<div class="flex flex-row gap-2.5 py-px md:flex-col md:gap-3.25">
					<Picker label="Style" bind:value={style} options={options(PRESET_STYLES)} />
					<div class="-mx-4 hidden w-auto border-t md:block"></div>
					<Picker label="Base color" bind:value={base} options={options(PRESET_BASE_COLOR_KEYS)} />

					<Picker label="Theme" bind:value={theme} options={options(PRESET_THEME_KEYS)} />
					<Picker
						label="Chart color"
						bind:value={chartColor}
						options={options(PRESET_CHART_COLORS)}
					/>
					<div class="-mx-4 hidden w-auto border-t md:block"></div>
					<Picker
						label="Heading"
						bind:value={heading}
						options={options(['inherit', ...PRESET_FONTS])}
					/>
					<Picker label="Font" bind:value={font} options={options(PRESET_FONTS)} />
					<div class="-mx-4 hidden w-auto border-t md:block"></div>
					<Picker
						label="Icon library"
						bind:value={icons.value}
						options={[
							{ value: 'lucide', label: 'Lucide' },
							{ value: 'hugeicons', label: 'Hugeicons' },
							{ value: 'phosphor-svelte', label: 'Phosphor' },
							{ value: 'tabler', label: 'Tabler' },
							{ value: 'remix', label: 'Remix Icon' }
						]}
					/>
					<Picker
						label="Radius"
						bind:value={radius}
						options={Object.values(PRESET_RADII).map((r) => ({ value: r.name, label: r.label }))}
					/>
					<div class="-mx-4 hidden w-auto border-t md:block"></div>
					<Picker
						label="Data density"
						bind:value={density}
						options={[
							{ value: 'comfortable', label: 'Comfortable' },
							{ value: 'compact', label: 'Compact' }
						]}
					/>
					<Picker
						label="Temperature"
						bind:value={unit}
						options={[
							{ value: 'fahrenheit', label: 'Fahrenheit' },
							{ value: 'celsius', label: 'Celsius' }
						]}
					/>
					<Picker
						label="Interaction"
						bind:value={interaction}
						options={[
							{ value: 'on', label: 'Interactive' },
							{ value: 'off', label: 'Static' }
						]}
					/>
					<Picker
						label="Background"
						bind:value={background}
						options={[
							{ value: 'realistic', label: 'Realistic' },
							{ value: 'none', label: 'None' }
						]}
					/>
					<Picker
						label="Sky time"
						bind:value={skyTime}
						options={[
							{ value: 'live', label: 'Forecast time' },
							{ value: 'sunrise', label: 'Sunrise' },
							{ value: 'midday', label: 'Solar noon' },
							{ value: 'sunset', label: 'Sunset' },
							{ value: 'night', label: 'Solar midnight' }
						]}
					/>
					{#if skyTime !== 'live'}
						<p class="px-2 text-xs text-muted-foreground" role="status">
							{skyPreview === null
								? 'No sunrise or sunset at this location on the preview date.'
								: new Intl.DateTimeFormat('en-US', {
										timeZone: location.timeZone,
										month: 'short',
										day: 'numeric',
										hour: 'numeric',
										minute: '2-digit'
									}).format(skyPreview)}
						</p>
					{/if}
					<Picker
						label="Weather preview"
						bind:value={scene}
						options={[
							{ value: 'live', label: 'Local forecast' },
							{ value: 'clear', label: 'Clear sky' },
							{ value: 'clouds', label: 'Clouds' },
							{ value: 'rain', label: 'Rain' },
							{ value: 'snow', label: 'Snow' },
							{ value: 'night', label: 'Night' }
						]}
					/><Picker
						label="Tide height"
						bind:value={tideUnit}
						options={[
							{ value: 'ft', label: 'Feet' },
							{ value: 'meter', label: 'Meters' }
						]}
					/>
					<Picker
						label="Wind speed"
						bind:value={windUnit}
						options={['mph', 'km/h', 'm/s', 'knots'].map((value) => ({ value, label: value }))}
					/>
				</div>
			</Card.Content>
			<Card.Footer
				class="grid min-w-0 grid-cols-[1.25fr_0.9fr_1fr_auto] gap-1.5 md:flex md:flex-col md:**:[button,a]:w-full"
			>
				<Button
					variant="default"
					onclick={() => (codeOpen = true)}
					class="min-w-0 touch-manipulation px-1! py-0! text-sm! transition-none select-none md:flex-none pointer-coarse:h-10!"
				>
					Get Code
				</Button>
				<Button
					variant="outline"
					onclick={() => (presetOpen = true)}
					class="min-w-0 touch-manipulation bg-transparent! px-2! py-0! text-sm! transition-none select-none hover:bg-muted! md:flex-none pointer-coarse:h-10!"
				>
					Open
				</Button>
				<Button
					variant="outline"
					onclick={shuffle}
					class="min-w-0 touch-manipulation bg-transparent! px-2! py-0! text-sm! transition-none select-none hover:bg-muted! md:flex-none pointer-coarse:h-10!"
				>
					Shuffle
				</Button>
				<Button
					class="shrink-0 md:hidden pointer-coarse:size-10"
					variant="ghost"
					size="icon"
					aria-label="Reset appearance"
					onclick={reset}
				>
					<RotateCcw class="size-4" />
				</Button>
			</Card.Footer>
		</Card.Root>
	</div>
</main>
<Dialog.Root bind:open={presetOpen}>
	<Dialog.Content class="dark max-h-[90dvh] overflow-y-auto">
		<form
			onsubmit={(e) => {
				e.preventDefault();
				openPreset();
			}}
		>
			<Dialog.Header>
				<Dialog.Title>Open Preset</Dialog.Title><Dialog.Description>
					Paste a {isReact
						? 'shadcn/ui'
						: page.framework === 'vue'
							? 'wxcn designer'
							: 'shadcn-svelte'} preset code to load a saved configuration.
				</Dialog.Description>
			</Dialog.Header><label for="preset-code" class="sr-only">Preset code</label><input
				id="preset-code"
				bind:value={presetInput}
				placeholder="b0 or --preset b0"
				class="my-4 h-10 w-full rounded-md border bg-transparent px-3 text-base sm:text-sm"
				aria-invalid={presetInput.length > 0 && !nextPreset}
			/>{#if presetInput.length > 0 && !nextPreset}<p class="mb-3 text-xs text-destructive">
					Enter a valid {isReact
						? 'shadcn/ui'
						: page.framework === 'vue'
							? 'wxcn designer'
							: 'shadcn-svelte'} preset.
				</p>{/if}<Dialog.Footer>
				<Button type="button" variant="outline" onclick={() => (presetOpen = false)}>
					Cancel
				</Button><Button type="submit" disabled={!nextPreset}>Open</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
<Dialog.Root bind:open={codeOpen}>
	<Dialog.Content class="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
		<Dialog.Header>
			<Dialog.Title>Add to your project</Dialog.Title><Dialog.Description>
				Install the selected collection. Your base components, theme, and icon library stay yours.
			</Dialog.Description>
		</Dialog.Header><PMBlock
			type="execute"
			command={[
				isReact
					? 'shadcn@latest'
					: page.framework === 'vue'
						? 'shadcn-vue@latest'
						: 'shadcn-svelte@latest',
				'add',
				`${ready ? page.url.origin : ''}/r/${page.framework}/${registryName}.json`
			]}
		/>
		<p class="text-xs leading-5 text-muted-foreground">
			Use <code>size="sm" | "default" | "lg"</code> and
			<code>density="compact" | "comfortable"</code> to adapt each card. Set
			<code>interactive={interaction === 'on' ? '{true}' : '{false}'}</code> for the selected interaction.
		</p>
	</Dialog.Content>
</Dialog.Root>

<style>
	.preview-surface :global([data-slot='card-title']) {
		font-family: var(--preview-heading);
	}

	@media (32rem <= width < 48rem) and (height < 31rem) {
		:global([data-customizer]) {
			flex-direction: row;
			align-items: center;
			padding-block: 0.5rem;
			gap: 0;
		}
		:global([data-customizer] [data-slot='card-footer']) {
			width: 19rem;
			background: transparent;
			padding-block: 0;
			border-top: 0;
			border-inline-start: 1px solid var(--border);
		}
	}
</style>
