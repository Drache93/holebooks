declare function pick(opts?: {
  types?: string[]
  poll?: number
}): Promise<{ name: string; data: Uint8Array } | null>

declare namespace pick {
  function capture(opts?: { poll?: number }): Promise<{ name: string; data: Uint8Array } | null>
}

export = pick
