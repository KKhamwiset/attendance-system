import { S3Client } from 'bun';
import { mkdir, unlink } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

const LOCAL_UPLOAD_ROOT = resolve(import.meta.dir, '../../.uploads');

let cachedClient: S3Client | null | undefined;

function getR2Client(): S3Client | null {
	if (cachedClient !== undefined) {
		return cachedClient;
	}
	const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
	const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
	const bucket = process.env.R2_BUCKET?.trim();
	const endpoint =
		process.env.R2_ENDPOINT?.trim() ||
		(process.env.R2_ACCOUNT_ID?.trim() ? `https://${process.env.R2_ACCOUNT_ID.trim()}.r2.cloudflarestorage.com` : '');

	if (accessKeyId && secretAccessKey && bucket && endpoint) {
		cachedClient = new S3Client({ accessKeyId, secretAccessKey, bucket, endpoint });
	} else {
		cachedClient = null;
	}
	return cachedClient;
}

function assertSafeKey(key: string) {
	if (!key || key.includes('..') || key.startsWith('/') || key.includes('\\')) {
		throw new Error(`Invalid object storage key: ${key}`);
	}
}

function resolveLocalPath(key: string) {
	assertSafeKey(key);
	const fullPath = resolve(LOCAL_UPLOAD_ROOT, join(...key.split('/')));
	if (!fullPath.startsWith(LOCAL_UPLOAD_ROOT)) {
		throw new Error(`Invalid local storage path for key: ${key}`);
	}
	return fullPath;
}

/** Store a binary object in Cloudflare R2 (or local .uploads/ in dev when R2 env vars are unset). */
export async function putObject(key: string, bytes: Uint8Array, contentType: string) {
	assertSafeKey(key);
	const client = getR2Client();
	if (client) {
		await client.write(key, bytes, { type: contentType });
		return;
	}
	const filePath = resolveLocalPath(key);
	await mkdir(dirname(filePath), { recursive: true });
	await Bun.write(filePath, bytes);
}

/** Fetch a binary object from Cloudflare R2 (or local .uploads/ fallback). Returns null if missing. */
export async function getObject(key: string): Promise<Uint8Array | null> {
	assertSafeKey(key);
	const client = getR2Client();
	if (client) {
		if (!(await client.exists(key))) {
			return null;
		}
		return new Uint8Array(await client.file(key).arrayBuffer());
	}
	const file = Bun.file(resolveLocalPath(key));
	if (!(await file.exists())) {
		return null;
	}
	return new Uint8Array(await file.arrayBuffer());
}

/** Best-effort delete of an object from Cloudflare R2 (or local .uploads/ fallback). */
export async function deleteObject(key: string) {
	assertSafeKey(key);
	const client = getR2Client();
	if (client) {
		await client.delete(key).catch(() => {});
		return;
	}
	await unlink(resolveLocalPath(key)).catch(() => {});
}
