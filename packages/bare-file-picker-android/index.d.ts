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
  function folder(opts?: { poll?: number }): Promise<{ uri: string; name: string | null } | null>
  const docs: {
    write(tree: string, path: string, data: Uint8Array, opts?: { poll?: number }): Promise<void>
    delete(tree: string, path: string, opts?: { poll?: number }): Promise<void>
    list(tree: string, path: string, opts?: { poll?: number }): Promise<string[]>
    read(tree: string, path: string, opts?: { poll?: number }): Promise<Uint8Array | null>
  }
}

export = pick
