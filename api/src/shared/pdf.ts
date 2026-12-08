import { join } from 'node:path';
import { HttpError } from './errors';

// The Docker image installs WeasyPrint and PyMuPDF in their own venv; elsewhere point PDF_PYTHON at a Python that has them.
const PDF_PYTHON = process.env.PDF_PYTHON ?? '/opt/pdf/bin/python';
const PDF_DIR = join(import.meta.dir, '../../pdf');
const MAX_CONCURRENT_PDF_JOBS = 3;
let activePdfJobs = 0;

/** Run a script in api/pdf with `input` on stdin; returns its stdout. Caps concurrency to prevent CPU/RAM spikes. */
async function runPdfScript(scriptName: string, args: string[], input: Blob, failMessage: string): Promise<ArrayBuffer> {
	if (activePdfJobs >= MAX_CONCURRENT_PDF_JOBS) {
		throw new HttpError(429, 'ระบบกำลังสร้างเอกสารจำนวนมาก กรุณารอสักครู่แล้วลองใหม่');
	}
	activePdfJobs += 1;
	try {
		let proc;
		try {
			proc = Bun.spawn([PDF_PYTHON, join(PDF_DIR, scriptName), ...args], { stdin: input, stdout: 'pipe', stderr: 'pipe' });
		} catch {
			// no Python at that path, as on a dev machine without Docker
			throw new HttpError(503, 'ใช้งานส่วนนี้ได้เฉพาะบนเซิร์ฟเวอร์');
		}
		// read both pipes while waiting for the exit: a full pipe would otherwise stall Python and us with it
		const [output, errorText, exitCode] = await Promise.all([
			new Response(proc.stdout).arrayBuffer(),
			new Response(proc.stderr).text(),
			proc.exited
		]);
		if (exitCode !== 0) {
			// the traceback goes to the server log, not to the user
			console.error(`${scriptName} ${args.join(' ')} exited with ${exitCode}:\n${errorText}`);
			throw new HttpError(500, failMessage);
		}
		return output;
	} finally {
		activePdfJobs -= 1;
	}
}

/**
 * Render a Jinja template in api/pdf/templates to PDF: `data` goes to render.py as JSON on stdin,
 * the PDF comes back on stdout.
 */
export function renderPdf(templateName: string, data: unknown): Promise<ArrayBuffer> {
	return runPdfScript('render.py', [templateName], new Blob([JSON.stringify(data)]), 'สร้าง PDF ไม่สำเร็จ');
}

/** Cut a FET timetable PDF into one PNG per room page; rooms are named as printed, e.g. "ม.1/1". */
export async function splitTimetablePdf(pdf: Blob): Promise<{ room: string; png: Uint8Array<ArrayBuffer> }[]> {
	const output = await runPdfScript('split_timetable.py', [], pdf, 'อ่านไฟล์ตารางเรียนไม่สำเร็จ');
	const pages = JSON.parse(new TextDecoder().decode(output)) as { room: string; png: string }[];
	return pages.map((page) => ({ room: page.room, png: Buffer.from(page.png, 'base64') }));
}

/** Every page of a PDF as PNG: `full` to read, `preview` small (LINE caps previews at 1 MB). */
export async function pdfToPngs(pdf: ArrayBuffer, fullDpi: number, previewDpi: number): Promise<{ full: Buffer; preview: Buffer }[]> {
	const output = await runPdfScript('pdf_to_png.py', [String(fullDpi), String(previewDpi)], new Blob([pdf]), 'สร้างรูปรายงานไม่สำเร็จ');
	const pages = JSON.parse(new TextDecoder().decode(output)) as { full: string; preview: string }[];
	return pages.map((page) => ({ full: Buffer.from(page.full, 'base64'), preview: Buffer.from(page.preview, 'base64') }));
}

/** A PDF the browser opens in its viewer; the Thai file name is kept when it is saved. */
export function toPdfResponse(pdf: ArrayBuffer, fileName: string) {
	return new Response(pdf, {
		headers: {
			'content-type': 'application/pdf',
			'content-disposition': `inline; filename*=UTF-8''${encodeURIComponent(fileName)}`
		}
	});
}
