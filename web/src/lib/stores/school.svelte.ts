import type { SchoolInfo } from '#lib/types.js';
import { apiClient } from './api.svelte.js';

class SchoolStore {
	/** School name and which school images exist, loaded for everyone (public). */
	info = $state<SchoolInfo>({ name: 'โรงเรียนตัวอย่างวิทยา', hasLogo: false, hasBackground: false });
	/** Bumped after an upload; a fixed start value lets the browser cache the school images between visits. */
	private imageVersion = $state(1);

	get logoUrl() {
		return this.info.hasLogo ? `/api/school/logo?v=${this.imageVersion}` : null;
	}

	get backgroundUrl() {
		return this.info.hasBackground ? `/api/school/background?v=${this.imageVersion}` : null;
	}

	async load() {
		this.info = await apiClient.request<SchoolInfo>('/school');
	}

	async updateName(name: string) {
		this.info = await apiClient.request<SchoolInfo>('/school', { method: 'PUT', body: { name } });
	}

	/** The background fills the landing page, so it keeps full-HD width; the logo is small. */
	async uploadImage(kind: 'logo' | 'background', file: File) {
		await apiClient.uploadFile(`/school/${kind}`, file, kind === 'background' ? 1920 : undefined);
		this.info = { ...this.info, [kind === 'logo' ? 'hasLogo' : 'hasBackground']: true };
		this.imageVersion = Date.now();
	}

	async removeImage(kind: 'logo' | 'background') {
		await apiClient.request(`/school/${kind}`, { method: 'DELETE' });
		this.info = { ...this.info, [kind === 'logo' ? 'hasLogo' : 'hasBackground']: false };
		this.imageVersion = Date.now();
	}
}

export const schoolStore = new SchoolStore();
