<script lang="ts">
	import { page } from '$app/state'

	const missing = $derived(page.status === 404)
</script>

<main class="error">
	<p class="code">{page.status}</p>
	<h1>{missing ? 'This book isn’t on your shelf' : 'Something went wrong'}</h1>
	<p class="why">
		{missing
			? 'It may have been removed, or the link is out of date.'
			: (page.error?.message ?? 'Try again in a moment.')}
	</p>
	<a href="/shelf" class="home">Back to your shelf</a>
</main>

<style>
	.error {
		max-width: 420px;
		margin: 0 auto;
		padding: 96px var(--page-pad) 48px;
		text-align: center;
	}

	.code {
		margin: 0 0 8px;
		font-size: 0.8rem;
		font-weight: 700;
		letter-spacing: 0.08em;
		color: var(--text-3);
	}

	h1 {
		margin: 0 0 12px;
		font-family: var(--font-serif);
		font-size: 2rem;
		font-weight: 500;
		line-height: 1.2;
		color: var(--text);
	}

	.why {
		margin: 0 0 28px;
		color: var(--text-2);
	}

	.home {
		display: inline-block;
		padding: 11px 22px;
		border-radius: 4px;
		background: var(--accent);
		color: var(--on-accent);
		font-family: var(--font-serif);
		font-weight: 500;
		text-decoration: none;
	}
</style>
