import { sveltekit } from '@sveltejs/kit/vite'
import { defineConfig } from 'vitest/config'

export default defineConfig({
	plugins: [sveltekit()],
	test: {
		include: ['tests/unit/**/*.test.ts'],
		environment: 'node',
		setupFiles: ['tests/unit/vitest.setup.ts'],
		// Each storage case opens Corestore on disk.
		testTimeout: 20_000,
		coverage: {
			provider: 'v8',
			include: ['src/lib/**/*.ts', 'src/routes/**/*.server.ts', 'src/routes/**/+server.ts', 'src/hooks.server.ts'],
			exclude: ['src/**/*.d.ts'],
			reporter: ['text', 'html', 'json-summary'],
			thresholds: { lines: 90, functions: 90, branches: 80, statements: 90 }
		}
	}
})
