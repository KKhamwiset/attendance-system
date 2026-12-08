import { t } from 'elysia';
import { DateSchema, StatusSchema } from '../../shared/schemas';

export const AttendanceModel = {
	listQuery: t.Object({
		date: DateSchema,
		classroomId: t.Optional(t.String())
	}),
	saveBody: t.Object({
		classroomId: t.String(),
		date: DateSchema,
		period: t.Integer({ minimum: 0, maximum: 20 }),
		subjectCode: t.String({ maxLength: 20 }),
		note: t.Optional(t.Nullable(t.String({ maxLength: 500 }))),
		records: t.Record(t.String(), StatusSchema)
	}),
	photoBody: t.Object({
		file: t.File({ maxSize: '2m' })
	})
};

export type SaveAttendanceInput = (typeof AttendanceModel.saveBody)['static'];
