<script lang="ts">
	import type { Snippet } from 'svelte'

	// A short note at the foot of the screen that goes away on its own, or on a
	// tap. `ondone` runs when it has gone. `icon` replaces the tick, and
	// `action` adds a link, such as one that opens what the note is about.
	// The clock waits while `hold` is true, and while a pointer or the focus
	// is on the note, so it never goes while being read or used.
	let {
		message,
		ondone,
		duration = 4000,
		hold = false,
		icon,
		action
	}: {
		message: string
		ondone?: () => void
		duration?: number
		hold?: boolean
		icon?: Snippet
		action?: { label: string; href: string }
	} = $props()

	let shown = $state(true)
	let paused = $state(false)

	$effect(() => {
		if (hold || paused) return
		const timer = setTimeout(hide, duration)
		return () => clearTimeout(timer)
	})

	function hide() {
		if (!shown) return
		shown = false
		ondone?.()
	}
</script>

{#if shown}
	<div
		class="toast"
		role="status"
		onpointerenter={() => (paused = true)}
		onpointerleave={() => (paused = false)}
		onfocusin={() => (paused = true)}
		onfocusout={() => (paused = false)}
	>
		{#if icon}
			{@render icon()}
		{:else}
			<svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
				<circle cx="9" cy="9" r="8" fill="var(--green)" />
				<path d="M5.5 9.2l2.3 2.3 4.7-4.9" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
			</svg>
		{/if}
		<span class="toast-text">{message}</span>
		{#if action}
			<a class="toast-action" href={action.href}>{action.label}</a>
		{/if}
		<button type="button" class="toast-close" aria-label="Dismiss" onclick={hide}>
			<svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
				<path d="M3.5 3.5l7 7M10.5 3.5l-7 7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
			</svg>
		</button>
	</div>
{/if}

<style>
	.toast {
		position: fixed;
		left: 50%;
		bottom: calc(var(--above-tabbar, 0px) + max(20px, env(safe-area-inset-bottom)));
		transform: translateX(-50%);
		z-index: 200;
		display: flex;
		align-items: center;
		gap: 10px;
		max-width: calc(100vw - 32px);
		padding: 10px 10px 10px 14px;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--r);
		box-shadow: var(--shadow-lg);
		color: var(--text);
		font-size: 0.9rem;
		font-weight: 500;
		animation: rise 0.25s ease-out;
	}

	.toast-text {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.toast-action {
		flex-shrink: 0;
		padding: 6px 10px;
		border-radius: var(--r-sm);
		background: var(--accent-dim);
		color: var(--accent);
		font-weight: 700;
		white-space: nowrap;
	}

	.toast-action:hover {
		background: var(--accent-border);
	}

	.toast-close {
		display: inline-flex;
		flex-shrink: 0;
		padding: 6px;
		border: none;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--text-2);
		cursor: pointer;
	}

	@keyframes rise {
		from {
			opacity: 0;
			transform: translate(-50%, 12px);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.toast {
			animation: none;
		}
	}
</style>
