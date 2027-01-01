<script lang="ts">
	import { tick } from 'svelte';
	import MapPin from '@lucide/svelte/icons/map-pin';
	import * as Popover from '@wxcn/svelte/components/ui/popover/index.js';
	type Place = { label: string; latitude: number; longitude: number };
	let {
		label,
		onselect,
		onlocate
	}: { label: string; onselect: (place: Place) => void; onlocate: () => void } = $props();
	const id = $props.id();
	let query = $state('');
	const canSearch = $derived(query.trim().length >= 2);
	let open = $state(false);
	let results = $state<Place[]>([]);
	let active = $state(-1);
	let loading = $state(false);
	let error = $state('');
	$effect(() => {
		const term = open ? query.trim() : '';
		results = [];
		active = -1;
		error = '';
		if (term.length < 2) {
			loading = false;
			return;
		}
		const controller = new AbortController();
		loading = true;
		const timer = setTimeout(async () => {
			try {
				const response = await fetch(`/api/locations?q=${encodeURIComponent(term)}`, {
					signal: controller.signal
				});
				if (!response.ok) throw new Error('Search unavailable');
				const data = await response.json();
				if (!controller.signal.aborted) results = data.results;
			} catch {
				if (!controller.signal.aborted) error = 'Search unavailable. Try again.';
			} finally {
				if (!controller.signal.aborted) loading = false;
			}
		}, 200);
		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	});
	function choose(place: Place) {
		open = false;
		query = '';
		onselect(place);
	}
	async function keydown(event: KeyboardEvent) {
		if (event.isComposing) return;
		if (event.key === 'Escape') {
			open = false;
			return;
		}
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault();
			open = true;
			if (!results.length) return;
			const down = event.key === 'ArrowDown';
			active = down ? (active + 1) % results.length : active <= 0 ? results.length - 1 : active - 1;
			await tick();
			document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: 'nearest' });
		}
		if (event.key === 'Enter' && open && results[active]) {
			event.preventDefault();
			choose(results[active]);
		}
	}
</script>

<Popover.Root bind:open>
	<Popover.Trigger
		class="flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
		aria-label={`Change location, current location: ${label}`}
		title={label || 'Change location'}
	>
		<MapPin class="size-4" />
	</Popover.Trigger>
	<Popover.Content
		align="end"
		class="max-h-[var(--bits-popover-content-available-height)] w-72 max-w-[calc(100vw-1rem)] overflow-y-auto"
	>
		<p class="px-1 text-xs text-muted-foreground">{label}</p>
		<input
			class="h-8 w-full rounded-md border border-input bg-background px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
			role="combobox"
			aria-label="Search US cities"
			aria-autocomplete="list"
			aria-expanded={open && canSearch}
			aria-controls={`${id}-results`}
			aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
			placeholder="Search US cities…"
			bind:value={query}
			onkeydown={keydown}
			autocomplete="off"
		/>
		<button
			type="button"
			class="w-full rounded-sm px-2 py-2 text-left text-sm hover:bg-accent"
			onclick={() => {
				open = false;
				query = '';
				onlocate();
			}}
		>
			Use my location
		</button>
		<div
			id={`${id}-results`}
			role="listbox"
			aria-label="Locations"
			class="max-h-64 overflow-y-auto"
		>
			{#each results as place, index (place)}
				<button
					type="button"
					role="option"
					tabindex="-1"
					id={`${id}-${index}`}
					aria-selected={active === index}
					class="w-full rounded-sm px-2 py-2 text-left text-sm hover:bg-accent aria-selected:bg-accent"
					onpointermove={() => (active = index)}
					onclick={() => choose(place)}
				>
					{place.label}
				</button>
			{/each}
		</div>
		{#if canSearch}<p role="status" class="px-2 py-1 text-xs text-muted-foreground">
				{loading
					? 'Searching…'
					: error ||
						(!results.length
							? 'No matching US places.'
							: `${results.length} ${results.length === 1 ? 'match' : 'matches'}`)}
			</p>{:else}<p class="px-2 py-1 text-xs text-muted-foreground">
				Enter at least 2 characters. Add a state code to narrow results.
			</p>{/if}
	</Popover.Content>
</Popover.Root>
