import type { RequestHandler } from './$types'
import { error } from '@sveltejs/kit'
import { pickFile, takePhoto } from 'holebooks-file-picker'

// Android's file chooser (or, with ?camera, its camera) for a page whose web
// view has none: the bytes of what was picked, or 204 if the user backed out.
// The page gets the file as an <input type="file"> would give it, so it can
// shrink a photo before it sends it back.
export const POST: RequestHandler = async ({ url }) => {
	let file
	try {
		file = url.searchParams.has('camera')
			? await takePhoto()
			: await pickFile(url.searchParams.getAll('type'))
	} catch (err) {
		console.error('[picker]', err)
		error(500, err instanceof Error ? err.message : String(err))
	}
	if (file === null) return new Response(null, { status: 204 })
	return new Response(new Uint8Array(file.data), {
		headers: {
			'content-type': 'application/octet-stream',
			'x-file-name': encodeURIComponent(file.name)
		}
	})
}
