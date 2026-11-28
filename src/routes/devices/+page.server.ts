import type { PageServerLoad, Actions } from './$types'
import { fail } from '@sveltejs/kit'

export const load: PageServerLoad = async ({ locals }) => {
	await locals.app?.ready()
	const devices = locals.app!.devices
	return { devices: await devices.list(), code: devices.code, asking: devices.asking, joining: devices.joining }
}

function nameOf(data: FormData): string {
	return String(data.get('name') ?? '').trim() || 'My device'
}

export const actions: Actions = {
	// Show a code for another device to type.
	open: async ({ request, locals }) => {
		const data = await request.formData()
		try {
			const code = await locals.app!.devices.open(nameOf(data))
			await locals.app!.devices.announced()
			return { code }
		} catch (err: unknown) {
			console.error('[devices.open]', err)
			return fail(400, { message: 'Only a device that can add others can show a code.' })
		}
	},

	close: async ({ locals }) => {
		await locals.app!.devices.close()
		return { closed: true }
	},

	// Join the library another device shows a code for.
	join: async ({ request, locals }) => {
		const data = await request.formData()
		try {
			const joined = await locals.app!.devices.join(String(data.get('code') ?? ''), nameOf(data))
			if (!joined) return fail(400, { message: 'That isn’t a code. It’s ten letters and numbers.' })
			return { joined: true }
		} catch (err: unknown) {
			console.error('[devices.join]', err)
			if ((err as Error).message === 'NOT_LET_IN') {
				return fail(403, { message: 'The other device didn’t let this one in. Show a new code there and try again.' })
			}
			if ((err as Error).message === 'NOT_ARRIVED') {
				return fail(504, { message: 'The other device let this one in, but the library didn’t arrive. Keep both devices on and on the same network, and try again.' })
			}
			return fail(500, { message: 'Couldn’t reach the other device. Is it showing the code?' })
		}
	},

	// Let in, or keep out, the device that typed the code shown here.
	allow: async ({ locals }) => {
		locals.app!.devices.allow()
		return { allowed: true }
	},

	deny: async ({ locals }) => {
		locals.app!.devices.deny()
		return { denied: true }
	},

	rename: async ({ request, locals }) => {
		const data = await request.formData()
		await locals.app!.devices.rename(nameOf(data))
		return { renamed: true }
	},

	remove: async ({ request, locals }) => {
		const data = await request.formData()
		try {
			await locals.app!.devices.remove(String(data.get('key') ?? ''))
			return { removed: true }
		} catch (err: unknown) {
			console.error('[devices.remove]', err)
			return fail(400, { message: 'That device can’t be removed from here.' })
		}
	}
}
