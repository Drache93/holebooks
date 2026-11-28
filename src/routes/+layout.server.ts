import { parseTheme } from '$lib/theme'
import { getAllBooks } from '$lib/server/books'
import { getGoal } from '$lib/server/goals'
import type { LayoutServerLoad } from './$types'

// The theme, and the counts the top bar shows beside its tabs: books being
// read, books on the shelf, and the year's finished books against its goal.
export const load: LayoutServerLoad = async ({ cookies, locals }) => {
	await locals.app?.ready()
	const db = locals.app!.db!
	const books = await getAllBooks(db)
	const year = new Date().getFullYear()
	return {
		theme: parseTheme(cookies.get('theme')),
		counts: {
			reading: books.filter((b) => b.status === 'reading').length,
			shelf: books.length,
			read: books.filter((b) => b.status === 'read' && b.dateRead?.startsWith(String(year))).length,
			goal: await getGoal(db, year)
		}
	}
}
