import b4a from 'b4a'
import type { DB } from './app.ts'

// How many books a year the reader means to finish, kept in the library so
// every linked device sees the same goal:
//
//   /goals.json   { "2026": 24 }
//
// Each year is its own field, patched on its own, so two devices setting
// different years both keep theirs.

const PATH = '/goals.json'
export const DEFAULT_GOAL = 20
export const MAX_GOAL = 999

export async function getGoal(db: DB, year: number): Promise<number> {
	const data = await db.get(PATH)
	if (!data) return DEFAULT_GOAL
	const goals = JSON.parse(b4a.toString(data)) as Record<string, number>
	return goals[year] ?? DEFAULT_GOAL
}

export async function setGoal(db: DB, year: number, goal: number): Promise<void> {
	if (!(await db.exists(PATH))) {
		await db.put(PATH, b4a.from(JSON.stringify({ [year]: goal })), { inline: 'json' })
		return
	}
	await db.patch(PATH, [{ path: '/' + year, set: goal }] as never)
}
