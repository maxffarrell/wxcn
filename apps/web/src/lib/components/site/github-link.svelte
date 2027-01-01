<script lang="ts">
	import { onMount } from 'svelte';
	import Button from '@wxcn/svelte/components/ui/button/button.svelte';

	import GithubIcon from './github.svelte';

	async function getGithubStarCount() {
		try {
			const res = await fetch('https://ungh.cc/repos/maxffarrell/wxcn', {
				signal: AbortSignal.timeout(5000)
			});
			if (!res.ok) return null;
			const data = await res.json();
			return data.repo?.stars ?? null;
		} catch {
			return null;
		}
	}

	let stars = $state<number | null>(null);

	onMount(async () => {
		stars = await getGithubStarCount();
	});
</script>

<Button
	aria-label={stars === null ? 'View wxcn on GitHub' : `View wxcn on GitHub (${stars} stars)`}
	href="https://github.com/maxffarrell/wxcn"
	target="_blank"
	rel="noreferrer"
	size="sm"
	variant="ghost"
	class="size-9 shadow-none sm:h-8 sm:w-auto"
>
	<GithubIcon />
	{#if stars !== null}<span class="hidden text-xs text-muted-foreground tabular-nums sm:inline">
			{stars >= 1000 ? `${(stars / 1000).toFixed(1)}k` : stars.toLocaleString()}
		</span>{/if}
</Button>
