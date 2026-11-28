import { test, expect, vi } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { load as layout } from '../../src/routes/+layout.server.ts'
import { nextTheme } from '../../src/lib/theme.ts'
import { createApp } from '../../src/lib/server/app.ts'
import { windowKind } from '../../src/lib/server/window.ts'

function cookies(theme?: string) {
	return { get: (name: string) => (name === 'theme' ? theme : undefined) }
}

test('opens the library in HOLEBOOKS_DIR, hands it to every request, and puts the theme on <html>', async () => {
	const dir = await mkdtemp(join(tmpdir(), 'holebooks-hooks-'))
	process.env.HOLEBOOKS_DIR = dir
	vi.spyOn(console, 'log').mockImplementation(() => {})
	try {
		const { handle } = await import('../../src/hooks.server.ts')
		const event = { cookies: cookies('dark'), locals: {} as App.Locals }
		const html = await handle({
			event,
			resolve: async (_event: unknown, opts: { transformPageChunk: (c: { html: string }) => string }) =>
				opts.transformPageChunk({
					html: '<html data-theme="%holebooks.theme%" data-window="%holebooks.window%">'
				})
		} as never)
		expect(html).toBe('<html data-theme="dark" data-window="plain">')
		expect(event.locals.app?.dir).toBe(dir)
		await event.locals.app?.ready()

		process.emit('sveltekit:close' as never)
		await vi.waitFor(() => expect(event.locals.app?.closed).toBe(true))
	} finally {
		delete process.env.HOLEBOOKS_DIR
		await rm(dir, { recursive: true, force: true })
	}
})

test('the app keeps its library in the platform data folder by default', () => {
	expect(createApp().dir).toMatch(/holebooks$/)
})

test('the layout passes the saved theme to the page', () => {
	expect(layout({ cookies: cookies('light') } as never)).toEqual({ theme: 'light' })
	expect(layout({ cookies: cookies() } as never)).toEqual({ theme: 'system' })
})

test('the toggle steps system, light, dark, and saves the choice in a cookie', () => {
	const doc = { documentElement: { dataset: {} as Record<string, string> }, cookie: '' }
	vi.stubGlobal('document', doc)
	const state = { value: 'system' as const as 'system' | 'light' | 'dark' }
	const seen = []
	for (let i = 0; i < 3; i++) {
		nextTheme(state)
		seen.push(state.value)
	}
	expect(seen).toEqual(['light', 'dark', 'system'])
	expect(doc.documentElement.dataset.theme).toBe('system')
	expect(doc.cookie).toBe('theme=system; path=/; max-age=31536000; samesite=lax')
})

test('the page leaves room for the traffic lights only in the Mac app', () => {
	expect(windowKind()).toBe('plain')
	vi.stubGlobal('Bare', { platform: 'darwin' })
	expect(windowKind()).toBe('mac')
	vi.stubGlobal('Bare', { platform: 'android' })
	expect(windowKind()).toBe('plain')
	vi.unstubAllGlobals()
	process.env.HOLEBOOKS_WINDOW = 'mac'
	expect(windowKind()).toBe('mac')
	delete process.env.HOLEBOOKS_WINDOW
})
