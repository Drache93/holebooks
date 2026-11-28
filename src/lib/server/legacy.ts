// The library as versions before beedrive kept it: a HyperDB on a Hyperbee
// named `holebooks-db`, in the same Corestore. Read once, when this device's
// first drive is created, so an update keeps everyone's books. Remove it, with
// build.cjs and spec/, once every install has moved.
import HyperDB from 'hyperdb'
import Hyperbee from 'hyperbee2'
import b4a from 'b4a'
import def from '../../../spec/hyperdb/index.js'
import type { Book } from '../types.ts'

export interface Legacy {
	books: Book[]
	covers: { id: string; data: Uint8Array; contentType: string }[]
}

// Closing a HyperDB closes the store it was given, so it gets a session.
export async function readLegacy(store: { session(): unknown }): Promise<Legacy> {
	const db = HyperDB.bee2(new Hyperbee(store.session(), { name: 'holebooks-db' }), def)
	await db.ready()
	try {
		const rows = await db.find('@holebooks/books', { gte: {}, lte: {} }).toArray()
		const covers = await db.find('@holebooks/covers', { gte: {}, lte: {} }).toArray()
		return {
			books: rows.map(toBook),
			covers: covers.map((c) => ({
				id: c.id as string,
				data: b4a.from(c.data as Uint8Array),
				contentType: c.contentType as string
			}))
		}
	} finally {
		await db.close()
	}
}

// HyperDB read an absent field back as null, and an absent number as 0.
function toBook(raw: Record<string, unknown>): Book {
	const book: Record<string, unknown> = {}
	for (const [k, v] of Object.entries(raw)) {
		if (v === null || v === undefined) continue
		if (v === 0 && ['pagesRead', 'totalPages', 'rating'].includes(k)) continue
		book[k] = v
	}
	return book as unknown as Book
}
