import { join } from 'node:path';
import { HttpError } from './errors';

// The Docker image installs WeasyPrint in its own venv; elsewhere point PDF_PYTHON at a Python that has it.
const PDF_PYTHON = process.env.PDF_PYTHON ?? '/opt/pdf/bin/python';
const RENDER_SCRIPT = join(import.meta.dir, '../../pdf/render.py');

/**
 * Render a Jinja template in api/pdf/templates to PDF: `data` goes to render.py as JSON on stdin,
 * the PDF comes back on stdout.
 */
export async function renderPdf(templateName: string, data: unknown): Promise<ArrayBuffer> {
	let proc;
	try {
		proc = Bun.spawn([PDF_PYTHON, RENDER_SCRIPT, templateName], {
			stdin: new Blob([JSON.stringify(data)]),
			stdout: 'pipe',
			stderr: 'pipe'
		});
	} catch {
		// no Python at that path, as on a dev machine without Docker
		throw new HttpError(503, 'สร้าง PDF ได้เฉพาะบนเซิร์ฟเวอร์');
	}
	// read both pipes while waiting for the exit: a full pipe would otherwise stall Python and us with it
	const [pdf, errorText, exitCode] = await Promise.all([
		new Response(proc.stdout).arrayBuffer(),
		new Response(proc.stderr).text(),
		proc.exited
	]);
	if (exitCode !== 0) {
		// the traceback goes to the server log, not to the user
		console.error(`render.py ${templateName} exited with ${exitCode}:\n${errorText}`);
		throw new HttpError(500, 'สร้าง PDF ไม่สำเร็จ');
	}
	return pdf;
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
