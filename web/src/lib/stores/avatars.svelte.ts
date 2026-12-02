import type { AvatarRole } from '#lib/types.js';

class AvatarStore {
	private initialVersion = 1;
	private versions = $state<Record<string, number>>({});

	private toKind(role: AvatarRole) {
		return role === 'ADMIN' ? 'admin' : role === 'TEACHER' ? 'teacher' : 'student';
	}

	getUrl(role: AvatarRole, id: string | null | undefined, hasAvatar?: boolean) {
		if (!id || !hasAvatar) {
			return null;
		}
		const kind = this.toKind(role);
		const version = this.versions[`${kind}:${id}`] ?? this.initialVersion;
		return `/api/profile/avatar/${kind}/${id}?v=${version}`;
	}

	bump(role: AvatarRole, id: string) {
		this.versions[`${this.toKind(role)}:${id}`] = Date.now();
	}
}

export const avatarStore = new AvatarStore();
