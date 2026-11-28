import { test, expect } from '@playwright/test'

// The Devices screen on its own: naming this device and the mistakes a person
// can make. Linking two devices runs in tests/unit/devices.test.ts, on a DHT
// of its own.
test.describe('Devices', () => {
	test('is linked from the shelf and names this device', async ({ page }) => {
		await page.goto('/')
		await page.getByRole('link', { name: 'Share your library with your other devices' }).click()
		await expect(page.getByRole('heading', { name: 'Devices' })).toBeVisible()
		// Typed before hydration, the value is lost when the page takes over.
		await page.waitForLoadState('networkidle')

		await page.getByLabel('Name').fill('Test phone')
		const saved = page.waitForResponse((r) => r.url().includes('?/rename'))
		await page.getByRole('button', { name: 'Save' }).click()
		await saved
		await page.reload()
		await expect(page.getByLabel('Name')).toHaveValue('Test phone')
	})

	test('says when a code is mistyped', async ({ page }) => {
		await page.goto('/devices')
		await page.waitForLoadState('networkidle')
		await page.getByLabel('Code from the other device').fill('nope')
		await page.getByRole('button', { name: 'Join' }).click()
		await expect(page.getByRole('alert')).toContainText('isn’t a code')
	})
})
