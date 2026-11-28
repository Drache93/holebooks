// True where the app picks files itself, because its web view can't. The
// camera is there too.
export function pickerAvailable(): boolean

// The file the user picked, or null if they backed out.
export function pickFile(types: string[]): Promise<{ name: string; data: Uint8Array } | null>

// A photo taken with the camera app, as a JPEG, or null if they backed out.
export function takePhoto(): Promise<{ name: string; data: Uint8Array } | null>
