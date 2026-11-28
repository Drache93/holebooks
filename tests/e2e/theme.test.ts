import { test, expect } from './fixtures.ts'

test.describe('Theme', () => {
	test('follows the system dark scheme by default', async ({ page }) => {
		await page.emulateMedia({ colorScheme: 'dark' })
		await page.goto('/')
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'system')
		const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
		expect(bg).toBe('rgb(15, 18, 23)')
	})

	test('Settings picks system, light or dark, and the choice survives a reload', async ({ page }) => {
		await page.emulateMedia({ colorScheme: 'light' })
		await page.goto('/settings')
		await page.waitForLoadState('networkidle')
		await expect(page.getByRole('radio', { name: 'System' })).toBeChecked()
		await page.getByRole('radio', { name: 'Light' }).click()
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
		await page.getByRole('radio', { name: 'Dark' }).click()
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

		await page.reload()
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
		await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked()
		const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
		expect(bg).toBe('rgb(15, 18, 23)')
	})
})
