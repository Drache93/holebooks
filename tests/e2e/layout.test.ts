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

// The Mac app has no title bar: the page's top bar is the window's, 52px
// tall, with the traffic lights in its first 88px. Clear native strips over
// the web view drag the window where the page says its bar has nothing to
// click (POST /__titlebar), so those strips must miss every control, and
// nothing to click may sit under the lights.
test.describe('Mac window', () => {
	// A window is never as big as its screen, which has the menu bar too.
	test.use({ viewport: { width: 1280, height: 900 }, screen: { width: 1512, height: 982 } })

	for (const screen of SCREENS) {
		test(`${screen.name}: the title bar drags only where there's nothing to click`, async ({ page }) => {
			await page.addInitScript(() => {
				new MutationObserver(() => {
					if (document.documentElement) document.documentElement.dataset.window = 'mac'
				}).observe(document, { childList: true, subtree: true })
			})
			let spans: [number, number][] = []
			await page.route('**/__titlebar', async (route) => {
				spans = JSON.parse(route.request().postData() ?? '[]')
				await route.fulfill({ status: 204 })
			})
			await page.goto(screen.path)
			await screen.open?.(page)
			await page.evaluate(() => document.fonts.ready)
			await page.evaluate(() => dispatchEvent(new Event('resize')))
			await page.waitForTimeout(400)

			const controls = await page.evaluate(() =>
				[...document.querySelectorAll('a, button, input, select, textarea, label, [tabindex]')]
					.map((el) => ({ el, r: el.getBoundingClientRect() }))
					.filter(({ r }) => r.width > 0 && r.height > 0 && r.top < 52 && r.bottom > 0)
					.map(({ el, r }) => ({ name: `<${el.tagName.toLowerCase()}> "${(el.textContent ?? '').trim().slice(0, 30)}"`, left: r.left, right: r.right }))
			)
			expect(controls.filter((c) => c.left < 88).map((c) => c.name)).toEqual([])
			expect(spans.length).toBeGreaterThan(0)
			const covered = controls.filter((c) => spans.some(([x, w]) => x < c.right && x + w > c.left))
			expect(covered.map((c) => c.name)).toEqual([])
		})
	}
})

// Full screen, the window has no traffic lights and no title bar to drag: the
// bar keeps no room on the left, and the page asks for no drag strips.
test.describe('Mac window, full screen', () => {
	test.use({ viewport: { width: 1512, height: 982 }, screen: { width: 1512, height: 982 } })

	test('the bar starts at the edge and nothing drags', async ({ page }) => {
		await page.addInitScript(() => {
			new MutationObserver(() => {
				if (document.documentElement) document.documentElement.dataset.window = 'mac'
			}).observe(document, { childList: true, subtree: true })
		})
		const posts: string[] = []
		await page.route('**/__titlebar', async (route) => {
			posts.push(route.request().postData() ?? '')
			await route.fulfill({ status: 204 })
		})
		await page.goto('/')
		await page.evaluate(() => document.fonts.ready)
		await page.evaluate(() => dispatchEvent(new Event('resize')))
		await page.waitForTimeout(400)
		await expect(page.locator('html')).toHaveAttribute('data-fullscreen', '')
		expect(await page.locator('.topbar .brand').evaluate((el) => el.getBoundingClientRect().left)).toBeLessThan(40)
		expect(posts).toEqual([])
	})
})
