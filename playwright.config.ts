import { defineConfig, devices } from '@playwright/test'

// The app runs on a library of its own (.e2e-library, emptied on each start,
// seeded with the sample books) and a fake Open Library, so a run never
// touches your books or the network. Port 5174, so `npm run dev` can keep 5173.
const APP = 5174
const OPEN_LIBRARY = 5199

export default defineConfig({
	testDir: 'tests/e2e',
	testMatch: '**/*.test.ts',
	timeout: 30_000,
	// One app process, one library: tests that change data must not race.
	workers: 1,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
	use: {
		baseURL: `http://localhost:${APP}`,
		headless: true,
		trace: 'retain-on-failure',
		launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}
	},
	projects: [
		{ name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } },
		// The Android WebView, roughly: phone size, touch.
		{ name: 'phone', use: { ...devices['Pixel 7'] }, testMatch: '**/flows.test.ts' }
	],
	webServer: [
		{
			command: `node tests/e2e/fake-openlibrary.ts`,
			url: `http://localhost:${OPEN_LIBRARY}/search.json?q=x`,
			env: { PORT: String(OPEN_LIBRARY) },
			reuseExistingServer: false
		},
		{
			command: `node -e "require('fs').rmSync('.e2e-library',{recursive:true,force:true})" && npx vite dev --port ${APP} --strictPort`,
			url: `http://localhost:${APP}`,
			env: {
				HOLEBOOKS_DIR: '.e2e-library',
				HOLEBOOKS_OPENLIBRARY_URL: `http://localhost:${OPEN_LIBRARY}`
			},
			reuseExistingServer: false,
			timeout: 60_000
		}
	]
})
