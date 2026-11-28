import { afterEach, beforeEach, vi } from 'vitest'

// No unit test reaches the network: an import looks covers up on Open Library
// in the background, and a test that wants answers stubs fetch itself.
beforeEach(() => {
	vi.stubGlobal('fetch', () => Promise.reject(new Error('No network in unit tests')))
})

afterEach(() => {
	vi.unstubAllGlobals()
	vi.useRealTimers()
})
