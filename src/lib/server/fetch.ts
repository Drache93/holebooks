// Node (the dev server and the unit tests) has a global fetch. Bare doesn't,
// so there it comes from bare-fetch, loaded lazily so the dev server never
// needs the native addon. Looked up on every call, so a test can stub it.
export async function outboundFetch(url: string, init?: RequestInit): Promise<Response> {
	if (typeof globalThis.fetch === 'function') return globalThis.fetch(url, init)
	const m = (await import('bare-fetch' as string)) as { default: typeof fetch }
	return m.default(url, init)
}
