import type { RequestHandler } from './$types'
import { json, error } from '@sveltejs/kit'
import process from 'process'
import { searchBooks, OpenLibraryError } from '$lib/server/openlibrary'

export const GET: RequestHandler = async ({ url }) => {
	const q = url.searchParams.get('q')?.trim()
	if (!q) error(400, 'Missing query')

	// One stand-in serves both search and covers in the end-to-end tests.
	const local = process.env.HOLEBOOKS_OPENLIBRARY_URL
	try {
		return json(await searchBooks(q, local ? { base: local, covers: local } : {}))
	} catch (err) {
		if (err instanceof OpenLibraryError) error(502, err.message)
		throw err
	}
}
