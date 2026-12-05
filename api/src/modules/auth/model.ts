import { t } from 'elysia';

export const AuthModel = {
	loginBody: t.Object({
		email: t.String({ maxLength: 254 }),
		password: t.String({ maxLength: 200 })
	}),
	changePasswordBody: t.Object({
		currentPassword: t.String({ maxLength: 200 }),
		newPassword: t.String({ maxLength: 200 })
	}),
	pinLoginBody: t.Object({
		teacherId: t.String({ maxLength: 40 }),
		pin: t.String({ maxLength: 12 })
	}),
	studentLoginBody: t.Object({
		code: t.String({ maxLength: 30 }),
		password: t.String({ maxLength: 40 })
	}),
	changePinBody: t.Object({
		currentPin: t.String({ maxLength: 12 }),
		newPin: t.String({ maxLength: 12 })
	})
};
