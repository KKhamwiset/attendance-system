/** Local date -> 'YYYY-MM-DD'. */
export const toDateKey = (date: Date) =>
	`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** Today, or the next Monday on a weekend. */
function getSchoolDay() {
	const date = new Date();
	const weekday = date.getDay();
	if (weekday === 6) {
		date.setDate(date.getDate() + 2);
	}
	if (weekday === 0) {
		date.setDate(date.getDate() + 1);
	}
	return date;
}

export const TODAY = getSchoolDay();
export const TODAY_KEY = toDateKey(TODAY);

/** 'YYYY-MM-DD' -> local Date (midnight). */
export const fromDateKey = (dateKey: string) => {
	const [year, month, day] = dateKey.split('-').map(Number);
	return new Date(year!, month! - 1, day!);
};

/** 'YYYY-MM-DD' moved by a number of days. */
export const addDaysToDateKey = (dateKey: string, days: number) => {
	const date = fromDateKey(dateKey);
	date.setDate(date.getDate() + days);
	return toDateKey(date);
};

export function formatThaiDate(date: Date) {
	return date.toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

/** 'YYYY-MM-DD' -> "จ. 1 ธ.ค. 69". */
export const formatShortThaiDate = (dateKey: string) =>
	fromDateKey(dateKey).toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short', year: '2-digit' });
