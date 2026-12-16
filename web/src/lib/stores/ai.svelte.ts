import { apiClient } from './api.svelte.js';

/** Whether the server has an AI key. AI buttons hide themselves when it does not. */
class AiStore {
	enabled = $state(false);
	loaded = $state(false);
	#loading: Promise<void> | null = null;

	load() {
		if (!this.#loading) {
			this.#loading = apiClient
				.request<{ enabled: boolean }>('/ai/status')
				.then((status) => {
					this.enabled = status.enabled;
				})
				.catch(() => {
					this.enabled = false;
				})
				.finally(() => {
					this.loaded = true;
				});
		}
		return this.#loading;
	}

	/** Ask an AI endpoint that answers `{ text }`. */
	async text(path: string, body: unknown = {}) {
		const result = await apiClient.request<{ text: string }>(path, { method: 'POST', body });
		return result.text;
	}
}

export const aiStore = new AiStore();
