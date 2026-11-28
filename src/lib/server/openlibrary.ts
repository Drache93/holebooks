import process from 'process'
import { outboundFetch } from './fetch.ts'

export interface Candidate {
	title: string
	author: string
	isbn?: string
	totalPages?: number
	genre?: string
	coverUrl?: string
}

interface OLDoc {
	title?: string
	author_name?: string[]
	isbn?: string[]
	number_of_pages_median?: number
	subject?: string[]
	cover_i?: number
}

export const OPEN_LIBRARY = 'https://openlibrary.org'
export const COVERS = 'https://covers.openlibrary.org'

export class OpenLibraryError extends Error {}

export interface Sources {
	base?: string
	covers?: string
}

// Where to reach Open Library: HOLEBOOKS_OPENLIBRARY_URL swaps both addresses
// for one local stand-in, which is how the end-to-end tests run offline.
export function sources(): Sources {
	const local = process.env.HOLEBOOKS_OPENLIBRARY_URL
	return local ? { base: local, covers: local } : {}
}

export function toCandidate(doc: OLDoc, covers = COVERS): Candidate {
	const isbn = doc.isbn?.[0]
	const coverUrl = doc.cover_i
		? `${covers}/b/id/${doc.cover_i}-M.jpg`
		: isbn
			? `${covers}/b/isbn/${isbn}-M.jpg`
			: undefined
	return {
		title: doc.title ?? '',
		author: doc.author_name?.[0] ?? '',
		isbn,
		totalPages: doc.number_of_pages_median,
		genre: doc.subject?.[0],
		coverUrl
	}
}

// Search Open Library for books matching q. Both addresses can be swapped for
// a local stand-in, which is how the end-to-end tests run without the network.
export async function searchBooks(
	q: string,
	{ base = OPEN_LIBRARY, covers = COVERS }: Sources = {}
): Promise<Candidate[]> {
	const url = `${base}/search.json?q=${encodeURIComponent(q)}&limit=12&fields=title,author_name,isbn,number_of_pages_median,subject,cover_i`

	let res: Response
	try {
		res = await outboundFetch(url, { headers: { 'User-Agent': 'Holebooks/1.0' } })
	} catch {
		throw new OpenLibraryError('Open Library unreachable')
	}
	if (!res.ok) throw new OpenLibraryError('Open Library error')

	const data = (await res.json()) as { docs?: OLDoc[] }
	return (data.docs ?? []).map((doc) => toCandidate(doc, covers))
}

// The cover of the edition Open Library ranks first for this title and author,
// or null if it has none. A result by the same author wins over one that only
// shares the title.
export async function findCover(
	title: string,
	author: string,
	opts: Sources = {}
): Promise<string | null> {
	const found = (await searchBooks(`${title} ${author}`, opts)).filter((c) => c.coverUrl)
	const surname = author.trim().split(/\s+/).pop()?.toLowerCase() ?? ''
	const byAuthor = found.find((c) => surname && c.author.toLowerCase().includes(surname))
	return (byAuthor ?? found[0])?.coverUrl ?? null
}
