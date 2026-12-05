import { t } from 'elysia';

export const ProfileModel = {
	updateBody: t.Object({
		name: t.String({ minLength: 1, maxLength: 100 })
	}),
	updateNicknameBody: t.Object({
		nickname: t.String({ maxLength: 30 })
	}),
	uploadAvatarBody: t.Object({
		file: t.File({ maxSize: '2m' })
	})
};
