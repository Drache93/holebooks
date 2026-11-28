<script lang="ts">
	import { goBack } from '$lib/back'
	import { enhance } from '$app/forms'
	import type { SubmitFunction } from '@sveltejs/kit'
	import type { ActionData } from './$types'
	import Toast from '$lib/Toast.svelte'
	import AddedCover from '$lib/AddedCover.svelte'
	import { page } from '$app/state'
	import { onMount } from 'svelte'

	let { form }: { form: ActionData } = $props()

	interface Candidate {
		title: string
		author: string
		isbn?: string
		totalPages?: number
		genre?: string
		coverUrl?: string
	}

	let query        = $state('')
	let candidates   = $state<Candidate[]>([])
	let searching    = $state(false)
	let selected     = $state<Candidate | null>(null)
	let titleInput   = $state('')
	let authorInput  = $state('')
	let genreInput   = $state('')
	let pagesInput   = $state('')
	let isbnInput    = $state('')
	let coverUrl     = $state('')
	// The welcome screen sends its search here, for a book being read.
	let status       = $state(['planned', 'reading', 'read'].includes(page.url.searchParams.get('status') ?? '') ? page.url.searchParams.get('status')! : 'planned')
	const today      = new Date().toISOString().slice(0, 10)
	let finishedOn   = $state(today)
	// What the last search came back with: results, nothing, or an error.
	let searched     = $state<'idle' | 'done' | 'failed'>('idle')
	let latest       = 0

	let timer: ReturnType<typeof setTimeout>

	onMount(() => {
		const q = page.url.searchParams.get('q')?.trim()
		if (q) {
			query = q
			search()
		}
	})

	function onInput() {
		clearTimeout(timer)
		if (query.trim().length < 2) { candidates = []; searched = 'idle'; return }
		timer = setTimeout(search, 400)
	}

	async function search() {
		// Only the newest search may fill the list, however the replies arrive.
		const n = ++latest
		searching = true
		try {
			const r = await fetch(`/api/books/search?q=${encodeURIComponent(query.trim())}`)
			if (n !== latest) return
			if (!r.ok) throw new Error(String(r.status))
			candidates = await r.json()
			searched = 'done'
		} catch {
			if (n !== latest) return
			candidates = []
			searched = 'failed'
		} finally {
			if (n === latest) searching = false
		}
	}

	function pick(c: Candidate) {
		selected    = c
		titleInput  = c.title
		authorInput = c.author
		genreInput  = c.genre ?? ''
		pagesInput  = c.totalPages ? String(c.totalPages) : ''
		isbnInput   = c.isbn ?? ''
		coverUrl    = c.coverUrl ?? ''
		candidates  = []
		query       = ''
		searched    = 'idle'
	}

	function clear() {
		selected = null
		titleInput = authorInput = genreInput = pagesInput = isbnInput = coverUrl = ''
	}

	// Adding stays on this page, ready for the next book: the form empties and
	// a note says what was added, with a link to it. The status and finish
	// date are kept, as a run of books is often added the same way.
	let adding = $state(false)
	// Whether the note's cover is still coming, which keeps the note up.
	let fetching = $state(true)

	const submit: SubmitFunction = () => {
		adding = true
		return async ({ result, update }) => {
			adding = false
			if (result.type === 'success') {
				clear()
				fetching = true
				window.scrollTo({ top: 0 })
			}
			await update({ reset: false })
		}
	}

	const statuses = [
		{ value: 'planned',  label: 'Want to Read' },
		{ value: 'reading',  label: 'Currently Reading' },
		{ value: 'read',     label: 'Already Read' },
	]
</script>

<div class="page">
	<nav class="topnav">
		<a href="/" class="back" onclick={goBack}>
			<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
				<path d="M10 13L5 8l5-5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
			</svg>
			Back
		</a>
		<span class="page-title">Add a book</span>
	</nav>

	<div class="body">
		<div class="body-inner">

			<!-- OL Search -->
			<div class="card">
				<p class="card-label">Search Open Library</p>

				{#if selected}
					<div class="selected-banner">
						<span class="selected-info">
							<strong>{selected.title}</strong> — {selected.author}
						</span>
						<button type="button" class="clear-btn" onclick={clear}>Clear</button>
					</div>
				{:else}
					<div class="search-wrap">
						<svg class="search-ico" width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
							<circle cx="6.5" cy="6.5" r="5" stroke="currentColor" stroke-width="1.5"/>
							<path d="M10.5 10.5L14 14" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
						</svg>
						<input type="search" placeholder="Search by title, author, or ISBN…"
							class="search-input" bind:value={query} oninput={onInput} />
					</div>
					{#if searching}
						<div class="search-loader" aria-label="Searching…">
							<div class="search-loader-bar"></div>
						</div>
					{/if}

					{#if candidates.length > 0}
						<ul class="results">
							{#each candidates as c (c.isbn ?? c.title + c.author)}
								<li>
									<button type="button" class="result-btn" onclick={() => pick(c)}>
										{#if c.coverUrl}
											<img src={c.coverUrl} alt="" class="r-thumb" />
										{:else}
											<div class="r-thumb r-placeholder"></div>
										{/if}
										<div class="r-info">
											<span class="r-title">{c.title}</span>
											<span class="r-author">{c.author}</span>
											{#if c.totalPages}<span class="r-meta">{c.totalPages} pages</span>{/if}
										</div>
										<svg class="r-chevron" width="14" height="14" viewBox="0 0 16 16" fill="none">
											<path d="M6 4l4 4-4 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
										</svg>
									</button>
								</li>
							{/each}
						</ul>
					{/if}

					{#if !searching && searched === 'done' && candidates.length === 0}
						<p class="search-note" role="status">No books found for “{query.trim()}”. Check the spelling, or add it by hand below.</p>
					{:else if !searching && searched === 'failed'}
						<p class="search-note search-failed" role="status">Couldn’t reach Open Library. You may be offline: add the book by hand below.</p>
					{/if}

					<p class="or">— or enter details manually below —</p>
				{/if}
			</div>

			<!-- Book form -->
			<form method="POST" enctype="multipart/form-data" use:enhance={submit} class="form-stack">
				{#if form?.error}
					<div class="error-msg">{form.error}</div>
				{/if}

				<input type="hidden" name="coverUrl" value={coverUrl} />
				<input type="hidden" name="isbn"     value={isbnInput} />

				<div class="card">
					<p class="card-label">Details</p>

					<div class="field">
						<label for="f-title">Title *</label>
						<input id="f-title" name="title" type="text" required placeholder="Book title"
							class="text-input" bind:value={titleInput} />
					</div>
					<div class="field">
						<label for="f-author">Author *</label>
						<input id="f-author" name="author" type="text" required placeholder="Author name"
							class="text-input" bind:value={authorInput} />
					</div>
					<div class="two-col">
						<div class="field">
							<label for="f-genre">Genre</label>
							<input id="f-genre" name="genre" type="text" placeholder="e.g. Fiction"
								class="text-input" bind:value={genreInput} />
						</div>
						<div class="field">
							<label for="f-pages">Pages</label>
							<input id="f-pages" name="totalPages" type="number" min="1" placeholder="320"
								class="text-input" bind:value={pagesInput} />
						</div>
					</div>
				</div>

				<div class="card">
					<p class="card-label">Status</p>
					<div class="status-group">
						{#each statuses as s}
							<label class="status-opt" class:active={status === s.value}>
								<input type="radio" name="status" value={s.value} bind:group={status} class="sr-only" />
								{s.label}
							</label>
						{/each}
					</div>
					{#if status === 'read'}
						<div class="field finished-on">
							<label for="f-finished">Finished on</label>
							<input id="f-finished" name="dateRead" type="date" class="text-input"
								max={today} bind:value={finishedOn} />
						</div>
					{/if}
				</div>

				<button type="submit" class="submit-btn" disabled={adding}>
					{adding ? 'Adding…' : 'Add to shelf'}
				</button>
			</form>

		</div>
	</div>

	{#if form?.added}
		{@const added = form.added}
		{#key added.id}
			<Toast
				message="Added “{added.title}”"
				duration={6000}
				hold={fetching}
				action={{ label: 'Open', href: `/book/${added.id}` }}
			>
				{#snippet icon()}
					<AddedCover id={added.id} title={added.title} onsettle={() => (fetching = false)} />
				{/snippet}
			</Toast>
		{/key}
	{/if}
</div>

<style>
	.page {
		min-height: 100dvh;
		background: var(--bg);
	}

	/* ── Nav ── */
	.topnav {
		display: flex;
		align-items: center;
		justify-content: space-between;
		/* As tall as the Mac's title bar, clear of its traffic lights. */
		min-height: calc(var(--bar) + env(safe-area-inset-top));
		padding: env(safe-area-inset-top) 20px 0 max(20px, var(--lights));
		background: var(--bg);
		border-bottom: 1px solid var(--border);
		position: sticky;
		top: 0;
		z-index: 100;
	}

	.back {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		color: var(--text-2);
		font-size: 0.9rem;
		font-weight: 500;
		transition: color 0.15s;
	}

	.back:hover { color: var(--accent); }

	.page-title {
		font-family: var(--font-serif);
		font-size: 1.1rem;
		font-weight: 500;
		color: var(--text);
	}

	/* ── Body ── */
	.body {
		padding: 24px var(--page-pad);
		/* Room under the button for the note that says a book was added, so
		   the next book can be added without dismissing it. */
		padding-bottom: calc(96px + env(safe-area-inset-bottom));
	}

	.body-inner {
		max-width: 600px;
		margin-inline: auto;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.form-stack {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	/* ── Cards ── */
	.card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--r);
		padding: 22px;
	}

	.card-label {
		margin: 0 0 14px;
		font-family: var(--font-serif);
		font-size: 1.1rem;
		font-weight: 500;
		color: var(--text);
	}

	/* ── OL Search ── */
	.search-wrap {
		position: relative;
	}

	.search-ico {
		position: absolute;
		left: 11px;
		top: 50%;
		transform: translateY(-50%);
		color: var(--text-4);
		pointer-events: none;
	}

	.search-input {
		width: 100%;
		padding: 11px 14px 11px 36px;
		border: 1px solid var(--border);
		border-radius: 99px;
		background: var(--bg);
		color: var(--text);
		font-size: 0.9rem;
		outline: none;
		transition: border-color 0.15s;
	}

	.search-input:focus {
		border-color: var(--accent);
		box-shadow: 0 0 0 3px var(--accent-dim);
	}

	.search-loader {
		height: 3px;
		border-radius: 0 0 var(--r-sm) var(--r-sm);
		background: var(--border);
		overflow: hidden;
		margin-top: -1px;
	}

	.search-loader-bar {
		height: 100%;
		width: 40%;
		background: var(--accent);
		border-radius: 99px;
		animation: search-sweep 1.1s ease-in-out infinite;
	}

	@keyframes search-sweep {
		0%   { transform: translateX(-100%); }
		100% { transform: translateX(350%); }
	}

	.results {
		list-style: none;
		margin: 10px 0 0;
		padding: 0;
		border-top: 1px solid var(--border);
		overflow: hidden;
	}

	.result-btn {
		width: 100%;
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 10px 4px;
		background: transparent;
		border: none;
		border-bottom: 1px solid var(--border);
		text-align: left;
		cursor: pointer;
		transition: background 0.1s;
	}

	.results li:last-child .result-btn { border-bottom: none; }
	.result-btn:hover { background: var(--surface-2); }
	.result-btn:active { background: var(--border-2); }

	.r-thumb {
		width: 34px;
		height: 51px;
		object-fit: cover;
		border-radius: 1px 2px 2px 1px;
		box-shadow: var(--shadow-book);
		flex-shrink: 0;
	}

	.r-placeholder {
		background: var(--border);
	}

	.r-info {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 1px;
	}

	.r-title {
		font-family: var(--font-serif);
		font-size: 0.95rem;
		font-weight: 500;
		color: var(--text);
		white-space: normal;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.r-author {
		font-size: 0.75rem;
		color: var(--text-3);
	}

	.r-meta {
		font-size: 0.7rem;
		color: var(--text-3);
		font-variant-numeric: tabular-nums;
	}

	.r-chevron {
		color: var(--text-4);
		flex-shrink: 0;
	}

	.or {
		margin: 14px 0 0;
		text-align: center;
		font-family: var(--font-serif);
		font-style: italic;
		font-size: 0.85rem;
		color: var(--text-3);
	}

	.selected-banner {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding: 10px 14px;
		background: var(--accent-dim);
		border: 1px solid var(--accent-border);
		border-radius: var(--r-sm);
		font-size: 0.85rem;
		color: var(--text-2);
	}

	.clear-btn {
	    background: none;
	    border: none;
	    font-family: var(--font-serif);
	    font-style: italic;
	    font-size: 0.9rem;
	    color: var(--accent);
	    text-decoration: underline;
	    text-decoration-color: var(--accent-border);
	    text-underline-offset: 4px;
	    cursor: pointer;
	    white-space: nowrap;
	    flex-shrink: 0;
	}

	/* ── Form fields ── */
	.field {
		display: flex;
		flex-direction: column;
		gap: 5px;
		margin-bottom: 14px;
	}

	.field:last-child { margin-bottom: 0; }

	.field label {
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--text-3);
	}

	.text-input {
		width: 100%;
		padding: 10px 12px;
		border: 1px solid var(--rule);
		border-radius: var(--r-sm);
		background: var(--bg);
		color: var(--text);
		font-size: 0.9rem;
		outline: none;
		transition: border-color 0.15s;
	}

	.text-input:focus {
		border-color: var(--accent);
		box-shadow: 0 0 0 3px var(--accent-dim);
	}

	.two-col {
		display: grid;
		grid-template-columns: 1fr 100px;
		gap: 12px;
	}

	.two-col > * { min-width: 0; }

	/* ── Status picker ── */
	.finished-on {
		margin-top: 14px;
	}

	.search-note {
		margin: 12px 0 0;
		font-size: 0.85rem;
		color: var(--text-2);
	}

	.search-failed {
		color: var(--danger);
	}

	.status-group {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.status-opt {
		display: flex;
		align-items: center;
		padding: 10px 2px;
		border-bottom: 1px solid var(--border);
		font-family: var(--font-serif);
		font-style: italic;
		font-size: 1rem;
		cursor: pointer;
		color: var(--text-2);
	}

	.status-opt.active {
		color: var(--accent);
		font-weight: 500;
		border-bottom-color: var(--accent);
	}

	/* ── Submit ── */
	.submit-btn {
	    width: 100%;
	    min-height: 46px;
	    padding: 0 22px;
	    border: none;
	    border-radius: 4px;
	    background: var(--accent);
	    color: var(--on-accent);
	    font-family: var(--font-serif);
	    font-style: normal;
	    font-weight: 500;
	    font-size: 1rem;
	    text-decoration: none;
	    cursor: pointer;
	}

	.submit-btn:disabled { opacity: 0.7; }
	.submit-btn:hover { background: var(--accent-2); }

	/* ── Error ── */
	.error-msg {
		padding: 12px 16px;
		background: var(--danger-bg);
		border: 1px solid var(--danger-border);
		border-radius: var(--r-sm);
		color: var(--danger);
		font-size: 0.875rem;
	}

	.sr-only {
		position: absolute; width: 1px; height: 1px;
		overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap;
	}
</style>
