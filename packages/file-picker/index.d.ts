// True where the app picks files itself, because its web view can't. The
// camera is there too.
export function pickerAvailable(): boolean

// The file the user picked, or null if they backed out.
export function pickFile(types: string[]): Promise<{ name: string; data: Uint8Array } | null>

// A photo taken with the camera app, as a JPEG, or null if they backed out.
export function takePhoto(): Promise<{ name: string; data: Uint8Array } | null>

// The system's save screen for a new file: the name it was saved as, or null
// if they backed out.
export function saveFile(name: string, type: string, data: Uint8Array): Promise<{ name: string } | null>

// A folder chosen, as its tree URI, what to call it, and the path it maps to
// (null if it doesn't), or null if they backed out.
export function pickFolder(): Promise<{ uri: string; name: string | null; path: string | null } | null>

// Files in a folder chosen with pickFolder(), by its tree URI: the phone's
// storage, or a cloud app such as Google Drive or Proton Drive that offers
// folders. Paths are relative to the folder. Null where there are no tree URIs.
export interface Docs {
	write(tree: string, path: string, data: Uint8Array): Promise<void>
	delete(tree: string, path: string): Promise<void>
	list(tree: string, path: string): Promise<string[]>
	read(tree: string, path: string): Promise<Uint8Array | null>
}
export const docs: Docs | null
