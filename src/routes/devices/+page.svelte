<script lang="ts">
	import { enhance } from '$app/forms'
	import { invalidateAll } from '$app/navigation'
	import type { PageData, ActionData } from './$types'

	let { data, form }: { data: PageData; form: ActionData } = $props()

	const self = $derived(data.devices.find((d) => d.self))
	const others = $derived(data.devices.filter((d) => !d.self))
	const code = $derived(form && 'code' in form ? form.code : data.code)

	let busy = $state<string | null>(null)

	// While a code is on show, look every second for a device typing it, so
	// its user can be asked; while joining, for how far the join has got.
	$effect(() => {
		if (!code && busy !== 'join') return
		const timer = setInterval(() => invalidateAll(), 1000)
		return () => clearInterval(timer)
	})

	function working(what: string) {
		return () => {
			busy = what
			return async ({ update }: { update: () => Promise<void> }) => {
				await update()
				busy = null
			}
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
		<h1 class="page-title">Devices</h1>
	</nav>

	<main class="body">
		<div class="body-inner">
			<p class="lead">
				Link your phone and computer to one library. Every device can add and change books, and
				changes reach the others when both are online. Everything is encrypted, so only your
				devices can read it.
			</p>

			{#if form && 'message' in form}
				<p class="error" role="alert">{form.message}</p>
			{/if}
			{#if form && 'joined' in form}
				<p class="ok" role="status">Linked. Your books are now shared with your other devices.</p>
			{/if}

			<section class="card" aria-labelledby="this-device">
				<h2 id="this-device" class="card-label">This device</h2>
				<form method="POST" action="?/rename" use:enhance={working('rename')} class="row">
					<label class="sr-only" for="self-name">Name</label>
					<input id="self-name" name="name" class="text-input" value={self?.name === 'Unnamed device' ? '' : self?.name} placeholder="e.g. Phone" maxlength="40" />
					<button class="act main" disabled={busy !== null}>Save</button>
				</form>
			</section>

			{#if others.length > 0}
				<section class="card" aria-labelledby="linked">
					<h2 id="linked" class="card-label">Linked devices</h2>
					<ul class="devices">
						{#each others as device (device.key)}
							<li>
								<span>{device.name}</span>
								{#if self?.admin}
									<form method="POST" action="?/remove" use:enhance={working('remove')}>
										<input type="hidden" name="key" value={device.key} />
										<button class="btn btn-quiet" disabled={busy !== null}>Remove</button>
									</form>
								{/if}
							</li>
						{/each}
					</ul>
				</section>
			{/if}

			{#if self?.admin}
				<section class="card" aria-labelledby="add">
					<h2 id="add" class="card-label">Add a device</h2>
					{#if data.asking}
						<div class="asking" role="alertdialog" aria-labelledby="asking-h">
							<p id="asking-h"><strong>{data.asking.name}</strong> wants to join this library.</p>
							<p class="small">Only allow it if it’s your device and you just typed the code there. It will see and change every book.</p>
							<div class="row">
								<form method="POST" action="?/allow" use:enhance={working('allow')}>
									<button class="btn allow-btn" disabled={busy !== null}>Allow</button>
								</form>
								<form method="POST" action="?/deny" use:enhance={working('deny')}>
									<button class="btn btn-quiet deny-btn" disabled={busy !== null}>Deny</button>
								</form>
							</div>
						</div>
					{:else if code}
						<p>On the other device, open Devices and type this code. It works for ten minutes. You’ll be asked before it’s let in.</p>
						<p class="code" aria-label="Code">{code}</p>
						<form method="POST" action="?/close" use:enhance={working('close')}>
							<button class="btn btn-quiet">Done</button>
						</form>
					{:else}
						<form method="POST" action="?/open" use:enhance={working('open')}>
							<input type="hidden" name="name" value={self?.name} />
							<button class="btn" disabled={busy !== null}>
								{busy === 'open' ? 'Making a code…' : 'Show a code'}
							</button>
						</form>
					{/if}
				</section>
			{/if}

			<section class="card" aria-labelledby="join">
				<h2 id="join" class="card-label">Join another device’s library</h2>
				<p>Books on this device are added to it.</p>
				<form method="POST" action="?/join" use:enhance={working('join')} class="stack">
					<label for="join-code">Code from the other device</label>
					<input id="join-code" name="code" class="text-input code-input" placeholder="xxxxx-xxxxx" autocomplete="off" autocapitalize="off" spellcheck="false" required />
					<input type="hidden" name="name" value={self?.name} />
					<button class="btn" disabled={busy !== null}>
						{busy === 'join' ? 'Linking…' : 'Join'}
					</button>
				</form>
				{#if busy === 'join'}
					<p class="joining" role="status">
						{#if data.joining === 'arriving'}
							Let in. Getting the library from the other device…
						{:else if data.joining === 'copying'}
							Adding this device’s books to the library…
						{:else}
							Waiting for the other device. Open Devices there and tap Allow. This stops after three minutes.
						{/if}
					</p>
				{/if}
			</section>
		</div>
	</main>
</div>

<style>
	.joining {
		margin-top: 12px;
		color: var(--text-2);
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
		padding: 24px var(--page-pad);
	}

	.body-inner {
		max-width: 600px;
		margin-inline: auto;
		display: flex;
		flex-direction: column;
		gap: 14px;
		color: var(--text-2);
		font-size: 0.9rem;
	}

	.lead {
		margin: 0;
		line-height: 1.5;
	}

	.card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--r);
		padding: 22px;
	}

	.card p {
		margin: 0 0 12px;
	}

	.card-label {
		margin: 0 0 14px;
		font-family: var(--font-serif);
		font-size: 1.1rem;
		font-weight: 500;
		color: var(--text);
	}

	.row {
		display: flex;
		gap: 8px;
	}

	.stack {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.text-input {
		flex: 1;
		min-width: 0;
		padding: 10px 12px;
		border: 1px solid var(--rule);
		border-radius: var(--r-sm);
		background: var(--bg);
		color: var(--text);
		font-size: 0.9rem;
	}

	.text-input:focus {
		outline: none;
		border-color: var(--accent);
		box-shadow: 0 0 0 3px var(--accent-dim);
	}

	.code-input,
	.code {
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		letter-spacing: 0.08em;
	}

	.code {
		font-size: 1.6rem;
		font-weight: 600;
		color: var(--text);
		text-align: center;
		user-select: all;
	}

	.btn {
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
		cursor: default;
	}

	.asking {
		display: flex;
		flex-direction: column;
		gap: 8px;
		color: var(--text);
	}

	.asking p {
		margin: 0;
	}

	.asking .small {
		font-size: 0.875rem;
		color: var(--text-2);
	}

	.btn-quiet {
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

	.devices {
		list-style: none;
		margin: 0;
		padding: 0;
	}

	.devices li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 8px 0;
		color: var(--text);
	}

	.devices li + li {
		border-top: 1px solid var(--border-2);
	}

	.error {
		margin: 0;
		color: var(--danger);
	}

	.ok {
		margin: 0;
		color: var(--green);
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
		white-space: nowrap;
	}
</style>
