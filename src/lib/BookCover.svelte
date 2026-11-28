<script lang="ts">
	interface Props {
		title: string
		color: { bg: string; accent: string; text: string }
		small?: boolean
		coverUrl?: string
		coverVersion?: number
		bookId?: string
	}

	let { title, color, small = false, coverUrl, coverVersion, bookId }: Props = $props()

	// No cover known: the initials, without asking anyone. Otherwise the copy
	// kept on the device first, then the original address. A chosen photo has
	// only the kept copy, and its version in the address, so a new photo isn't
	// hidden behind the old one the web view cached.
	const tries = $derived(
		[
			bookId && (coverUrl || coverVersion)
				? `/api/books/${bookId}/cover${coverVersion ? `?v=${coverVersion}` : ''}`
				: undefined,
			coverUrl
		].filter((t): t is string => !!t)
	)
	// Addresses that failed to load. A new version is a new address, so it
	// gets its own try.
	let missed = $state<string[]>([])
	const src = $derived(tries.find((t) => !missed.includes(t)))
	const none = $derived(!src)

	function initials(t: string) {
		return t
			.split(' ')
			.filter((w) => w.length > 2)
			.slice(0, 2)
			.map((w) => w[0].toUpperCase())
			.join('')
	}

	function handleError() {
		if (src) missed = [...missed, src]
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
