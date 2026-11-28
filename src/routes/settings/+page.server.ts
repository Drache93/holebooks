import type { PageServerLoad } from './$types'
import { getGoal } from '$lib/server/goals'

export const load: PageServerLoad = async ({ locals }) => {
	await locals.app?.ready()
	const app = locals.app!
	const year = new Date().getFullYear()
	return {
		year,
		goal: await getGoal(app.db!, year),
		folder: app.folder.status(),
		devices: (await app.devices.list()).map((d) => ({ name: d.name, self: d.self }))
	}
}
