import { Elysia } from 'elysia';
import { auth } from '../../shared/auth';
import { DashboardService } from './service';

export const dashboardController = new Elysia({ prefix: '/dashboard' }).use(auth).get('/overview', ({ user }) => DashboardService.overview(user));
