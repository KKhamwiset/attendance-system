import { describe, expect, test } from 'bun:test';
import { generateRandomPin } from '../src/modules/teachers/service';
import { createHash } from 'node:crypto';
import { detectImageType } from '../src/shared/images';
import { toDbDate, toDbDateRange } from '../src/shared/db';
import { HttpError } from '../src/shared/errors';
import { buildContentSecurityPolicy } from '../src/index';

const PNG_HEADER = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

describe('detectImageType', () => {
	test('recognises PNG, JPEG and WebP by their first bytes', () => {
		expect(detectImageType(new Uint8Array([...PNG_HEADER, 0, 0]))).toBe('image/png');
		expect(detectImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
		expect(detectImageType(new Uint8Array([...Buffer.from('RIFF'), 1, 2, 3, 4, ...Buffer.from('WEBP')]))).toBe('image/webp');
	});
	test('rejects anything else, whatever it is called', () => {
		expect(detectImageType(new TextEncoder().encode('<svg onload="alert(1)">'))).toBeNull();
		expect(detectImageType(new TextEncoder().encode('<html><script>'))).toBeNull();
		expect(detectImageType(new Uint8Array([...Buffer.from('RIFF'), 1, 2, 3, 4, ...Buffer.from('WAVE')]))).toBeNull();
		expect(detectImageType(new Uint8Array())).toBeNull();
	});
});

describe('dates', () => {
	test('accepts real calendar dates', () => {
		expect(toDbDate('2026-12-02').toISOString()).toBe('2026-12-02T00:00:00.000Z');
		expect(toDbDate('2028-02-29').toISOString()).toBe('2028-02-29T00:00:00.000Z');
	});
	test('rejects dates that do not exist instead of rolling them over', () => {
		for (const dateKey of ['2026-02-31', '2026-13-01', '2026-00-10', '2027-02-29'])
			expect(() => toDbDate(dateKey)).toThrow(HttpError);
	});
	test('ranges must be ordered and at most a year long', () => {
		expect(toDbDateRange('2026-01-01', '2026-12-31').to.toISOString()).toBe('2026-12-31T00:00:00.000Z');
		expect(() => toDbDateRange('2026-12-31', '2026-01-01')).toThrow('วันที่เริ่มต้องไม่หลังวันที่สิ้นสุด');
		expect(() => toDbDateRange('2024-01-01', '2026-01-01')).toThrow('ไม่เกิน 366 วัน');
	});
});

describe('buildContentSecurityPolicy', () => {
	test("allows the page's inline bootstrap script by hash, and nothing else inline", async () => {
		const script = '\n\t__sveltekit_x = {};\n';
		const policy = await buildContentSecurityPolicy(`<html><head><script type="module" src="/a.js"></script></head><body><script>${script}</script></body></html>`);
		const hash = createHash('sha256').update(script).digest('base64');
		expect(policy).toContain(`script-src 'self' 'wasm-unsafe-eval' 'sha256-${hash}'`);
		expect(policy).not.toContain("'unsafe-eval'");
		expect(policy).not.toContain("script-src 'self' 'unsafe-inline'");
		expect(policy).toContain("frame-ancestors 'none'");
		expect(policy).toContain("object-src 'none'");
	});
});

describe('generateRandomPin', () => {
	test('always 4 digits, never repeated or in a row', () => {
		for (let index = 0; index < 2000; index++) {
			const pin = generateRandomPin();
			expect(pin).toMatch(/^\d{4}$/);
			expect(['0000', '1111', '1234', '4321', '9876', '6789']).not.toContain(pin);
		}
	});
});
