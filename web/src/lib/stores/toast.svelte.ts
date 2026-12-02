import type { Toast } from '#lib/types.js';

class ToastStore {
	toasts = $state<Toast[]>([]);

	show(message: string, kind: Toast['kind'] = 'success') {
		const id = Date.now() + Math.random();
		this.toasts.push({ id, message, kind });
		setTimeout(() => (this.toasts = this.toasts.filter((toast) => toast.id !== id)), 3200);
	}

	/** Run an API action; toast success or the server's error message. Returns true on success. */
	async runAction(action: () => Promise<unknown>, successMessage: string) {
		try {
			await action();
			this.show(successMessage);
			return true;
		} catch (error) {
			this.show((error as Error).message, 'error');
			return false;
		}
	}
}

export const toastStore = new ToastStore();
