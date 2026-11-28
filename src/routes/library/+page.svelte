<script lang="ts">
	import type { PageProps } from './$types'
	import { enhance } from '$app/forms'

	let { data, form }: PageProps = $props()

	// The phone's web view can't save downloads or pick files, so the file can also be
	// copied and pasted as text.
	let exported = $state('')
	let copied = $state(false)
	let busy = $state(false)

	async function showFile() {
		const res = await fetch('/api/library')
		exported = await res.text()
	}

	async function copyFile() {
		if (!exported) await showFile()
		try {
			await navigator.clipboard.writeText(exported)
			copied = true
			setTimeout(() => (copied = false), 2500)
		} catch {
			// No clipboard here: the text box is showing, so it can be copied by hand.
		}
	}
</script>

<div class="page">
	<nav class="topnav">
		<a href="/" class="back">
			<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
				<path d="M10 13L5 8l5-5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
			</svg>
			Shelf
		</a>
		<span class="page-title">Back up and restore</span>
	</nav>

	<div class="body">
		<div class="body-inner">
			<section class="card" aria-labelledby="export-h">
				<h2 id="export-h" class="card-label">Export library</h2>
				<p class="hint">
					Saves all {data.count} books as one file: status, pages, dates, ratings, notes and covers.
				</p>
				<div class="row">
					<a href="/api/library" download class="btn primary export-btn">Download file</a>
					<button type="button" class="btn copy-btn" onclick={copyFile}>
						{copied ? 'Copied' : 'Copy as text'}
					</button>
				</div>
				{#if exported}
					<textarea class="file-text export-text" readonly rows="6" onfocus={(e) => e.currentTarget.select()}
						>{exported}</textarea
					>
				{/if}
			</section>

			<section class="card" aria-labelledby="import-h">
				<h2 id="import-h" class="card-label">Import from file</h2>
				<p class="hint">
					Books already on your shelf (same title and author) are updated, not added twice.
				</p>
				<form
					method="POST"
					action="?/import"
					enctype="multipart/form-data"
					class="stack"
					use:enhance={() => {
						busy = true
						return async ({ update }) => {
							await update()
							busy = false
						}
					}}
				>
					<label class="field">
						<span>Library file</span>
						<input type="file" name="file" accept="application/json,.json" class="file-input" />
					</label>
					<label class="field">
						<span>Or paste the file's text</span>
						<textarea name="text" rows="5" class="file-text import-text" placeholder={'{ "books": [ … ] }'}></textarea>
					</label>
					<label class="check">
						<input type="checkbox" name="replace" class="replace-box" />
						<span>Replace everything on my shelf with this file</span>
					</label>
					<button type="submit" class="btn primary import-btn" disabled={busy}>
						{busy ? 'Importing…' : 'Import'}
					</button>
				</form>

				{#if form?.message}
					<p class="msg error" role="alert">{form.message}</p>
				{:else if form?.imported}
					<p class="msg ok" role="status">
						Added {form.added} {form.added === 1 ? 'book' : 'books'}, updated {form.updated}.
						<a href="/">See your shelf</a>
					</p>
				{/if}
			</section>
		</div>
	</div>
</div>

<style>
	.page {
		min-height: 100dvh;
		background: var(--bg);
	}

	.topnav {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: max(12px, env(safe-area-inset-top)) 20px 12px;
		background: var(--surface);
		border-bottom: 1px solid var(--border);
		position: sticky;
		top: 0;
		z-index: 100;
	}

	.back {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		color: var(--text-3);
		font-size: 0.875rem;
		font-weight: 500;
	}

	.back:hover {
		color: var(--accent);
	}

	.page-title {
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--text);
	}

	.body {
		padding: 24px min(var(--page-pad), 16px);
	}

	.body-inner {
		max-width: 600px;
		margin-inline: auto;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--r);
		padding: 20px;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.card-label {
		font-size: 0.72rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.08em;
		color: var(--text-3);
	}

	.hint {
		font-size: 0.875rem;
		color: var(--text-2);
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
	}

	.stack {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: 10px 18px;
		border-radius: var(--r-sm);
		border: 1px solid var(--border);
		background: var(--surface-2);
		color: var(--text);
		font: inherit;
		font-weight: 600;
		font-size: 0.875rem;
		cursor: pointer;
	}

	.btn.primary {
		background: var(--accent);
		border-color: var(--accent);
		color: var(--on-accent);
	}

	.btn:disabled {
		opacity: 0.6;
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--text-2);
	}

	.file-input {
		font-size: 0.875rem;
		color: var(--text-2);
	}

	.file-text {
		width: 100%;
		font-family: ui-monospace, monospace;
		font-size: 0.75rem;
		padding: 10px;
		border-radius: var(--r-sm);
		border: 1px solid var(--border);
		background: var(--surface-2);
		color: var(--text);
		resize: vertical;
	}

	.check {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 0.875rem;
		color: var(--text-2);
	}

	.msg {
		font-size: 0.875rem;
		padding: 10px 12px;
		border-radius: var(--r-sm);
	}

	.msg.ok {
		background: var(--green-dim);
		color: var(--text);
	}

	.msg.ok a {
		color: var(--accent);
		font-weight: 600;
		margin-left: 4px;
	}

	.msg.error {
		background: var(--danger-bg);
		border: 1px solid var(--danger-border);
		color: var(--danger);
	}
</style>
