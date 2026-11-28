import { getContext, setContext } from 'svelte'

export type Theme = 'system' | 'light' | 'dark'

const ORDER: Theme[] = ['system', 'light', 'dark']
const KEY = Symbol('theme')

export function parseTheme(value: string | undefined): Theme {
	return value === 'light' || value === 'dark' ? value : 'system'
}

export interface ThemeState {
	value: Theme
}

export function provideTheme(state: ThemeState) {
	setContext(KEY, state)
}

export function useTheme(): ThemeState {
	return getContext(KEY)
}

// The choice lives in a cookie so the server can put it on <html> before
// the first paint (see hooks.server.ts), with no flash of the wrong theme.
export function nextTheme(state: ThemeState) {
	const next = ORDER[(ORDER.indexOf(state.value) + 1) % ORDER.length]
	state.value = next
	document.documentElement.dataset.theme = next
	document.cookie = `theme=${next}; path=/; max-age=31536000; samesite=lax`
}
