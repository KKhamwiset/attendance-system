import { Elysia } from 'elysia';
import { auth, requireAdmin } from '../../shared/auth';
import { CalendarModel } from './model';
import { CalendarService } from './service';

// Academic terms, school holidays, and end-of-year promotion.
export const calendarController = new Elysia({ prefix: '/calendar' })
	.use(auth)
	.get('/', () => CalendarService.getPublicCalendar())
	.post(
		'/terms',
		({ user, body }) => {
			const admin = requireAdmin(user);
			return CalendarService.createTerm(admin, body);
		},
		{ body: CalendarModel.createTermBody }
	)
	.patch(
		'/terms/:id',
		({ user, params, body }) => {
			const admin = requireAdmin(user);
			return CalendarService.updateTerm(admin, params.id, body);
		},
		{ body: CalendarModel.updateTermBody }
	)
	.delete('/terms/:id', ({ user, params }) => {
		const admin = requireAdmin(user);
		return CalendarService.removeTerm(admin, params.id);
	})
	.post(
		'/holidays',
		({ user, body }) => {
			const admin = requireAdmin(user);
			return CalendarService.createHoliday(admin, body);
		},
		{ body: CalendarModel.createHolidayBody }
	)
	.delete('/holidays/:id', ({ user, params }) => {
		const admin = requireAdmin(user);
		return CalendarService.removeHoliday(admin, params.id);
	})
	.get('/promote/preview', ({ user }) => {
		requireAdmin(user);
		return CalendarService.previewPromotion();
	})
	.post(
		'/promote',
		({ user, body }) => {
			const admin = requireAdmin(user);
			return CalendarService.runPromotion(admin, body);
		},
		{ body: CalendarModel.promoteBody }
	);
