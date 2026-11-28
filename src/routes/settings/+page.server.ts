import type { PageServerLoad } from './$types'
import { getGoal } from '$lib/server/goals'

export const load: PageServerLoad = async ({ locals }) => {
	await locals.app?.ready()
	const year = new Date().getFullYear()
	return { year, goal: await getGoal(locals.app!.db!, year) }
}
