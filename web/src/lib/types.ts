// Shared frontend types matching the Elysia API DTOs in api/src/shared/mappers.ts.

export type Role = 'guest' | 'teacher' | 'admin' | 'student';
export type Status = 'present' | 'late' | 'absent' | 'leave';
export type AvatarRole = 'ADMIN' | 'TEACHER' | 'STUDENT';

export interface Teacher {
	id: string;
	name: string;
	hasAvatar?: boolean;
	/** Admin only: whether a PIN is set / the teacher is locked out after wrong PINs. */
	hasPin?: boolean;
	locked?: boolean;
	/** Admin only: the subjects this teacher teaches. */
	subjectIds?: string[];
	/** Admin only: the ฝ่าย this teacher works in (can be several), and whether they head it. */
	departments?: TeacherDepartment[];
}

/** The school's 4 ฝ่าย. */
export type Department = 'ACADEMIC' | 'PERSONNEL' | 'BUDGET' | 'GENERAL';

export interface TeacherDepartment {
	department: Department;
	isHead: boolean;
}

export interface Classroom {
	id: string;
	name: string; // e.g. ม.4/1
	grade: number;
	room: string;
	homeroomTeacherIds: string[];
	/** When the room's timetable image was last uploaded; null = none. */
	timetableUpdatedAt: string | null;
}

export interface Student {
	id: string;
	code: string;
	number: number;
	prefix: string;
	firstName: string;
	lastName: string;
	classroomId: string;
	hasAvatar?: boolean;
	/** Staff roster only: set by the student on their profile. */
	nickname?: string | null;
}

/** A subject of a grade level (ม.1–ม.6); suggestions for the attendance subject code. */
export interface Subject {
	id: string;
	grade: number;
	code: string;
	name: string;
}

/** One attendance check of a classroom for one period. */
export interface AttendanceSession {
	id: string;
	classroomId: string;
	date: string;
	period: number;
	subjectCode: string;
	recordedBy: string | null;
	updatedAt: string;
	hasPhoto?: boolean;
	note?: string | null;
	records: Record<string, Status>;
}

export interface AuthUser {
	id: string;
	email: string;
	role: 'ADMIN' | 'TEACHER' | 'STUDENT';
	teacherId: string | null;
	name: string;
	hasAvatar?: boolean;
	/** Teachers only: their ฝ่าย, and the ฝ่าย they head. */
	departments?: Department[];
	headOf?: Department[];
	/** Students only. */
	classroomId?: string;
	nickname?: string | null;
	hasCustomPassword?: boolean;
}

export type ToastKind = 'success' | 'info' | 'warning' | 'error';

export interface ToastAction {
	label: string;
	onClick: () => void;
}

/** One period of the school day (same every weekday); times are "HH:MM". Edited by the admin. */
export interface Period {
	number: number;
	start: string;
	end: string;
}

export interface AcademicTerm {
	id: string;
	year: number;
	semester: number;
	name: string;
	startDate: string;
	endDate: string;
	isActive: boolean;
}

export interface SchoolHoliday {
	id: string;
	date: string;
	name: string;
}

export interface PromotionPreview {
	byGrade: { fromGrade: number; toGrade: number | null; studentCount: number; roomCount: number }[];
	promotingCount: number;
	graduatingCount: number;
	roomsToCreate: string[];
}

/** One change-history entry (admin log page); see api/src/shared/audit.ts. */
export interface AuditLogEntry {
	id: string;
	createdAt: string;
	actorRole: 'ADMIN' | 'TEACHER' | 'STUDENT';
	actorId: string;
	actorName: string;
	action: string;
	summary: string;
	classroomId: string | null;
	details: unknown;
}

export interface SchoolInfo {
	name: string;
	hasLogo: boolean;
	hasBackground: boolean;
}

export interface PublicSearchResult {
	students: (Student & { classroomName: string })[];
	classrooms: { id: string; name: string; room: string }[];
}

export interface StudentReport {
	student: Student & { classroom: { id: string; name: string; room: string } };
	records: { date: string; period: number; subjectCode: string; status: Status }[];
}

export interface ClassroomReport {
	classroom: { id: string; name: string; room: string; grade: number; timetableUpdatedAt: string | null };
	students: Student[];
	sessions: AttendanceSession[];
}

/** GET /public/overview: per-room per-day status counts over a range, plus which room-periods were checked on one date. */
export interface PublicOverview {
	statusCounts: { classroomId: string; date: string; status: Status; count: number }[];
	checkedPeriodCounts: { classroomId: string; date: string; count: number }[];
	checkedOnDate: { classroomId: string; period: number; subjectCode: string; recordedBy: string | null }[];
}

export interface AtRiskSubject {
	subjectCode: string;
	subjectName: string | null;
	level: 'risk' | 'warning';
	rate: number;
	attended: number;
	total: number;
	late: number;
	absent: number;
	leave: number;
}

export interface AtRiskStudentEntry {
	student: Student & { classroom: { id: string; name: string; grade: number; room: string } };
	level: 'risk' | 'warning';
	overallRate: number;
	worstRate: number;
	totalSessions: number;
	attendedSessions: number;
	lateCount: number;
	absentCount: number;
	leaveCount: number;
	subjects: AtRiskSubject[];
}

export interface AtRiskReport {
	from: string;
	to: string;
	termName: string | null;
	warnThreshold: number;
	riskThreshold: number;
	minSessions: number;
	summary: {
		totalStudentsChecked: number;
		totalRiskStudents: number;
		totalWarningStudents: number;
		totalRiskSubjects: number;
		totalWarningSubjects: number;
	};
	students: AtRiskStudentEntry[];
}

export type LeaveType = 'SICK' | 'PERSONAL' | 'OTHER';
export type LeaveRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface LeaveRequest {
	id: string;
	studentId: string;
	classroomId: string;
	student: Student;
	classroom: { id: string; name: string; grade: number; room: string };
	type: LeaveType;
	startDate: string;
	endDate: string;
	reason: string;
	hasAttachment: boolean;
	status: LeaveRequestStatus;
	reviewedByRole: 'ADMIN' | 'TEACHER' | 'STUDENT' | null;
	reviewedById: string | null;
	reviewedByName: string | null;
	reviewNote: string | null;
	reviewedAt: string | null;
	createdAt: string;
	updatedAt: string;
}

export interface BehaviorRecord {
	id: string;
	studentId: string;
	classroomId: string;
	student: Student;
	classroom: { id: string; name: string; grade: number; room: string };
	date: string;
	points: number;
	category: string;
	reason: string;
	hasPhoto: boolean;
	recordedByRole: 'ADMIN' | 'TEACHER' | 'STUDENT';
	recordedById: string;
	recordedByName: string;
	createdAt: string;
}

export interface StudentBehaviorSummary {
	student: Student;
	classroom: { id: string; name: string; grade: number; room: string };
	baseScore: number;
	delta: number;
	currentScore: number;
	addCount: number;
	deductCount: number;
	recordCount: number;
}

export interface BehaviorResponse {
	baseScore: number;
	from: string | null;
	to: string | null;
	termName: string | null;
	records: BehaviorRecord[];
	summaries: StudentBehaviorSummary[];
}


/** An arrival at school (a student or a teacher), recorded by a face scan at the gate. */
export interface GateCheckIn {
	id: string;
	kind: 'student' | 'teacher';
	personId: string;
	code: string | null;
	number: number | null;
	name: string;
	classroomId: string | null;
	classroomName: string | null;
	status: 'present' | 'late';
	checkedInAt: string;
	recordedByName: string;
}

export interface FaceScanPerson {
	kind: 'student' | 'teacher';
	id: string;
	name: string;
	nickname: string | null;
	code: string | null;
	number: number | null;
	classroomId: string | null;
	classroomName: string | null;
	hasAvatar: boolean;
}

export type FaceScanResult =
	| { matched: false; reason: 'unknown' | 'ambiguous' }
	| { matched: true; alreadyCheckedIn: boolean; distance: number; person: FaceScanPerson; checkIn: { status: 'present' | 'late'; checkedInAt: string } };

export interface FaceEnrollment {
	studentId: string;
	photoCount: number;
	enrolledByName: string;
	updatedAt: string;
	/** Made with an older face model: no longer matches at the gate until the photos are retaken. */
	needsReenroll: boolean;
}

export interface TeacherFaceEnrollment {
	teacherId: string;
	photoCount: number;
	enrolledByName: string;
	updatedAt: string;
	/** Made with an older face model: no longer matches at the gate until the photos are retaken. */
	needsReenroll: boolean;
}

// ── Departments: teacher leave, substitutions, budget, director overview ──

export type StaffLeaveType = 'SICK' | 'PERSONAL' | 'OFFICIAL' | 'OTHER';
export type StaffLeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface StaffLeave {
	id: string;
	teacherId: string;
	teacherName: string;
	type: StaffLeaveType;
	startDate: string;
	endDate: string;
	reason: string;
	status: StaffLeaveStatus;
	reviewedByName: string | null;
	reviewNote: string | null;
	reviewedAt: string | null;
	createdAt: string;
	affectedPeriods: number;
}

export interface NamedRef {
	id: string;
	name: string;
}

export interface SubstituteCandidate {
	teacherId: string;
	name: string;
	weeklyPeriods: number;
	recentSubstitutions: number;
	sameSubject: boolean;
	reason: string;
}

export interface SubstitutionPeriod {
	period: number;
	classroom: NamedRef;
	subject: string;
	absentTeacher: NamedRef | null;
	fromTimetable: boolean;
	substitution: { id: string; teacher: NamedRef } | null;
	candidates: SubstituteCandidate[];
}

export interface SubstitutionDay {
	date: string;
	weekday: number;
	hasTimetable: boolean;
	teachersAway: { teacherId: string; name: string; type: StaffLeaveType; reason: string }[];
	periods: SubstitutionPeriod[];
}

export interface MySubstitution {
	id: string;
	date: string;
	period: number;
	classroom: NamedRef;
	subject: string;
	absentTeacher: NamedRef | null;
}

export interface BudgetProject {
	id: string;
	fiscalYear: number;
	name: string;
	department: Department;
	ownerName: string | null;
	budget: number;
	spent: number;
	remaining: number;
	expenseCount: number;
	progress: number;
	note: string | null;
	alert: 'over' | 'ahead' | null;
}

export interface BudgetSummary {
	fiscalYear: number;
	totalBudget: number;
	totalSpent: number;
	totalRemaining: number;
	projects: BudgetProject[];
}

export interface BudgetExpense {
	id: string;
	date: string;
	description: string;
	vendor: string | null;
	amount: number;
	recordedByName: string;
}

export interface ReceiptReading {
	vendor: string | null;
	date: string | null;
	items: { name: string; amount: number }[];
	total: number | null;
	description: string | null;
	suggestedProjectId: string | null;
	reason: string | null;
}

export interface MedicalCertificateReading {
	patientName: string | null;
	visitDate: string | null;
	diagnosis: string | null;
	restFrom: string | null;
	restTo: string | null;
	restDays: number | null;
	unreadable: string[];
}

export interface DirectorOverview {
	date: string;
	students: {
		total: number;
		roomsChecked: number;
		rooms: number;
		present: number;
		late: number;
		absent: number;
		leave: number;
		rate: number | null;
		gateCheckIns: number;
	};
	rooms: { id: string; name: string; students: number; checked: boolean; present: number; late: number; absent: number; leave: number; rate: number | null }[];
	teachers: { total: number; checkedIn: number; late: number; away: { name: string; type: string }[] };
	substitutions: { needed: number; unassigned: number };
	pending: { studentLeaves: number; staffLeaves: number };
	behaviorDeductionsThisWeek: number;
	atRisk: {
		termName: string | null;
		risk: number;
		warning: number;
		top: { studentId: string; name: string; classroom: string; worstRate: number; absentCount: number; lateCount: number }[];
	};
	budget: {
		fiscalYear: number;
		totalBudget: number;
		totalSpent: number;
		projects: number;
		alerts: { name: string; alert: 'over' | 'ahead' | null; budget: number; spent: number; progress: number }[];
	};
}
