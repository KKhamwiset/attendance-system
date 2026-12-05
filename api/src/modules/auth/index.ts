import { Elysia } from 'elysia';
import { auth, requireAdmin, requireSignedIn, requireTeacher, getClientIp } from '../../shared/auth';
import { AuthModel } from './model';
import { AuthService } from './service';

export const authController = new Elysia({ prefix: '/auth' })
	.use(auth)
	// Admin: email + password (7-day token).
	.post(
		'/login',
		async ({ body, jwt, headers, server, request }) => {
			const ip = getClientIp(headers, server?.requestIP(request)?.address);
			const payload = await AuthService.authenticateAdmin(body.email, body.password, ip);
			return { token: await jwt.sign(payload) };
		},
		{ body: AuthModel.loginBody }
	)
	// Admin changes own password; every other admin session is signed out, this one gets a fresh token.
	.post(
		'/password/change',
		async ({ user, body, jwt }) => {
			const signedInAdmin = requireAdmin(user);
			const payload = await AuthService.changeAdminPassword(signedInAdmin.id, body.currentPassword, body.newPassword);
			return { token: await jwt.sign(payload) };
		},
		{ body: AuthModel.changePasswordBody }
	)
	// Teacher: pick name + 4-digit PIN; the device then stays signed in for about a term.
	.post(
		'/pin',
		async ({ body, jwt, headers, server, request }) => {
			const ip = getClientIp(headers, server?.requestIP(request)?.address);
			const payload = await AuthService.authenticateTeacherPin(body.teacherId, body.pin, ip);
			return { token: await jwt.sign(payload) };
		},
		{ body: AuthModel.pinLoginBody }
	)
	// Student: student code + password (student code followed by เลขที่); the device then stays signed in for about a term.
	.post(
		'/student',
		async ({ body, jwt, headers, server, request }) => {
			const ip = getClientIp(headers, server?.requestIP(request)?.address);
			const payload = await AuthService.authenticateStudent(body.code, body.password, ip);
			return { token: await jwt.sign(payload) };
		},
		{ body: AuthModel.studentLoginBody }
	)
	// Teacher changes their own PIN; other devices are signed out, this one gets a fresh token.
	.post(
		'/pin/change',
		async ({ user, body, jwt }) => {
			const signedInTeacher = requireTeacher(user);
			const payload = await AuthService.changeTeacherPin(signedInTeacher.teacherId, body.currentPin, body.newPin);
			return { token: await jwt.sign(payload) };
		},
		{ body: AuthModel.changePinBody }
	)
	.get('/me', ({ user }) => requireSignedIn(user));
