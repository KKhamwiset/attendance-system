// A teacher is stored as one name, prefix joined to the first name: "นายสมชาย ใจดี". The Excel import matches
// teachers by that name and the login picker shows it; the teacher form edits it as prefix / first / last name.

/** Offered in the form; any other prefix can be typed. */
export const TEACHER_NAME_PREFIXES = ['นาย', 'นาง', 'นางสาว', 'ว่าที่ร้อยตรี', 'ว่าที่ร้อยตรีหญิง', 'ดร.', 'Mr.', 'Ms.', 'Mrs.', 'Miss'];
// longest first, so นางสาวสุดา is นางสาว + สุดา, not นาง + สาวสุดา
const PREFIXES_LONGEST_FIRST = [...TEACHER_NAME_PREFIXES].sort((first, second) => second.length - first.length);

export interface TeacherNameParts {
	prefix: string;
	firstName: string;
	lastName: string;
}

/** Thai prefixes join the first name (นายสมชาย); English ones keep a space (Mr. John). */
export function joinTeacherName({ prefix, firstName, lastName }: TeacherNameParts) {
	const cleanPrefix = prefix.trim();
	const separator = /^[\x21-\x7e]+$/.test(cleanPrefix) ? ' ' : '';
	return `${cleanPrefix}${separator}${firstName.trim()} ${lastName.trim()}`.trim().replace(/\s+/g, ' ');
}

/** The other way, for editing a stored name. A name without a known prefix comes back with an empty prefix to fill in. */
export function splitTeacherName(name: string): TeacherNameParts {
	const cleanName = name.trim().replace(/\s+/g, ' ');
	const prefix = PREFIXES_LONGEST_FIRST.find((candidate) => cleanName.startsWith(candidate)) ?? '';
	const rest = cleanName.slice(prefix.length).trim();
	const spaceAt = rest.indexOf(' ');
	if (spaceAt < 0) {
		return { prefix, firstName: rest, lastName: '' };
	}
	return { prefix, firstName: rest.slice(0, spaceAt), lastName: rest.slice(spaceAt + 1) };
}

// Keep in sync with normalizeTeacherKey in api/src/modules/imports/service.ts, which decides who is really new.
const TEACHER_KEY_PREFIXES = ['ว่าที่ร้อยตรี', 'นางสาว', 'นาย', 'นาง', 'ดร.', 'ผศ.', 'ครู', 'Miss', 'Mrs.', 'Mr.', 'Ms.'];

export function normalizeTeacherKey(rawName: string) {
	let normalized = rawName.trim().replace(/\s+/g, ' ');
	for (const prefix of TEACHER_KEY_PREFIXES) {
		if (normalized.startsWith(prefix)) {
			normalized = normalized.slice(prefix.length).trim();
			break;
		}
	}
	return normalized.toLowerCase();
}
