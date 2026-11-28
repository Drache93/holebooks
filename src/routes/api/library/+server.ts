import type { RequestHandler } from './$types'
import { exportLibrary } from '$lib/server/library'
import { libraryFileName } from '$lib/library'

// The whole library as one JSON file: books, progress, notes, ratings and cached covers.
export const GET: RequestHandler = async ({ locals }) => {
	await locals.app?.ready()
	const file = await exportLibrary(locals.app!.db!)
	return new Response(JSON.stringify(file, null, 2), {
		headers: {
			'content-type': 'application/json',
			'content-disposition': `attachment; filename="${libraryFileName()}"`,
			'cache-control': 'no-store'
		}
	})
}
