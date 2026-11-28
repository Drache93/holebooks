// "Nothing cut off", from the web playbook (templates/layout.e2e.ts): at
// every width, no sideways scroll on the page, nothing past the edge of the
// screen, and nothing clipped without an ellipsis.
import type { Page } from '@playwright/test'
import { test, expect, addBook } from './fixtures.ts'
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

// Screens cut off while a fix is pending, as `${width} ${screen name}`.
// Fixing one makes its test fail here: then delete its line.
const KNOWN = new Set<string>([])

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

test('a very long title and author still fit on a phone', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 800 })
	const id = await addBook(page.request, {
		title: 'Supercalifragilisticexpialidocious and the Extraordinarily Long Subtitle of Everything',
		author: 'Hubert Blaine Wolfeschlegelsteinhausenbergerdorff Sr.',
		status: 'reading',
		totalPages: 1000
	})
	const path = `/book/${id}`
	await page.goto(path)
	expect(await layoutProblems(page)).toEqual([])
	await page.goto('/')
	expect(await layoutProblems(page)).toEqual([])
	await page.request.post(`${path}?/delete`, { multipart: {}, headers: { accept: 'text/html' } })
})

// The Mac app has no title bar: the traffic lights float over the top 28px of
// the page, and a clear strip there drags the window, so a click there never
// reaches the page. Nothing to click or type in may sit under it.
test.describe('Mac window', () => {
	test.use({ viewport: { width: 1280, height: 900 } })

	for (const screen of SCREENS) {
		test(`${screen.name}: nothing to click under the title bar`, async ({ page }) => {
			await page.goto(screen.path)
			await page.evaluate(() => (document.documentElement.dataset.window = 'mac'))
			await screen.open?.(page)
			await page.waitForTimeout(300)
			const under = await page.evaluate(() =>
				[...document.querySelectorAll('a, button, input, select, textarea, label, [tabindex]')]
					.filter((el) => {
						const r = el.getBoundingClientRect()
						return r.width > 0 && r.height > 0 && r.top < 28 && r.bottom > 0
					})
					.map((el) => `<${el.tagName.toLowerCase()}> "${(el.textContent ?? '').trim().slice(0, 30)}"`)
			)
			expect(under).toEqual([])
		})
	}
})
