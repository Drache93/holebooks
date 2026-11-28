import type { RequestHandler } from './$types'
import { json } from '@sveltejs/kit'

// The library's version: a page asks every so often, and loads again when it
// has changed, such as from another device.
export const GET: RequestHandler = async ({ locals }) => {
	await locals.app?.ready()
	return json({ version: locals.app!.version }, { headers: { 'cache-control': 'no-store' } })
}
