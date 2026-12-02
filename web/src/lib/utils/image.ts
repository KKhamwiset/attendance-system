/** Largest photo a person may pick; it is shrunk before upload, so this only guards the browser's memory. */
const MAX_IMAGE_PICK_BYTES = 15 * 1024 * 1024;

/**
 * Any image the browser can open (a 12 MB phone photo included) -> at most `maxSide` px on its long side, as WebP
 * (PNG where the browser can't write WebP). Avatars and the logo never show above 512px; the API takes at most 2 MB.
 */
export async function prepareImage(file: File, maxSide = 512): Promise<File> {
	if (file.size > MAX_IMAGE_PICK_BYTES) {
		throw new Error('ไฟล์รูปต้องไม่เกิน 15 MB');
	}
	const bitmap = await createImageBitmap(file).catch(() => {
		throw new Error('เปิดไฟล์นี้เป็นรูปภาพไม่ได้ — ลองใช้ไฟล์ JPG, PNG หรือ WebP');
	});
	const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.round(bitmap.width * scale));
	canvas.height = Math.max(1, Math.round(bitmap.height * scale));
	canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
	bitmap.close();
	const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.85));
	if (!blob) {
		throw new Error('ย่อรูปไม่สำเร็จ — ลองไฟล์อื่น');
	}
	return new File([blob], `image.${blob.type.split('/')[1]}`, { type: blob.type });
}
