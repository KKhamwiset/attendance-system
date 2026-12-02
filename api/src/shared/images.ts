import { HttpError } from './errors';

/**
 * The image type from the file's first bytes (PNG, JPEG or WebP), or null for anything else.
 * The browser-sent `file.type` is only a claim, so uploads are judged by their content.
 */
export function detectImageType(bytes: Uint8Array): 'image/png' | 'image/jpeg' | 'image/webp' | null {
	const startsWith = (signature: number[], offset = 0) => signature.every((byte, index) => bytes[offset + index] === byte);
	if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
		return 'image/png';
	}
	if (startsWith([0xff, 0xd8, 0xff])) {
		return 'image/jpeg';
	}
	// "RIFF" <4-byte size> "WEBP"
	if (startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8)) {
		return 'image/webp';
	}
	return null;
}

/** Read an uploaded image; rejects anything whose content is not PNG, JPEG or WebP. */
export async function readImageUpload(file: File) {
	const bytes = new Uint8Array(await file.arrayBuffer());
	const mimeType = detectImageType(bytes);
	if (!mimeType) {
		throw new HttpError(400, 'ไฟล์นี้ไม่ใช่รูปภาพ PNG, JPG หรือ WebP');
	}
	return { bytes, mimeType };
}
