<script lang="ts">
	import { onDestroy } from 'svelte';
	import TerminalIcon from '@lucide/svelte/icons/terminal';
	import CheckIcon from '@tabler/icons-svelte/icons/check';
	import CopyIcon from '@tabler/icons-svelte/icons/copy';
	import * as Tabs from '@wxcn/svelte/components/ui/tabs/index.js';
	import * as Tooltip from '@wxcn/svelte/components/ui/tooltip/index.js';
	import { UseClipboard } from '$lib/hooks/use-clipboard.svelte.js';
	import { getCommand, PACKAGE_MANAGERS, type PackageManager } from '$lib/package-manager.js';
	import { Button } from '@wxcn/svelte/components/ui/button/index.js';
	import { UserConfigContext } from '$lib/user-config.svelte.js';
	import { cn } from '@wxcn/svelte/utils';
	import type { Command } from 'package-manager-detector';

	const {
		type,
		command
	}: {
		type: Command | 'create';
		command: string | string[];
	} = $props();

	const userConfig = UserConfigContext.get();

	function getCommandText(agent: PackageManager) {
		const cmd = getCommand(agent, type, command);
		return `${cmd.command} ${cmd.args.join(' ')}`.trim();
	}

	const commandText = $derived(getCommandText(userConfig.current.packageManager));

	const clipboard = new UseClipboard();
	onDestroy(() => clearTimeout(clipboard.timeout));
</script>

<figure
	data-rehype-pretty-code-figure
	class="relative my-4 min-w-0 overflow-hidden rounded-xl border bg-muted/30"
>
	<div class="overflow-x-auto">
		<Tabs.Root
			bind:value={
				() => userConfig.current.packageManager,
				(v) => {
					userConfig.setConfig({ packageManager: v });
				}
			}
			class="gap-0"
		>
			<div class="flex items-center gap-2 border-b border-border/50 py-1 pr-10 pl-2 sm:pl-3">
				<div
					class="hidden size-4 items-center justify-center rounded-[1px] bg-foreground opacity-70 sm:flex"
				>
					<TerminalIcon class="size-3 text-background" />
				</div>
				<Tabs.List class="min-w-0 overflow-x-auto rounded-none bg-transparent p-0" data-llm-ignore>
					{#each PACKAGE_MANAGERS as pm (pm)}
						<Tabs.Trigger
							value={pm}
							class="[&amp;_svg]:pointer-events-none [&amp;_svg]:shrink-0 [&amp;_svg:not([class*='size-'])]:size-4 inline-flex h-7 flex-1 items-center justify-center gap-1.5 rounded-md border border-transparent px-1.5 py-1 pt-0.5 font-mono text-xs font-medium whitespace-nowrap text-foreground transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-1 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 data-[state=active]:border-input data-[state=active]:bg-accent data-[state=active]:shadow-none sm:px-2 sm:text-sm dark:text-muted-foreground dark:data-[state=active]:border-input dark:data-[state=active]:bg-input/30 dark:data-[state=active]:text-foreground"
						>
							{pm}
						</Tabs.Trigger>
					{/each}
				</Tabs.List>
			</div>
			<div class="no-scrollbar overflow-x-auto">
				{#each PACKAGE_MANAGERS as pm (pm)}
					<Tabs.Content
						value={pm}
						class="mt-0 px-4 py-3.5"
						data-llm-ignore={pm === 'yarn' || pm === 'yarn@berry' ? '' : undefined}
					>
						{#snippet child({ props })}
							{@const { hidden, class: className, ...rest } = props}
							<div {...rest} class={cn(className as string, (hidden as boolean) && 'hidden')}>
								<pre class="m-0! border-0! bg-transparent! p-0! text-xs sm:text-sm"><code
										class="font-mono leading-5 [overflow-wrap:anywhere] whitespace-pre-wrap sm:whitespace-pre"
										data-language="bash">{getCommandText(pm)}</code
									></pre>
							</div>
						{/snippet}
					</Tabs.Content>
				{/each}
			</div>
		</Tabs.Root>
		<Tooltip.Root disableCloseOnTriggerClick>
			<Tooltip.Trigger onclick={() => clipboard.copy(commandText)}>
				{#snippet child({ props })}
					<Button
						{...props}
						data-slot="copy-button"
						size="icon"
						variant="ghost"
						class="absolute end-2 top-1.5 z-10 size-7 opacity-70 hover:opacity-100 focus-visible:opacity-100"
					>
						<span class="sr-only" data-llm-ignore>Copy</span>
						{#if clipboard.copied}
							<CheckIcon />
						{:else}
							<CopyIcon />
						{/if}
					</Button>
				{/snippet}
			</Tooltip.Trigger>
			<Tooltip.Content>
				{clipboard.copied ? 'Copied' : 'Copy to Clipboard'}
			</Tooltip.Content>
		</Tooltip.Root>
	</div>
	<span class="sr-only" role="status">
		{clipboard.status === 'failure'
			? 'Unable to copy. Select and copy the command manually.'
			: clipboard.copied
				? 'Copied to clipboard'
				: ''}
	</span>
</figure>
