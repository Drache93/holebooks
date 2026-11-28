// The library changing while a page is open, as when another device edits it:
// the page shows it without a reload, but never while the user is typing.
import { test, expect, addBook, openBook, title } from './fixtures.ts'

test('a book added elsewhere shows on an open shelf without a reload', async ({ page }) => {
	await page.goto('/')
	const name = title('From elsewhere')
	await expect(page.getByText(name)).toHaveCount(0)
	// Added by another client, not through this page.
	await addBook(page.request, { title: name, status: 'planned' })
	await expect(page.getByText(name).first()).toBeVisible({ timeout: 10_000 })
})

test('a change elsewhere doesn’t undo a note being typed', async ({ page }) => {
	await openBook(page, { title: title('Typing') })
	const notes = page.locator(".notes-ta")
	await notes.click()
	await notes.fill('Half a thought')
	await addBook(page.request, { title: title('Meanwhile') })
	// Longer than a pushed change takes to arrive.
	await page.waitForTimeout(3500)
	await expect(notes).toHaveValue('Half a thought')
})
