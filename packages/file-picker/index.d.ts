// True where the app picks files itself, because its web view can't.
export function pickerAvailable(): boolean

// The file the user picked, or null if they backed out.
export function pickFile(types: string[]): Promise<{ name: string; data: Uint8Array } | null>
