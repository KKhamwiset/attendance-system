import { t } from 'elysia';

export const AuthModel = {
	loginBody: t.Object({
		email: t.String(),
		password: t.String()
	}),
	changePasswordBody: t.Object({
		currentPassword: t.String({ maxLength: 200 }),
		newPassword: t.String({ maxLength: 200 })
	}),
	pinLoginBody: t.Object({
		teacherId: t.String(),
		pin: t.String({ maxLength: 12 })
	}),
	changePinBody: t.Object({
		currentPin: t.String({ maxLength: 12 }),
		newPin: t.String({ maxLength: 12 })
	})
};
