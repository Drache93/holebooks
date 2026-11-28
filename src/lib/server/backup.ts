// The backup as one zip, for saving or sharing: library.json, the library
// file Import has always read, with each book's cover beside it as an image
// under covers/. Import reads it back, and still reads a bare library.json.
import { zipSync, unzipSync, strToU8, strFromU8, type Zippable } from 'fflate'
import b4a from 'b4a'
import type { DB } from './app.ts'
import { getAllBooks, getCoverImage } from './books.ts'
import { libraryFile, parseLibrary, type ExportedBook } from '../library.ts'

export const ZIP_TYPE = 'application/zip'
const LIBRARY = 'library.json'

const EXTENSIONS: Record<string, string> = {
	'image/jpeg': 'jpg',
	'image/png': 'png',
	'image/webp': 'webp',
	'image/gif': 'gif'
}

export function backupFileName(now = new Date()): string {
	return `holebooks-${now.toISOString().slice(0, 10)}.zip`
}

// Every book and its cover, packed. `onProgress(done, total)` is told after
// each book.
export async function packBackup(
	db: DB,
	onProgress: (done: number, total: number) => void = () => {}
): Promise<Uint8Array> {
	const books = await getAllBooks(db)
	const files: Zippable = {}
	const listed: object[] = []

	for (const [i, book] of books.entries()) {
		const cover = await getCoverImage(db, book.id)
		const entry: Record<string, unknown> = { ...book }
		if (cover) {
			const file = `covers/${book.id}.${EXTENSIONS[cover.contentType] ?? 'img'}`
			// Images are compressed already.
			files[file] = [new Uint8Array(cover.data), { level: 0 }]
			entry.cover = { contentType: cover.contentType, file }
		}
		listed.push(entry)
		onProgress(i + 1, books.length)
	}

	files[LIBRARY] = strToU8(JSON.stringify(libraryFile(listed as ExportedBook[]), null, 2))
	return zipSync(files)
}

export function isZip(data: Uint8Array): boolean {
	return data.length >= 4 && data[0] === 0x50 && data[1] === 0x4b && data[2] === 3 && data[3] === 4
}

// The books of a backup zip, covers included, as Import takes them. Throws an
// Error that names the problem.
export function unpackBackup(data: Uint8Array): ExportedBook[] {
	let files: Record<string, Uint8Array>
	try {
		files = unzipSync(data)
	} catch {
		throw new Error('This zip is damaged and can’t be read')
	}
	const json = files[LIBRARY]
	if (!json) throw new Error('This zip is not a Holebooks backup: it has no library.json')

	let raw: { books?: Array<Record<string, unknown>> }
	try {
		raw = JSON.parse(strFromU8(json))
	} catch {
		throw new Error('This is not a library file: it is not valid JSON')
	}
	for (const book of Array.isArray(raw?.books) ? raw.books : []) {
		const cover = book.cover as { contentType?: string; file?: string } | undefined
		const image = cover?.file ? files[cover.file] : undefined
		book.cover = image
			? { contentType: cover!.contentType, data: b4a.toString(image, 'base64') }
			: undefined
	}
	return parseLibrary(JSON.stringify(raw))
}
