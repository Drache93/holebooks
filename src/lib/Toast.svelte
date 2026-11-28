<script lang="ts">
	// A short note at the foot of the screen that goes away on its own, or on a
	// tap. `ondone` runs when it has gone.
	let { message, ondone, duration = 4000 }: { message: string; ondone?: () => void; duration?: number } =
		$props()

	let shown = $state(true)

	$effect(() => {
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
	<div class="toast" role="status">
		<svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
			<circle cx="9" cy="9" r="8" fill="var(--green)" />
			<path d="M5.5 9.2l2.3 2.3 4.7-4.9" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
		</svg>
		<span class="toast-text">{message}</span>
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
		bottom: max(20px, env(safe-area-inset-bottom));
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

	.toast-close {
		display: inline-flex;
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
