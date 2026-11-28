import { test, expect } from 'vitest'
import { parseTheme } from '../../src/lib/theme.ts'

test('only light and dark are kept; anything else follows the system', () => {
	expect(parseTheme('light')).toBe('light')
	expect(parseTheme('dark')).toBe('dark')
	for (const v of [undefined, '', 'system', 'DARK', 'blue']) expect(parseTheme(v)).toBe('system')
})
