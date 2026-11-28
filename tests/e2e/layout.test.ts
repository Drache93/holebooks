// "Nothing cut off", from the web playbook (templates/layout.e2e.ts): at
// every width, no sideways scroll on the page, nothing past the edge of the
// screen, and nothing clipped without an ellipsis.
import type { Page } from '@playwright/test'
import { test, expect } from './fixtures.ts'
import { SCREENS, WIDTHS } from './screens.ts'

const layoutProblems = (page: Page) =>
	page.evaluate(() => {
		const vw = document.documentElement.clientWidth
		const problems: string[] = []
		const describe = (el: Element) => {
			const cls = typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).filter((c) => !c.startsWith('svelte-')).slice(0, 2).join('.') : ''
			const text = (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)
			return `<${el.tagName.toLowerCase()}${cls}> "${text}"`
		}
		const visible = (el: Element) => {
			const s = getComputedStyle(el)
			if (s.visibility === 'hidden' || s.display === 'none' || s.opacity === '0') return false
			if (s.position === 'absolute' && (s.clip !== 'auto' || s.clipPath !== 'none')) return false
			const r = el.getBoundingClientRect()
			return r.width > 1 && r.height > 1
		}
		const insideScroller = (el: Element) => {
			for (let p = el.parentElement; p; p = p.parentElement) {
				const o = getComputedStyle(p).overflowX
				if (o === 'auto' || o === 'scroll') return true
			}
			return false
		}

		if (document.documentElement.scrollWidth > vw + 1) {
			problems.push(`page scrolls sideways: ${document.documentElement.scrollWidth}px wide in ${vw}px`)
		}
		for (const el of document.body.querySelectorAll('*')) {
			if (!visible(el) || insideScroller(el)) continue
			const r = el.getBoundingClientRect()
			if (r.right > vw + 1 || r.left < -1) {
				problems.push(`off screen (${Math.round(r.left)} to ${Math.round(r.right)}px): ${describe(el)}`)
			}
			const s = getComputedStyle(el)
			const clips = s.overflowX === 'hidden' || s.overflowX === 'clip'
			if (
				clips &&
				el.scrollWidth > el.clientWidth + 1 &&
				s.textOverflow !== 'ellipsis' &&
				s.webkitLineClamp === 'none' &&
				!['IMG', 'INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
			) {
				problems.push(`clipped (${el.scrollWidth}px in ${el.clientWidth}px): ${describe(el)}`)
			}
		}
		return [...new Set(problems)]
	})

// Cut off today, each a UX gap in the report. Fix one and its test starts
// passing, which Playwright reports as a failure until its line goes.
// Up to 390px the shelf's stats row (counts and the theme button) is wider
// than the screen: the page scrolls sideways and the theme button is cut.
const KNOWN = new Set(
	[320, 360, 390].flatMap((w) => [`${w} shelf`, `${w} shelf, searched with no match`])
)

for (const width of WIDTHS) {
	test.describe(`${width}px`, () => {
		test.use({ viewport: { width, height: width >= 1024 ? 900 : 800 } })

		for (const screen of SCREENS) {
			const check = KNOWN.has(`${width} ${screen.name}`) ? test.fail : test
			check(`${screen.name}: nothing cut off`, async ({ page }) => {
				await page.goto(screen.path)
				await screen.open?.(page)
				await page.waitForTimeout(700)
				expect(await layoutProblems(page)).toEqual([])
			})
		}
	})
}

// UX gap: a long word in a title (no break opportunity) pushes the book page
// to 457px on a 320px screen.
test.fail('a very long title and author still fit on a phone', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 800 })
	const res = await page.request.post('/add', {
		multipart: {
			title: 'Supercalifragilisticexpialidocious and the Extraordinarily Long Subtitle of Everything',
			author: 'Hubert Blaine Wolfeschlegelsteinhausenbergerdorff Sr.',
			status: 'reading',
			totalPages: '1000'
		},
		headers: { accept: 'text/html' },
		maxRedirects: 0
	})
	const path = res.headers().location
	await page.goto(path)
	expect(await layoutProblems(page)).toEqual([])
	await page.goto('/')
	expect(await layoutProblems(page)).toEqual([])
	await page.request.post(`${path}?/delete`, { multipart: {}, headers: { accept: 'text/html' } })
})
