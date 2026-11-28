<script lang="ts">
	import type { PageProps } from './$types'
	import { enhance } from '$app/forms'
	import type { FolderStatus } from '$lib/server/folder'
	import type { ZipStatus } from '$lib/server/zip'

	let { data, form }: PageProps = $props()

	// The folder copy and the backup zip, as the server last said; polled while
	// either is working, so the page shows how far each has got.
	let live = $state<{ folder: FolderStatus; zip: ZipStatus | null } | null>(null)
	const folder = $derived(live?.folder ?? data.folder)
	const zip = $derived(live?.zip ?? data.zip)
	const working = $derived(folder.state === 'syncing' || zip?.state === 'packing' || zip?.state === 'saving')
	// Set when this page asked for a zip, so it downloads it once, when ready.
	let wanted = $state(false)
	let saving = $state(false)

	// Every 400 ms while working. An interval, not a timeout: the effect runs
	// again only when `working` changes, so a timeout polled once and the
	// progress stopped at its first count.
	$effect(() => {
		if (!working && !wanted) return
		const timer = setInterval(async () => {
			const res = await fetch('/api/backup')
			if (res.ok) live = await res.json()
		}, 400)
		return () => clearInterval(timer)
	})

	$effect(() => {
		if (!wanted || zip?.state === 'packing' || zip?.state === 'saving') return
		wanted = false
		if (zip?.state === 'ready') {
			const a = document.createElement('a')
			a.href = '/api/backup/zip'
			a.download = zip.name
			a.click()
		}
	})

	// After a form posts, the page's data is fresh: polled status gives way to it.
	const fresh = () => async ({ update }: { update: (opts?: { reset?: boolean }) => Promise<void> }) => {
		await update({ reset: false })
		live = null
	}

	function percent(done: number, total: number) {
		return total ? Math.round((done / total) * 100) : 0
	}

	function time(ms: number) {
		return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
	}

	// The phone's web view can't save downloads or pick files, so the file can also be
	// copied and pasted as text.
	let exported = $state('')
	let copied = $state(false)
	let busy = $state(false)
	let finding = $state(false)
	let chosen = $state('')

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
		<a href="/settings" class="back">
			<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
				<path d="M10 13L5 8l5-5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
			</svg>
			Settings
		</a>
		<span class="page-title">Back up and restore</span>
	</nav>

	<div class="body">
		<div class="body-inner">
			<section class="card" aria-labelledby="folder-h">
				<h2 id="folder-h" class="card-label">Keep a copy in a folder</h2>
				<p class="hint">
					All {data.count} books, as files you can see and back up with anything else: each book as JSON,
					each cover as an image. The copy is kept up to date as the library changes.
				</p>
				{#if folder.path}
					<p class="folder-path"><span class="folder-label">Folder</span> <span class="where">{folder.path}</span></p>
					{#if folder.state === 'syncing'}
						<div class="progress" role="status">
							<span>Copying {folder.done} of {folder.total} files…</span>
							<progress max="100" value={percent(folder.done, folder.total)}></progress>
						</div>
					{:else if folder.state === 'failed'}
						<p class="msg error folder-msg" role="alert">Couldn’t write to the folder: {folder.error}</p>
					{:else if folder.lastSynced}
						<p class="msg ok folder-msg" role="status">Up to date, last copied at {time(folder.lastSynced)}</p>
					{/if}
					<div class="row">
						<form method="POST" action="?/syncFolder" use:enhance={fresh}>
							<button class="btn sync-btn" disabled={folder.state === 'syncing'}>Copy now</button>
						</form>
						<form method="POST" action="?/stopFolder" use:enhance={fresh}>
							<button class="btn quiet stop-btn">Stop keeping a copy</button>
						</form>
					</div>
				{:else}
					<form
						method="POST"
						action="?/folder"
						class="stack"
						use:enhance={fresh}
					>
						{#if data.canPick}
							<button class="btn primary documents-btn" name="documents" value="on">
								Keep a copy in Documents
							</button>
							<p class="hint small">In a Holebooks folder there, which a file manager or a backup app can see.</p>
							<button class="btn quiet folder-btn">Choose another folder</button>
							<p class="hint small">
								Or any folder of your own, in Google Drive or Proton Drive too: the copy goes straight
								into it, so make a new one for it. Android won’t hand over the top of the phone’s storage,
								Download, or the Images and Documents shortcuts in the chooser’s menu, so open your
								phone’s storage or Drive from the menu, make a folder, and choose Use this folder.
							</p>
						{:else}
							<label class="field">
								<span>Folder</span>
								<input name="path" class="text-input folder-input" value={data.defaultFolder} spellcheck="false" autocomplete="off" />
							</label>
							<p class="hint small">The copy goes in a Holebooks folder inside it.</p>
							<button class="btn primary folder-btn">Keep a copy here</button>
						{/if}
					</form>
				{/if}
				{#if form && 'folderMessage' in form}
					<p class="msg error" role="alert">{form.folderMessage}</p>
				{/if}
			</section>

			<section class="card" aria-labelledby="export-h">
				<h2 id="export-h" class="card-label">Download a backup</h2>
				<p class="hint">One zip of everything, to keep or move to another device.</p>
				<div class="row">
					<form
						method="POST"
						action="?/zip"
						use:enhance={() => {
							saving = true
							return async ({ update }) => {
								await update({ reset: false })
								saving = false
								wanted = true
								live = null
							}
						}}
					>
						<button class="btn primary export-btn" disabled={saving || zip?.state === 'packing' || zip?.state === 'saving'}>
							{data.canPick ? 'Save backup' : 'Download backup'}
						</button>
					</form>
					<button type="button" class="btn copy-btn" onclick={copyFile}>
						{copied ? 'Copied' : 'Copy as text'}
					</button>
				</div>
				{#if zip?.state === 'packing'}
					<div class="progress" role="status">
						<span>Packing {zip.done} of {zip.total} books…</span>
						<progress max="100" value={percent(zip.done, zip.total)}></progress>
					</div>
				{:else if zip?.state === 'saving'}
					<p class="msg zip-msg" role="status">Choose where to save it…</p>
				{:else if zip?.state === 'saved'}
					<p class="msg ok zip-msg" role="status">Saved {zip.name}</p>
				{:else if zip?.state === 'ready'}
					<p class="msg ok zip-msg" role="status">
						Made {zip.name}. <a href="/api/backup/zip" download={zip.name}>Download it again</a>
					</p>
				{:else if zip?.state === 'cancelled'}
					<p class="msg zip-msg" role="status">Not saved</p>
				{:else if zip?.state === 'failed'}
					<p class="msg error zip-msg" role="alert">The backup stopped: {zip.error}</p>
				{/if}
				{#if exported}
					<textarea class="file-text export-text" readonly rows="6" onfocus={(e) => e.currentTarget.select()}
						>{exported}</textarea
					>
				{/if}
			</section>

			<section class="card" aria-labelledby="covers-h">
				<h2 id="covers-h" class="card-label">Covers</h2>
				<p class="hint">Looks up a cover on Open Library for every book that has none. Your photos stay as they are.</p>
				<form
					method="POST"
					action="?/covers"
					use:enhance={() => {
						finding = true
						return async ({ update }) => {
							await update({ reset: false })
							finding = false
						}
					}}
				>
					<button type="submit" class="btn covers-btn" disabled={finding}>
						{finding ? 'Looking…' : 'Find missing covers'}
					</button>
				</form>
				{#if form && 'covers' in form}
					<p class="msg ok covers-msg" role="status">{form.covers}</p>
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
					{#if data.canPick}
						<div class="field">
							<span>Library file</span>
							<button type="submit" formaction="?/pick" formnovalidate class="btn pick-btn" disabled={busy}>
								<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
									<path d="M2 4.5A1.5 1.5 0 0 1 3.5 3h3l1.5 1.5h4.5A1.5 1.5 0 0 1 14 6v5.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5v-7z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
								</svg>
								Choose a file and import it
							</button>
						</div>
					{:else}
						<div class="field">
							<span id="file-label">Library file</span>
							<label class="picker">
								<input
									type="file"
									name="file"
									accept="application/json,.json,application/zip,.zip"
									class="file-input"
									aria-labelledby="file-label"
									onchange={(e) => (chosen = e.currentTarget.files?.[0]?.name ?? '')}
								/>
								<span class="btn picker-btn" aria-hidden="true">Choose file</span>
								<span class="picker-name" class:empty={!chosen}>{chosen || 'No file chosen'}</span>
							</label>
						</div>
					{/if}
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
				{#if folder.path}
					<form method="POST" action="?/restoreFolder" use:enhance class="row">
						<button class="btn restore-btn">Restore from the folder</button>
					</form>
				{/if}

				{#if form && 'message' in form}
					<p class="msg error" role="alert">{form.message}</p>
				{/if}
			</section>
		</div>
	</div>
</div>

<style>
	.progress {
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: 0.875rem;
		color: var(--text-2);
	}

	.progress progress {
		width: 100%;
		height: 8px;
		accent-color: var(--accent);
	}

	.folder-path {
		font-size: 0.875rem;
		color: var(--text-2);
		overflow-wrap: anywhere;
	}

	.folder-label {
		font-weight: 600;
		margin-right: 4px;
	}

	.folder-path .where {
		color: var(--text);
	}

	.text-input {
		width: 100%;
		padding: 10px 12px;
		border: 1px solid var(--rule);
		border-radius: var(--r-sm);
		background: var(--bg);
		color: var(--text);
		font: inherit;
		font-size: 0.875rem;
		font-family: ui-monospace, monospace;
	}

	.text-input:focus {
		outline: none;
		border-color: var(--accent);
		box-shadow: 0 0 0 3px var(--accent-dim);
	}

	.hint.small {
		font-size: 0.8rem;
		margin-top: -6px;
	}

	.btn.quiet {
	    color: var(--text-3);
	}

	.msg {
		background: var(--surface-2);
		color: var(--text-2);
	}

	.msg.ok a {
		color: var(--accent);
		font-weight: 600;
	}

	.page {
		min-height: 100dvh;
		background: var(--bg);
	}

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

	.back:hover {
		color: var(--accent);
	}

	.page-title {
		font-family: var(--font-serif);
		font-size: 1.1rem;
		font-weight: 500;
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
		padding: 22px;
	}

	.card-label {
		margin: 0 0 14px;
		font-family: var(--font-serif);
		font-size: 1.1rem;
		font-weight: 500;
		color: var(--text);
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
	    font-family: var(--font-serif);
	    font-style: italic;
	    font-weight: 400;
	    font-size: 1rem;
	    color: var(--text-2);
	    background: none;
	    border: none;
	    border-radius: 0;
	    padding: 0 2px;
	    min-height: 40px;
	    text-decoration: underline;
	    text-decoration-color: var(--rule);
	    text-decoration-thickness: 1px;
	    text-underline-offset: 5px;
	    cursor: pointer;
	}

	.btn.primary {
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

	.picker {
		position: relative;
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 6px;
		border: 1px dashed var(--border);
		border-radius: var(--r-sm);
		background: var(--surface-2);
		cursor: pointer;
	}

	/* The real input stays in the page, so forms, focus and screen readers work,
	   and the styled button stands in for it. */
	.file-input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		opacity: 0;
		cursor: pointer;
	}

	.picker:focus-within {
		border-color: var(--accent);
		box-shadow: 0 0 0 3px var(--accent-dim);
	}

	.pick-btn {
		gap: 8px;
		align-self: flex-start;
	}

	.picker-btn {
		flex-shrink: 0;
		background: var(--surface);
	}

	.picker-name {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 0.875rem;
		font-weight: 500;
		color: var(--text);
	}

	.picker-name.empty {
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

	.msg.error {
		background: var(--danger-bg);
		border: 1px solid var(--danger-border);
		color: var(--danger);
	}
</style>
