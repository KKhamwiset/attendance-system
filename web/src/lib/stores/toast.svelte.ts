import type { Toast, ToastAction, ToastKind } from '#lib/types.js';

interface ToastOptions {
	description?: string;
	duration?: number;
	action?: ToastAction;
}

interface TimerState {
	timer: ReturnType<typeof setTimeout>;
	remaining: number;
	startedAt: number;
}

const DEFAULT_DURATION_MS = 3800;
/** Errors stay until closed: some are many lines long (an import's row list) and must be readable at any pace. */
const ERROR_DURATION_MS = Infinity;

class ToastStore {
	toasts = $state<Toast[]>([]);
	private timers = new Map<number, TimerState>();
	private busyCount = $state(0);
	busyLabel = $state('กำลังบันทึกข้อมูล...');

	get isBusy() {
		return this.busyCount > 0;
	}

	private scheduleDismiss(id: number, delayMs: number) {
		if (!Number.isFinite(delayMs)) {
			return;
		}
		const timer = setTimeout(() => {
			this.dismiss(id);
		}, delayMs);
		this.timers.set(id, { timer, remaining: delayMs, startedAt: Date.now() });
	}

	show(message: string, kind: ToastKind = 'success', options: ToastOptions = {}) {
		const id = Date.now() + Math.random();
		const duration = options.duration ?? (kind === 'error' ? ERROR_DURATION_MS : DEFAULT_DURATION_MS);

		let title = message;
		let description = options.description;
		if (!description && message.includes('\n')) {
			const [firstLine, ...restLines] = message.split('\n');
			title = firstLine ?? message;
			description = restLines.join('\n').trim() || undefined;
		} else if (!description && kind === 'error' && message.length > 56) {
			title = 'เกิดข้อผิดพลาด';
			description = message;
		}

		this.toasts.push({ id, title, description, kind, duration, action: options.action });
		this.scheduleDismiss(id, duration);
		return id;
	}

	dismiss(id: number) {
		const existing = this.timers.get(id);
		if (existing) {
			clearTimeout(existing.timer);
			this.timers.delete(id);
		}
		this.toasts = this.toasts.filter((toast) => toast.id !== id);
	}

	pause(id: number) {
		const existing = this.timers.get(id);
		if (!existing) {
			return;
		}
		clearTimeout(existing.timer);
		const elapsed = Date.now() - existing.startedAt;
		existing.remaining = Math.max(250, existing.remaining - elapsed);
	}

	resume(id: number) {
		const existing = this.timers.get(id);
		if (!existing) {
			return;
		}
		this.scheduleDismiss(id, existing.remaining);
	}

	/** Block UI interactions with a loading overlay while a mutating request is in flight. */
	async withBusy<T>(action: () => Promise<T>, label = 'กำลังบันทึกข้อมูล...'): Promise<T> {
		this.busyLabel = label;
		this.busyCount++;
		try {
			return await action();
		} finally {
			this.busyCount = Math.max(0, this.busyCount - 1);
		}
	}

	/** Run an API action with a busy lock; toast success or the server's error message. Returns true on success. */
	async runAction(action: () => Promise<unknown>, successMessage: string, loadingLabel = 'กำลังบันทึกข้อมูล...') {
		if (this.isBusy) {
			return false;
		}
		try {
			await this.withBusy(action, loadingLabel);
			this.show(successMessage);
			return true;
		} catch (error) {
			this.show((error as Error).message, 'error');
			return false;
		}
	}
}

export const toastStore = new ToastStore();
