declare function pick(opts?: {
  types?: string[]
  poll?: number
}): Promise<{ name: string; data: Uint8Array } | null>

export = pick
