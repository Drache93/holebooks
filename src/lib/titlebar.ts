import { onMount } from 'svelte'
import { afterNavigate } from '$app/navigation'

// The Mac window has no title bar: the page's own top bar sits where it was,
// 52px tall, with the traffic lights in its first 88px. Native strips over
// the web view drag the window, so the page tells the app where its bar has
// nothing to click (see the adapter patch, lib/titlebar.js).
export const BAR = 52

type Span = [x: number, width: number]

// The stretches of [0, width) that no control covers, given the controls'
// [left, right] edges.
export function freeSpans(width: number, controls: [number, number][]): Span[] {
	const spans: Span[] = []
	let x = 0
	for (const [left, right] of [...controls].sort((a, b) => a[0] - b[0])) {
		if (left > x) spans.push([x, left - x])
		x = Math.max(x, right)
	}
	if (x < width) spans.push([x, width - x])
	// Whole pixels, rounded inwards so a strip never reaches over a control.
	return spans
		.map(([s, w]): Span => [Math.ceil(s), Math.floor(s + w) - Math.ceil(s)])
		.filter(([, w]) => w > 0)
}

const CONTROLS = 'a, button, input, select, textarea, label, [tabindex]'

// A window filling its screen is full screen: no lights, and no title bar
// to drag, so the bar keeps no room for them.
function fullScreen() {
	const full = window.innerWidth === screen.width && window.innerHeight === screen.height
	document.documentElement.toggleAttribute('data-fullscreen', full)
	return full
}

function report() {
	if (fullScreen()) return
	const controls: [number, number][] = []
	for (const el of document.querySelectorAll(CONTROLS)) {
		const r = el.getBoundingClientRect()
		if (r.width > 0 && r.height > 0 && r.top < BAR && r.bottom > 0) controls.push([r.left, r.right])
	}
	const spans = freeSpans(window.innerWidth, controls)
	fetch('/__titlebar', { method: 'POST', body: JSON.stringify(spans) }).catch(() => {})
}

// Keeps the app's drag strips matched to the page, on the Mac only.
export function followTitlebar() {
	const mac = () => document.documentElement.dataset.window === 'mac'
	let timer: ReturnType<typeof setTimeout> | undefined
	const soon = () => {
		clearTimeout(timer)
		timer = setTimeout(report, 60)
	}
	afterNavigate(() => {
		if (mac()) soon()
	})
	onMount(() => {
		if (!mac()) return
		const observer = new ResizeObserver(soon)
		observer.observe(document.body)
		addEventListener('resize', soon)
		// The bar's words move once its fonts arrive.
		document.fonts.addEventListener('loadingdone', soon)
		document.fonts.ready.then(soon)
		return () => {
			observer.disconnect()
			removeEventListener('resize', soon)
			document.fonts.removeEventListener('loadingdone', soon)
			clearTimeout(timer)
		}
	})
}
