import { prisma } from '../../shared/db';
import {
	ADMIN_TOKEN_EXPIRY,
	TEACHER_TOKEN_EXPIRY,
	STUDENT_TOKEN_EXPIRY,
	studentCredential,
	studentIpKey,
	PIN_PATTERN,
	PIN_FORMAT_MESSAGE,
	HttpError,
	assertIpAllowed,
	recordFailedSignIn,
	verifyTeacherPin,
	createTokenClaims
} from '../../shared/auth';

export abstract class AuthService {
	static async authenticateAdmin(email: string, password: string, ip: string) {
		assertIpAllowed(ip);
		const admin = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
		if (!admin || admin.role !== 'ADMIN' || !(await Bun.password.verify(password, admin.passwordHash))) {
			recordFailedSignIn(ip);
			throw new HttpError(401, 'อีเมลหรือรหัสผ่านไม่ถูกต้อง');
		}
		return { ...createTokenClaims('admin', admin.id, admin.passwordHash), exp: ADMIN_TOKEN_EXPIRY };
	}

	static async changeAdminPassword(adminId: string, currentPassword: string, newPassword: string) {
		if (newPassword.length < 8) {
			throw new HttpError(400, 'รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร');
		}
		const admin = await prisma.user.findUniqueOrThrow({ where: { id: adminId } });
		if (!(await Bun.password.verify(currentPassword, admin.passwordHash))) {
			throw new HttpError(401, 'รหัสผ่านเดิมไม่ถูกต้อง');
		}
		if (await Bun.password.verify(newPassword, admin.passwordHash)) {
			throw new HttpError(400, 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสเดิม');
		}
		const updatedAdmin = await prisma.user.update({
			where: { id: admin.id },
			data: { passwordHash: await Bun.password.hash(newPassword) }
		});
		// New password hash -> new signature: older admin tokens stop matching; this device gets a fresh token.
		return { ...createTokenClaims('admin', updatedAdmin.id, updatedAdmin.passwordHash), exp: ADMIN_TOKEN_EXPIRY };
	}

	static async authenticateTeacherPin(teacherId: string, pin: string, ip: string) {
		assertIpAllowed(ip);
		try {
			const teacher = await verifyTeacherPin(teacherId, pin);
			return { ...createTokenClaims('teacher', teacher.id, teacher.pinHash!), exp: TEACHER_TOKEN_EXPIRY };
		} catch (error) {
			recordFailedSignIn(ip);
			throw error;
		}
	}

	/** Student: student code, and as password the student code followed by เลขที่ (64001 + เลขที่ 5 -> "640015" or "6400105"). */
	static async authenticateStudent(code: string, password: string, ip: string) {
		const ipKey = studentIpKey(ip);
		assertIpAllowed(ipKey);
		const student = await prisma.student.findUnique({ where: { code: code.trim() }, select: { id: true, code: true, number: true } });
		// เลขที่ 1–9 may be typed with or without a leading zero
		const isValid = !!student && [`${student.code}${student.number}`, `${student.code}${String(student.number).padStart(2, '0')}`].includes(password.trim());
		if (!student || !isValid) {
			recordFailedSignIn(ipKey);
			throw new HttpError(401, 'รหัสนักเรียนหรือรหัสผ่านไม่ถูกต้อง');
		}
		return { ...createTokenClaims('student', student.id, studentCredential(student)), exp: STUDENT_TOKEN_EXPIRY };
	}

	static async changeTeacherPin(teacherId: string, currentPin: string, newPin: string) {
		if (!PIN_PATTERN.test(newPin)) {
			throw new HttpError(400, PIN_FORMAT_MESSAGE);
		}
		await verifyTeacherPin(teacherId, currentPin);
		const teacher = await prisma.teacher.update({
			where: { id: teacherId },
			data: { pinHash: await Bun.password.hash(newPin) }
		});
		// New PIN hash -> new signature: other devices' tokens stop matching; this device gets a fresh token.
		return { ...createTokenClaims('teacher', teacher.id, teacher.pinHash!), exp: TEACHER_TOKEN_EXPIRY };
	}
}
