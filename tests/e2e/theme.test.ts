import { test, expect } from '@playwright/test'

test.describe('Theme', () => {
	test('follows the system dark scheme by default', async ({ page }) => {
		await page.emulateMedia({ colorScheme: 'dark' })
		await page.goto('/')
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'system')
		const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
		expect(bg).toBe('rgb(15, 17, 21)')
	})

	test('toggle cycles system, light, dark and survives a reload', async ({ page }) => {
		await page.emulateMedia({ colorScheme: 'light' })
		await page.goto('/')
		const toggle = page.locator('.theme-toggle')
		await expect(toggle).toHaveAttribute('data-theme-choice', 'system')
		await toggle.click()
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
		await toggle.click()
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

		await page.reload()
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
		await expect(page.locator('.theme-toggle')).toHaveAttribute('data-theme-choice', 'dark')
		const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
		expect(bg).toBe('rgb(15, 17, 21)')
	})
})
