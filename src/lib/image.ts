// A photo made small enough to keep as a cover: at most `max` pixels on its
// long side, as a JPEG. A phone's photo is several megabytes, and every device
// the library syncs to keeps a copy. One already small enough is left as it
// is, and one the browser can't read goes as it is, for the app to say why.
export async function coverImage(photo: Blob, max = 1200): Promise<Blob> {
	let bitmap: ImageBitmap
	try {
		bitmap = await createImageBitmap(photo)
	} catch {
		return photo
	}
	const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
	if (scale === 1 && photo.size <= 500_000) return photo

	const canvas = document.createElement('canvas')
	canvas.width = Math.round(bitmap.width * scale)
	canvas.height = Math.round(bitmap.height * scale)
	canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
	bitmap.close()
	const small = await new Promise<Blob | null>((resolve) =>
		canvas.toBlob(resolve, 'image/jpeg', 0.85)
	)
	return small ?? photo
}
