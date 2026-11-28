<script lang="ts">
	import { bookColor, initials } from '$lib/cover'

	// A small cover for the note that says a book was added. A spinner while
	// its cover is fetched, then the cover, or the book's initials if it has
	// none. The cover's address answers once the fetch is done, so one request
	// is enough. `onsettle` runs when the spinner has gone.
	let { id, title, onsettle }: { id: string; title: string; onsettle?: () => void } = $props()

	let phase = $state<'loading' | 'shown' | 'none'>('loading')
	const color = $derived(bookColor(id))

	function settle(next: 'shown' | 'none') {
		phase = next
		onsettle?.()
	}
</script>

<span class="thumb" style="background:{color.bg}" data-state={phase}>
	{#if phase !== 'none'}
		<img
			src="/api/books/{id}/cover"
			alt=""
			class:hidden={phase === 'loading'}
			onload={() => settle('shown')}
			onerror={() => settle('none')}
		/>
	{/if}
	{#if phase === 'loading'}
		<span class="spinner" role="img" aria-label="Fetching the cover"></span>
	{:else if phase === 'none'}
		<span class="initials" aria-hidden="true">{initials(title)}</span>
	{/if}
</span>

<style>
	.thumb {
		position: relative;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		width: 30px;
		height: 45px;
		border-radius: 3px;
		overflow: hidden;
	}

	img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.hidden {
		opacity: 0;
	}

	.spinner {
		width: 16px;
		height: 16px;
		border: 2px solid rgba(245, 245, 240, 0.35);
		border-top-color: #f5f5f0;
		border-radius: 50%;
		animation: spin 0.8s linear infinite;
	}

	.initials {
		font-size: 0.72rem;
		font-weight: 700;
		/* Near-white reads on every spine colour, at 3:1 or more. */
		color: #f5f5f0;
		user-select: none;
	}

	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.spinner {
			animation-duration: 2.4s;
		}
	}
</style>
