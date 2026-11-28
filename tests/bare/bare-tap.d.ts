// The part of bare-tap these tests use; it ships no types.
declare module 'bare-tap' {
	interface Test {
		ok(value: unknown, message?: string): void
		strictEqual(actual: unknown, expected: unknown, message?: string): void
		deepStrictEqual(actual: unknown, expected: unknown, message?: string): void
	}
	const tap: { test(name: string, fn: (t: Test) => unknown): void }
	export default tap
}
