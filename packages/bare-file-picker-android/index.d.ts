declare function pick(opts?: {
  types?: string[]
  poll?: number
}): Promise<{ name: string; data: Uint8Array } | null>

declare namespace pick {
  function capture(opts?: { poll?: number }): Promise<{ name: string; data: Uint8Array } | null>
  function save(
    name: string,
    data: Uint8Array,
    opts?: { type?: string; poll?: number }
  ): Promise<{ name: string } | null>
  function folder(opts?: { poll?: number }): Promise<string | null>
}

export = pick
