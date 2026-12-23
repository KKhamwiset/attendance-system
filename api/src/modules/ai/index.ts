import { Elysia } from 'elysia';
import { auth } from '../../shared/auth';
import { AiModel } from './model';
import { AiService } from './service';

export const aiController = new Elysia({ prefix: '/ai' })
	.use(auth)
	.get('/status', ({ user }) => AiService.status(user))
	.post('/brief', ({ user }) => AiService.brief(user))
	.post('/ask', ({ user, body }) => AiService.ask(user, body.question), { body: AiModel.askBody })
	.post('/document-summary', ({ user, body }) => AiService.summarizeDocument(user, body.text), { body: AiModel.documentBody })
	.post('/lesson-plan', ({ user, body }) => AiService.lessonPlan(user, body), { body: AiModel.lessonPlanBody })
	.post('/exam', ({ user, body }) => AiService.exam(user, body), { body: AiModel.examBody })
	.post('/support-plan', ({ user, body }) => AiService.supportPlan(user, body.studentId), { body: AiModel.supportPlanBody })
	.post('/read-medical-certificate', ({ user, body }) => AiService.readMedicalCertificate(user, body.file), { body: AiModel.imageBody })
	.post('/read-receipt', ({ user, body }) => AiService.readReceipt(user, body.file), { body: AiModel.imageBody });
