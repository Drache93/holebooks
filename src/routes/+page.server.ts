import type { PageServerLoad } from './$types'
import { getAllBooks, computeYearStats } from '$lib/server/books'
import { getGoal } from '$lib/server/goals'
import { averageRating } from '$lib/year'

// Reading: the books being read, each ready to log a page or finish, then
// what's next and how the year is going.
export const load: PageServerLoad = async ({ locals }) => {
	await locals.app?.ready()
	const db = locals.app!.db!
	const books = await getAllBooks(db)
	const year = new Date().getFullYear()
	const stats = computeYearStats(books, year, await getGoal(db, year))
	const finished = books.filter((b) => b.status === 'read' && b.dateRead?.startsWith(String(year)))
	const byStarted = (a: { dateStarted?: string }, b: { dateStarted?: string }) =>
		(b.dateStarted ?? '').localeCompare(a.dateStarted ?? '')
	const byAdded = (a: { dateAdded: string }, b: { dateAdded: string }) =>
		a.dateAdded.localeCompare(b.dateAdded)

	return {
		reading: books.filter((b) => b.status === 'reading').sort(byStarted),
		upNext: books.filter((b) => b.status === 'planned').sort(byAdded),
		stats,
		stars: averageRating(finished),
		empty: books.length === 0,
		findingCovers: locals.app!.findingCovers
	}
}
