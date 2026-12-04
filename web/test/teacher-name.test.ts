import { describe, expect, test } from 'bun:test';
import { joinTeacherName, splitTeacherName } from '../src/lib/utils/teacher-name';

describe('teacher names', () => {
	test('join a Thai prefix to the first name and an English one with a space', () => {
		expect(joinTeacherName({ prefix: 'นาย', firstName: 'สมชาย', lastName: 'ใจดี' })).toBe('นายสมชาย ใจดี');
		expect(joinTeacherName({ prefix: ' นางสาว ', firstName: ' ภควรรณ ', lastName: 'สอนสุภาพ ' })).toBe('นางสาวภควรรณ สอนสุภาพ');
		expect(joinTeacherName({ prefix: 'ดร.', firstName: 'สมศรี', lastName: 'ใจดี' })).toBe('ดร.สมศรี ใจดี');
		expect(joinTeacherName({ prefix: 'Mr.', firstName: 'John', lastName: 'Smith' })).toBe('Mr. John Smith');
	});

	test('split a stored name back, the longest prefix first', () => {
		expect(splitTeacherName('นางสาวภควรรณ สอนสุภาพ')).toEqual({ prefix: 'นางสาว', firstName: 'ภควรรณ', lastName: 'สอนสุภาพ' });
		expect(splitTeacherName('นางนิภาพรรณ ชมภู')).toEqual({ prefix: 'นาง', firstName: 'นิภาพรรณ', lastName: 'ชมภู' });
		expect(splitTeacherName('ว่าที่ร้อยตรีหญิงเกวลี ลุนไชยภา')).toEqual({ prefix: 'ว่าที่ร้อยตรีหญิง', firstName: 'เกวลี', lastName: 'ลุนไชยภา' });
		expect(splitTeacherName('Mr. John van Smith')).toEqual({ prefix: 'Mr.', firstName: 'John', lastName: 'van Smith' });
		// an imported name without a prefix: the admin fills the prefix in when editing
		expect(splitTeacherName('สมศรี ใจดี')).toEqual({ prefix: '', firstName: 'สมศรี', lastName: 'ใจดี' });
	});

	test('a split name joins back to the same name', () => {
		for (const name of ['นายสันติ ขามวิเศษ', 'ว่าที่ร้อยตรีหญิงเกวลี ลุนไชยภา', 'Ms. Jennifer Moore']) {
			expect(joinTeacherName(splitTeacherName(name))).toBe(name);
		}
	});
});
