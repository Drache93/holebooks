// axe WCAG 2.2 AA scans of every screen, at desktop and phone width, in light
// and dark: gate 4 of the web playbook's accessibility checks.
import AxeBuilder from '@axe-core/playwright'
import { test, expect } from './fixtures.ts'
import { SCREENS, THEMES } from './screens.ts'

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

// What axe finds today, each a UX gap in the report: rule, then the element
// (its tag and first class). A screen passes while these are all it finds;
// anything new fails. Fix one and delete its line, so it can't come back.
const KNOWN = new Set([
	// Light: text-4 (#9ca3af) is 2.3 to 2.5:1, text-3 (#6b7280) on the page
	// background 4.4:1. Dark: text-4 (#6b7280) is 3.6 to 3.9:1.
	'color-contrast p.tile-author',
	'color-contrast p.tile-pp',
	'color-contrast h2.section-label',
	'color-contrast button.manual-edit-toggle',
	'color-contrast button.del-trigger',
	'color-contrast span.rc-genre',
	'color-contrast span.r-meta',
	'color-contrast p.or',
	'color-contrast p.year-empty',
	'color-contrast p.empty',
	'color-contrast em',
	'color-contrast span.rc-pp',
	// White on the green "Mark as finished" button, 3.3:1.
	'color-contrast button.btn-green',
	// Status pills: "Finished" green on pale green 3:1, "Want to read" 3.9:1 in dark.
	'color-contrast span.status-pill',
	// Start and finish dates, faded with opacity: 4.3 to 4.5:1.
	'color-contrast p.hero-date',
	// Initials on books without a cover, about 2.2:1.
	'color-contrast span.cover-initials',
	// The "Set a different date" box has no label.
	'label input.date-input'
])

function element(html: string): string {
	const tag = /^<(\w+)/.exec(html)?.[1] ?? '?'
	const cls = /class="([^"]*)"/.exec(html)?.[1].split(/\s+/).find((c) => !c.startsWith('svelte-'))
	return cls ? `${tag}.${cls}` : tag
}

for (const width of [1280, 390]) {
	for (const theme of THEMES) {
		test.describe(`${width}px, ${theme}`, () => {
			test.use({ viewport: { width, height: 900 }, colorScheme: theme })

			for (const screen of SCREENS) {
				test(`${screen.name}: no accessibility problems`, async ({ page }) => {
					await page.goto(screen.path)
					await screen.open?.(page)
					// Let the entrance animations finish, or axe sees half-faded text.
					await page.waitForTimeout(700)
					const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze()
					const unknown = violations.flatMap((v) =>
						v.nodes
							.filter((n) => !KNOWN.has(`${v.id} ${element(n.html)}`))
							.map((n) => `${v.id} ${element(n.html)}: ${n.any[0]?.message ?? v.help}`)
					)
					expect(unknown).toEqual([])
				})
			}
		})
	}
}

test('every control shows where the keyboard focus is', async ({ page }) => {
	await page.goto('/')
	const missing: string[] = []
	for (let i = 0; i < 25; i++) {
		await page.keyboard.press('Tab')
		const ring = await page.evaluate(() => {
			const el = document.activeElement as HTMLElement | null
			if (!el || el === document.body) return null
			const s = getComputedStyle(el)
			const visible = (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none'
			return { visible, what: `${el.tagName.toLowerCase()}.${el.className} "${(el.textContent ?? '').trim().slice(0, 30)}"` }
		})
		if (ring && !ring.visible) missing.push(ring.what)
	}
	expect([...new Set(missing)]).toEqual([])
})
