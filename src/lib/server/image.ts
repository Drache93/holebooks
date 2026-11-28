// The type of an image from its first bytes, for the kinds a web view shows:
// JPEG, PNG, WebP and GIF. Null for anything else, HEIC included, which
// Android's web view can't draw.
export function imageType(data: Uint8Array): string | null {
	if (starts(data, [0xff, 0xd8, 0xff])) return 'image/jpeg'
	if (starts(data, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png'
	if (starts(data, [0x47, 0x49, 0x46, 0x38])) return 'image/gif'
	if (starts(data, [0x52, 0x49, 0x46, 0x46]) && starts(data.subarray(8), [0x57, 0x45, 0x42, 0x50]))
		return 'image/webp'
	return null
}

function starts(data: Uint8Array, magic: number[]): boolean {
	return data.length >= magic.length && magic.every((b, i) => data[i] === b)
}
