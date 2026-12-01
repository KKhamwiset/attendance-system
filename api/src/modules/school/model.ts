import { t } from 'elysia';

export const SchoolModel = {
	updateBody: t.Object({
		name: t.String({ minLength: 1, maxLength: 200 })
	}),
	uploadLogoBody: t.Object({
		file: t.File({ maxSize: '2m' })
	})
};
