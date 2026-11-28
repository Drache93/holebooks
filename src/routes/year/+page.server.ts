import { fail } from '@sveltejs/kit'
import type { Actions, PageServerLoad } from './$types'
import { getAllBooks, computeYearStats } from '$lib/server/books'
import { getGoal, setGoal, MAX_GOAL } from '$lib/server/goals'

// The year in books: the goal and how it's going, month by month, and every
// book finished.
export const load: PageServerLoad = async ({ locals, url }) => {
	await locals.app?.ready()
	const db = locals.app!.db!
	const books = await getAllBooks(db)
	const current = new Date().getFullYear()
	const year = Number(url.searchParams.get('year')) || current

	const years = [
		...new Set(
			books
				.filter((b) => b.status === 'read' && b.dateRead)
				.map((b) => Number(b.dateRead!.slice(0, 4)))
				.filter(Boolean)
		)
	]
	if (!years.includes(current)) years.push(current)
	years.sort()

	const read = books
		.filter((b) => b.status === 'read' && b.dateRead?.startsWith(String(year)))
		.sort((a, b) => b.dateRead!.localeCompare(a.dateRead!))

	return {
		year,
		current,
		years,
		read,
		stats: computeYearStats(books, year, await getGoal(db, year))
	}
}

export const actions: Actions = {
	goal: async ({ request, locals }) => {
		const data = await request.formData()
		const goal = Number(data.get('goal'))
		const year = Number(data.get('year')) || new Date().getFullYear()
		if (!Number.isInteger(goal) || goal < 1 || goal > MAX_GOAL) {
			return fail(400, { message: `Choose a goal from 1 to ${MAX_GOAL}` })
		}
		await setGoal(locals.app!.db!, year, goal)
		return { ok: true, goal }
	}
}
