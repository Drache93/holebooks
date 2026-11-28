import type { RequestHandler } from './$types'
import { json } from '@sveltejs/kit'

// How the folder copy and the backup zip are getting on, for the page to show.
export const GET: RequestHandler = async ({ locals }) => {
	await locals.app?.ready()
	const app = locals.app!
	return json(
		{ folder: app.folder.status(), zip: app.zip?.status() ?? null },
		{ headers: { 'cache-control': 'no-store' } }
	)
}
