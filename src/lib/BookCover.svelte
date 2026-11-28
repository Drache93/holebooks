<script lang="ts">
	import { initials } from '$lib/cover'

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
	<div class="cover-spine"></div>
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

	/* A cloth binding: the spine's fold down the left, light on the cloth. */
	.cover-spine {
		position: absolute;
		inset: 0;
		background:
			linear-gradient(90deg, rgba(0, 0, 0, 0.28) 0, rgba(255, 255, 255, 0.1) 5%, rgba(0, 0, 0, 0.08) 7%, transparent 12%),
			linear-gradient(160deg, rgba(255, 255, 255, 0.08), transparent 45%, rgba(0, 0, 0, 0.12));
		pointer-events: none;
	}

	.cover-initials {
		font-family: var(--font-serif);
		font-size: 2rem;
		font-weight: 500;
		letter-spacing: 0.02em;
		z-index: 1;
		/* Near-white reads on every spine colour, at 3:1 or more. */
		color: #f5f5f0;
		user-select: none;
	}

	.cover-initials.small {
		font-size: 1.4rem;
	}
</style>
