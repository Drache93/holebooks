import { onMount } from 'svelte'
import { afterNavigate } from '$app/navigation'
import type { AfterNavigate } from '@sveltejs/kit'

// Android's back button and edge swipe go back through the pages opened in the
// app, then close it. The app announces each press on /__back (an event
// stream, served only on Android) and closes on a POST there.
//
// How deep we are is kept for the tab, so a full page load (a form posted
// without JavaScript) still counts as a step.
const KEY = 'holebooks:depth'

/**
 * How many pages back from here are still in the app. `depth` is null before
 * the first page; `load` is how the browser loaded the page, for `enter`.
 */
export function nextDepth(
	depth: number | null,
	nav: Pick<AfterNavigate, 'type' | 'delta'>,
	load?: string
): number {
	const d = depth ?? -1
	if (nav.type === 'enter') {
		if (load === 'navigate') return d + 1
		if (load === 'back_forward') return Math.max(0, d - 1)
		return Math.max(0, d)
	}
	if (nav.type === 'popstate') return Math.max(0, d + (nav.delta ?? -1))
	return d + 1
}

export function followBack() {
	afterNavigate((nav) => {
		const stored = sessionStorage.getItem(KEY)
		const [entry] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
		const depth = nextDepth(stored === null ? null : Number(stored), nav, entry?.type)
		sessionStorage.setItem(KEY, String(depth))
	})

	onMount(() => {
		if (!/Android/.test(navigator.userAgent)) return
		const events = new EventSource('/__back')
		events.onmessage = () => {
			if (Number(sessionStorage.getItem(KEY)) > 0) history.back()
			else fetch('/__back', { method: 'POST' })
		}
		return () => events.close()
	})
}

// A back link: goes back when the page before is one of the app's, else to
// `href`, so a page opened directly still has somewhere to go.
export function goBack(e: MouseEvent) {
	if (Number(sessionStorage.getItem(KEY)) > 0) {
		e.preventDefault()
		history.back()
	}
}
