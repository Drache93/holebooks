import process from 'process'

// The window the page sits in. On macOS the app hides the title bar and the
// traffic lights float over the page, which leaves room for them. Playwright
// asks for the Mac window with HOLEBOOKS_WINDOW, as it runs the app in Node.
export function windowKind(): 'mac' | 'plain' {
	if (process.env.HOLEBOOKS_WINDOW) return process.env.HOLEBOOKS_WINDOW === 'mac' ? 'mac' : 'plain'
	const bare = (globalThis as { Bare?: { platform: string } }).Bare
	return bare?.platform === 'darwin' ? 'mac' : 'plain'
}
