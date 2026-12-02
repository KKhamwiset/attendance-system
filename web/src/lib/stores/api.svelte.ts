import { prepareImage } from '#lib/utils/image.js';

/** Endpoints where a 401 means "wrong password/PIN", not "your saved token expired". */
const SIGN_IN_PATHS = ['/auth/login', '/auth/pin', '/auth/pin/change', '/auth/password/change'];

export class ApiError extends Error {
	constructor(
		public status: number,
		message: string
	) {
		super(message);
	}
}

function readSavedToken() {
	try {
		return globalThis.localStorage?.getItem('token') ?? null;
	} catch {
		return null;
	}
}

class ApiClient {
	token = $state<string | null>(readSavedToken());
	/** Registered by AuthStore so an expired-token 401 clears `authStore.user` without circular imports. */
	onTokenCleared: (() => void) | null = null;

	setToken(token: string | null) {
		this.token = token;
		try {
			if (token) {
				localStorage.setItem('token', token);
			} else {
				localStorage.removeItem('token');
			}
		} catch {}
		if (!token) {
			this.onTokenCleared?.();
		}
	}

	async request<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
		const response = await fetch(`/api${path}`, {
			method: options.method ?? 'GET',
			headers: {
				...(options.body !== undefined && { 'content-type': 'application/json' }),
				...(this.token && { authorization: `Bearer ${this.token}` })
			},
			body: options.body !== undefined ? JSON.stringify(options.body) : undefined
		});
		const data = response.headers.get('content-type')?.includes('json') ? await response.json() : await response.text();
		if (!response.ok) {
			// A wrong password/PIN is a 401 too — only other 401s mean the saved token is no longer valid.
			if (response.status === 401 && this.token && !SIGN_IN_PATHS.includes(path)) {
				this.setToken(null);
			}
			const message = typeof data === 'object' && data?.message ? data.message : `เกิดข้อผิดพลาด (${response.status})`;
			throw new ApiError(response.status, message);
		}
		return data as T;
	}

	async uploadFile<T>(path: string, file: File, maxSide?: number): Promise<T> {
		const formData = new FormData();
		formData.append('file', await prepareImage(file, maxSide));
		const response = await fetch(`/api${path}`, {
			method: 'PUT',
			headers: { ...(this.token && { authorization: `Bearer ${this.token}` }) },
			body: formData
		});
		const data = response.headers.get('content-type')?.includes('json') ? await response.json() : await response.text();
		if (!response.ok) {
			if (response.status === 401 && this.token) {
				this.setToken(null);
			}
			const message = typeof data === 'object' && data?.message ? data.message : `เกิดข้อผิดพลาด (${response.status})`;
			throw new ApiError(response.status, message);
		}
		return data as T;
	}
}

export const apiClient = new ApiClient();
