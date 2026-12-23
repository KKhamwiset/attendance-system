import axios, { type AxiosInstance } from 'axios';
import { prepareImage } from '#lib/utils/image.js';

/** Endpoints where a 401 means "wrong password/PIN", not "your saved token expired". */
const SIGN_IN_PATHS = ['/auth/login', '/auth/pin', '/auth/pin/change', '/auth/password/change', '/auth/student/password/change'];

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

function extractErrorMessage(data: unknown, status: number): string {
	if (typeof data === 'object' && data !== null && 'message' in data && typeof data.message === 'string' && data.message) {
		return data.message;
	}
	if (status > 0) {
		return `เกิดข้อผิดพลาด (${status})`;
	}
	return 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่อีกครั้ง';
}

class ApiClient {
	token = $state<string | null>(readSavedToken());
	/** Registered by AuthStore so an expired-token 401 clears `authStore.user` without circular imports. */
	onTokenCleared: (() => void) | null = null;
	readonly http: AxiosInstance;

	constructor() {
		this.http = axios.create({ baseURL: '/api' });

		this.http.interceptors.request.use((config) => {
			if (this.token) {
				config.headers.Authorization = `Bearer ${this.token}`;
			}
			return config;
		});

		this.http.interceptors.response.use(
			(response) => response,
			(error: unknown) => {
				if (axios.isCancel(error)) {
					return Promise.reject(error);
				}
				if (axios.isAxiosError(error)) {
					const status = error.response?.status ?? 0;
					const path = error.config?.url ?? '';
					// A wrong password/PIN is a 401 too — only other 401s mean the saved token is no longer valid.
					if (status === 401 && this.token && !SIGN_IN_PATHS.includes(path)) {
						this.setToken(null);
					}
					return Promise.reject(new ApiError(status, extractErrorMessage(error.response?.data, status)));
				}
				return Promise.reject(error);
			}
		);
	}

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
		const response = await this.http.request<T>({
			url: path,
			method: options.method ?? 'GET',
			data: options.body
		});
		return response.data;
	}

	/** An image, resized in the browser first. */
	async uploadFile<T>(path: string, file: File, maxSide?: number): Promise<T> {
		return this.putFile<T>(path, await prepareImage(file, maxSide));
	}

	/** An image (resized like other uploads) POSTed as the multipart field "file", for endpoints that read it and answer. */
	async postImage<T>(path: string, file: File, maxSide?: number): Promise<T> {
		const formData = new FormData();
		formData.append('file', await prepareImage(file, maxSide));
		const response = await this.http.post<T>(path, formData);
		return response.data;
	}

	/** Any file as is, as the multipart field "file". */
	async putFile<T>(path: string, file: File): Promise<T> {
		const formData = new FormData();
		formData.append('file', file);
		const response = await this.http.put<T>(path, formData);
		return response.data;
	}

	async fetchBlob(url: string, signal?: AbortSignal): Promise<Blob> {
		const isApiPath = url.startsWith('/api/');
		const response = await this.http.get<Blob>(isApiPath ? url.slice(4) : url, {
			baseURL: isApiPath ? '/api' : '',
			responseType: 'blob',
			signal
		});
		return response.data;
	}
}

export const apiClient = new ApiClient();
