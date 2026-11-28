// Ambient stubs for Holepunch / Bare packages that ship no TypeScript types.
// This file must NOT have import/export so it stays ambient (global scope).

declare module 'bare-storage' {
	const storage: { persistent(): string; ephemeral(): string }
	export = storage
}

declare module 'ready-resource' {
	abstract class ReadyResource {
		ready(): Promise<void>
		close(): Promise<void>
		readonly closing: Promise<void> | null
		emit(event: string, ...args: any[]): boolean
		on(event: string, listener: (...args: any[]) => void): this
		off(event: string, listener: (...args: any[]) => void): this
		protected abstract _open(): Promise<void>
		protected abstract _close(): Promise<void>
	}
	export = ReadyResource
}

declare module 'corestore' {
	class Corestore {
		constructor(path: string)
		ready(): Promise<void>
		close(): Promise<void>
		get(opts: object): any
		namespace(name: string): Corestore
		session(): Corestore
		replicate(stream: unknown): unknown
	}
	export = Corestore
}

declare module 'hyperswarm' {
	class Hyperswarm {
		constructor(opts?: object)
		connections: Set<any>
		on(event: 'connection', listener: (conn: any) => void): this
		join(topic: Uint8Array): { flushed(): Promise<void> }
		leave(topic: Uint8Array): Promise<void>
		destroy(): Promise<void>
	}
	export = Hyperswarm
}

declare module 'blind-pairing' {
	class BlindPairing {
		constructor(swarm: unknown, opts?: { poll?: number })
		static createInvite(
			key: Uint8Array,
			opts?: { seed?: Uint8Array; data?: Uint8Array }
		): { invite: Uint8Array; publicKey: Uint8Array; discoveryKey: Uint8Array; additional: unknown }
		addMember(opts: { discoveryKey: Uint8Array; onadd: (candidate: any) => unknown }): any
		addCandidate(opts: { invite: Uint8Array; userData: Uint8Array; onadd: (result: any) => unknown }): any
		close(): Promise<void>
	}
	export = BlindPairing
}

declare module 'protomux-wakeup' {
	class Wakeup {
		addStream(stream: unknown): void
		destroy(): void
	}
	export = Wakeup
}

declare module 'hypercore-crypto' {
	const crypto: {
		randomBytes(n: number): Uint8Array
		hash(data: Uint8Array): Uint8Array
	}
	export = crypto
}

declare module 'hyperdht/testnet.js' {
	function createTestnet(
		size?: number,
		opts?: { host?: string }
	): Promise<{ bootstrap: unknown[]; createNode(): unknown; destroy(): Promise<void> }>
	export = createTestnet
}

declare module 'hyperbee2' {
	class Hyperbee {
		constructor(store: unknown, opts: { name: string })
	}
	export = Hyperbee
}

declare module 'hyperdb' {
	interface HyperDBInstance {
		ready(): Promise<void>
		close(): Promise<void>
		flush(): Promise<void>
		insert(collection: string, record: object): Promise<void>
		update(collection: string, patch: object): Promise<void>
		delete(collection: string, key: object): Promise<void>
		get(
			collection: string,
			key: Record<string, unknown>
		): Promise<Record<string, unknown> | null>
		find(
			collection: string,
			bounds: {
				gte?: Record<string, unknown>
				lte?: Record<string, unknown>
				gt?: Record<string, unknown>
				lt?: Record<string, unknown>
				reverse?: boolean
				limit?: number
			}
		): AsyncIterable<Record<string, unknown>> & {
			toArray(): Promise<Record<string, unknown>[]>
		}
	}

	const HyperDB: {
		bee2(bee: unknown, def: unknown): HyperDBInstance
	}
	export = HyperDB
}

declare module 'localdrive' {
	export default class Localdrive {
		constructor(root: string, opts?: object)
		get(key: string): Promise<Uint8Array | null>
		put(key: string, data: Uint8Array): Promise<void>
		list(folder?: string, opts?: object): AsyncIterable<{ key: string }>
		close(): Promise<void>
	}
}
