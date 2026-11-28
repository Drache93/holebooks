import type { RequestHandler } from './$types'
import { error } from '@sveltejs/kit'

// The backup zip, once made, as a download.
export const GET: RequestHandler = async ({ locals }) => {
	const zip = locals.app?.zip
	if (!zip?.data) error(404, 'No backup has been made yet')
	return new Response(zip.data as BodyInit, {
		headers: {
			'content-type': 'application/zip',
			'content-disposition': `attachment; filename="${zip.name}"`,
			'cache-control': 'no-store'
		}
	})
}
