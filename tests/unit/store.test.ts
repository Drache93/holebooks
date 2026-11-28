import { test, expect, beforeAll, afterAll } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { cases, type Assert } from '../store/contract.ts'
import { opener } from '../store/open.ts'

let root: string

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'holebooks-store-'))
})

afterAll(async () => {
	await rm(root, { recursive: true, force: true })
})

const assert: Assert = {
	equal: (actual, expected, message) => expect(actual, message).toBe(expected),
	deepEqual: (actual, expected, message) => expect(actual, message).toStrictEqual(expected),
	ok: (value, message) => expect(value, message).toBeTruthy()
}

for (const [name, run] of Object.entries(cases)) {
	test(`store: ${name}`, () => run(assert, opener(root)))
}
