import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, vi } from 'vitest'
import HolebooksApp from '../../src/lib/server/app.ts'

// A real app on a library of its own, fresh for every test, handed to route
// handlers as `locals` the way hooks.server.ts does.
export function useApp(opts: { seed?: boolean } = {}) {
	const ctx = {} as { app: HolebooksApp; locals: App.Locals; dir: string }

	beforeEach(async () => {
		ctx.dir = await mkdtemp(join(tmpdir(), 'holebooks-unit-'))
		ctx.app = new HolebooksApp(ctx.dir, { seed: opts.seed ?? false })
		await ctx.app.ready()
		ctx.locals = { app: ctx.app }
	})

	afterEach(async () => {
		await ctx.app.close()
		await rm(ctx.dir, { recursive: true, force: true })
	})

	return ctx
}

export function form(fields: Record<string, string | number> = {}): Request {
	const body = new FormData()
	for (const [k, v] of Object.entries(fields)) body.set(k, String(v))
	return new Request('http://holebooks.test/', { method: 'POST', body })
}

// Every outbound request answered by `respond`, for the length of one test.
export function stubFetch(respond: (url: string) => Response | Promise<Response>) {
	const calls: string[] = []
	vi.stubGlobal('fetch', async (url: string) => {
		calls.push(String(url))
		return respond(String(url))
	})
	return calls
}

// Catches what a SvelteKit handler throws (redirect, error) so it can be checked.
export async function thrown(fn: () => unknown): Promise<unknown> {
	try {
		await fn()
	} catch (err) {
		return err
	}
	throw new Error('expected the handler to throw')
}
