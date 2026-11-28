import type { RequestHandler } from './$types'
import { json, error } from '@sveltejs/kit'
import { searchBooks, sources, OpenLibraryError } from '$lib/server/openlibrary'

export const GET: RequestHandler = async ({ url }) => {
	const q = url.searchParams.get('q')?.trim()
	if (!q) error(400, 'Missing query')

	try {
		return json(await searchBooks(q, sources()))
	} catch (err) {
		if (err instanceof OpenLibraryError) error(502, err.message)
		throw err
	}
}
