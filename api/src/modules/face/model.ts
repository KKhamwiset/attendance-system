import { t } from 'elysia';
import { DateSchema } from '../../shared/schemas';

/** SFace (OpenCV Zoo) embedding, scaled to length 1 in the browser: 128 numbers within -1..1. */
export const FACE_DESCRIPTOR_LENGTH = 128;
/**
 * The face model the web app uses now (web/src/lib/utils/face.ts FACE_MODEL). Embeddings from different models cannot be
 * compared, so enrollments made with another model are ignored at the gate and shown as "retake" until redone.
 */
export const CURRENT_FACE_MODEL = 'sface-2021dec';
const ModelSchema = t.Literal(CURRENT_FACE_MODEL, { error: 'แอปเป็นเวอร์ชันเก่า — รีเฟรชหน้าแล้วลองใหม่' });
export const MAX_ENROLL_PHOTOS = 10;

const DescriptorSchema = t.Array(t.Number({ minimum: -1.01, maximum: 1.01 }), {
	minItems: FACE_DESCRIPTOR_LENGTH,
	maxItems: FACE_DESCRIPTOR_LENGTH
});

export const FaceModel = {
	enrollBody: t.Object({
		model: ModelSchema,
		descriptors: t.Array(DescriptorSchema, { minItems: 1, maxItems: MAX_ENROLL_PHOTOS }),
		/** The teacher confirms the student (and a parent, for minors) agreed to face check-in. */
		consent: t.Literal(true, { error: 'กรุณายืนยันว่าได้รับความยินยอมแล้ว' })
	}),
	scanBody: t.Object({
		model: ModelSchema,
		descriptor: DescriptorSchema
	}),
	listQuery: t.Object({
		classroomId: t.Optional(t.String({ minLength: 1, maxLength: 64 })),
		date: t.Optional(DateSchema)
	}),
	enrollmentsQuery: t.Object({
		classroomId: t.String({ minLength: 1, maxLength: 64 })
	})
};

export type EnrollFaceInput = (typeof FaceModel.enrollBody)['static'];
export type ListCheckInsQuery = (typeof FaceModel.listQuery)['static'];
