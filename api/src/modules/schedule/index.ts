import { Elysia } from 'elysia';
import { auth } from '../../shared/auth';
import { ScheduleService } from './service';

// Public: teacher names (login picker) + classrooms + timetable slots.
export const scheduleController = new Elysia({ prefix: '/schedule' })
	.use(auth)
	.get('/', ({ user }) => ScheduleService.getSchedule(user?.role === 'ADMIN'));
