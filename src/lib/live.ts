import { onMount } from 'svelte'
import { invalidateAll } from '$app/navigation'

// Pages show the library as it is now: when it changes, from this device or
// another, the page loads again. Not while the user is typing, which a load
// would undo: then once they leave the field. Asked every so often rather
// than held open, so the page still goes quiet between asks.
const EVERY = 1500

const KEYS = new Set(['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'file'])

// Whether a load now would lose what the user is typing.
export function typing(el: Element | null): boolean {
	if (el === null) return false
	if (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true
	if (el.tagName === 'INPUT') return !KEYS.has((el as HTMLInputElement).type)
	return (el as HTMLElement).isContentEditable === true
}

// Follows the library's version, calling `changed` when it moves on. Gives a
// function that stops it.
export function watch(
	read: () => Promise<string>,
	changed: () => void,
	every = EVERY
): () => void {
	let seen: string | null = null
	let timer: ReturnType<typeof setTimeout> | null = null
	let stopped = false

	async function check() {
		try {
			const next = await read()
			if (seen !== null && next !== seen && !stopped) changed()
			seen = next
		} catch {
			// The app is busy or closing: ask again next time.
		}
		if (!stopped) timer = setTimeout(check, every)
	}

	check()
	return () => {
		stopped = true
		if (timer !== null) clearTimeout(timer)
	}
}

export function followChanges(): void {
	onMount(() => {
		let deferred = false

		function refresh() {
			if (!typing(document.activeElement)) return void invalidateAll()
			if (deferred) return
			deferred = true
			document.addEventListener(
				'focusout',
				() => {
					deferred = false
					// Focus may be moving to another field.
					setTimeout(refresh, 0)
				},
				{ once: true }
			)
		}

		const read = async () => (await (await fetch('/api/changes', { cache: 'no-store' })).json()).version
		return watch(read, refresh)
	})
}
