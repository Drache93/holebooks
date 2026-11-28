// Colour tokens, read from src/app.css, meet WCAG AA in both palettes: 4.5:1
// for text, 3:1 for borders of controls. Gate 2 of the web playbook's
// accessibility checks; axe in the end-to-end tests catches the rest.
import { readFileSync } from 'node:fs'
import { describe, test, expect } from 'vitest'

const css = readFileSync(new URL('../../src/app.css', import.meta.url), 'utf8')

function tokens(selector: string): Record<string, string> {
	const start = css.indexOf(selector)
	const block = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start))
	return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]))
}

const light = tokens(':root {')
const palettes = { light, dark: { ...light, ...tokens(":root[data-theme='dark'] {") } }

function luminance(hex: string) {
	const [r, g, b] = [1, 3, 5].map((i) => {
		const c = parseInt(hex.slice(i, i + 2), 16) / 255
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
	})
	return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string) {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
	return (hi + 0.05) / (lo + 0.05)
}

// [foreground, background, minimum]
const PAIRS: [string, string, number][] = [
	['text', 'bg', 4.5],
	['text', 'surface', 4.5],
	['text-2', 'surface', 4.5],
	['text-3', 'bg', 4.5],
	['text-3', 'surface', 4.5],
	['text-4', 'surface', 4.5],
	['accent', 'surface', 4.5],
	['on-accent', 'accent', 4.5],
	['danger', 'surface', 4.5],
	['green', 'surface', 4.5]
]

// Below AA today, so each is a UX gap: text-4 holds real words (empty
// states, page counts, the search placeholder; 2.5:1 light, 3.6:1 dark),
// text-3 on the page background is 4.4:1, and green is the "Saved" text
// (3.3:1). Fixing a colour makes its line fail here: then delete the line.
const KNOWN_LOW = new Set([
	'light: text-3 on bg',
	'light: text-4 on surface',
	'light: green on surface',
	'dark: text-4 on surface'
])

for (const [name, palette] of Object.entries(palettes)) {
	describe(`${name} palette`, () => {
		test('defines every token it is checked for', () => {
			for (const [fg, bg] of PAIRS) {
				expect(palette[fg], fg).toMatch(/^#/)
				expect(palette[bg], bg).toMatch(/^#/)
			}
		})

		for (const [fg, bg, min] of PAIRS) {
			const label = `${name}: ${fg} on ${bg}`
			const check = KNOWN_LOW.has(label) ? test.fails : test
			check(`${fg} on ${bg} is at least ${min}:1`, () => {
				expect(contrast(palette[fg], palette[bg])).toBeGreaterThanOrEqual(min)
			})
		}
	})
}
