<script lang="ts">
	interface Props {
		title: string
		color: { bg: string; accent: string; text: string }
		small?: boolean
		coverUrl?: string
		bookId?: string
	}

	let { title, color, small = false, coverUrl, bookId }: Props = $props()

	// No cover known: the initials, without asking anyone. Otherwise the copy
	// kept on the device first, then the original address.
	let apiMissed = $state(false)
	let failed = $state(false)
	const none = $derived(!coverUrl || failed)

	function initials(t: string) {
		return t
			.split(' ')
			.filter((w) => w.length > 2)
			.slice(0, 2)
			.map((w) => w[0].toUpperCase())
			.join('')
	}

	const src = $derived(bookId && !apiMissed ? `/api/books/${bookId}/cover` : coverUrl)

	function handleError() {
		if (bookId && !apiMissed) apiMissed = true
		else failed = true
	}
</script>

{#if !none}
	<img
		{src}
		alt="{title} cover"
		class="cover-photo"
		onerror={handleError}
	/>
{/if}
{#if none}
	<div class="cover-pattern" style="border-color: {color.accent}"></div>
	<span class="cover-initials" aria-hidden="true" class:small>{initials(title)}</span>
{/if}

<style>
	.cover-photo {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: center top;
		border-radius: inherit;
	}

	.cover-pattern {
		position: absolute;
		inset: 6px;
		border: 1px solid;
		border-radius: 2px;
		opacity: 0.4;
		pointer-events: none;
	}

	.cover-initials {
		font-size: 2rem;
		font-weight: 700;
		letter-spacing: -0.02em;
		z-index: 1;
		/* Near-white reads on every spine colour, at 3:1 or more. */
		color: #f5f5f0;
		user-select: none;
	}

	.cover-initials.small {
		font-size: 1.4rem;
	}
</style>
