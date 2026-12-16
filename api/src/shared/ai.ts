import Anthropic from '@anthropic-ai/sdk';
import { HttpError } from './errors';

/**
 * The one place the app talks to Claude. Every AI feature (summaries, drafts, reading a photo of a document) goes
 * through `askClaude`, so the model, the key and the error messages stay in one spot.
 *
 * Off unless ANTHROPIC_API_KEY is set: then every AI route answers 503 in Thai and the web hides the AI buttons.
 * AI only drafts and suggests; a person still approves, saves or sends everything.
 */

const MODEL = process.env.AI_MODEL || 'claude-opus-5-5';

let client: Anthropic | null = null;

export function isAiEnabled() {
	return Boolean(process.env.ANTHROPIC_API_KEY);
}

function getClient() {
	if (!isAiEnabled()) {
		throw new HttpError(503, 'ยังไม่ได้เปิดใช้ผู้ช่วย AI — ผู้ดูแลระบบต้องตั้งค่า ANTHROPIC_API_KEY ก่อน');
	}
	if (!client) {
		client = new Anthropic();
	}
	return client;
}

export type AiImage = { mimeType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif'; base64: string };

const BASE_SYSTEM = [
	'คุณคือผู้ช่วยงานบริหารของโรงเรียนมัธยมในประเทศไทย ตอบเป็นภาษาไทยที่สุภาพ กระชับ อ่านง่าย',
	'ตอบเป็นข้อความธรรมดา ไม่ใช้ markdown ไม่ใช้เครื่องหมาย * หรือ #',
	'ใช้เฉพาะข้อมูลที่ได้รับ ถ้าข้อมูลไม่พอให้บอกตรงๆ ห้ามแต่งตัวเลขหรือชื่อขึ้นเอง',
	'สิ่งที่คุณเขียนเป็นฉบับร่างให้ครูหรือผู้บริหารตรวจก่อนใช้เสมอ'
].join('\n');

export async function askClaude(options: {
	/** Extra instructions for this feature, added after the shared ones. */
	system?: string;
	prompt: string;
	images?: AiImage[];
	effort?: 'low' | 'medium' | 'high';
	maxTokens?: number;
}): Promise<string> {
	const anthropic = getClient();
	const content: Anthropic.Beta.BetaContentBlockParam[] = [
		...(options.images ?? []).map(
			(image): Anthropic.Beta.BetaImageBlockParam => ({
				type: 'image',
				source: { type: 'base64', media_type: image.mimeType, data: image.base64 }
			})
		),
		{ type: 'text', text: options.prompt }
	];

	let response: Anthropic.Beta.BetaMessage;
	try {
		response = await anthropic.beta.messages.create({
			model: MODEL,
			max_tokens: options.maxTokens ?? 8000,
			betas: ['server-side-fallback-2026-07-01'],
			fallbacks: 'default',
			output_config: { effort: options.effort ?? 'low' },
			system: options.system ? `${BASE_SYSTEM}\n\n${options.system}` : BASE_SYSTEM,
			messages: [{ role: 'user', content }]
		});
	} catch (error) {
		if (error instanceof Anthropic.RateLimitError) {
			throw new HttpError(429, 'ผู้ช่วย AI ถูกใช้งานถี่เกินไป รอสักครู่แล้วลองใหม่');
		}
		if (error instanceof Anthropic.AuthenticationError) {
			throw new HttpError(503, 'คีย์ของผู้ช่วย AI ใช้ไม่ได้ — แจ้งผู้ดูแลระบบให้ตรวจ ANTHROPIC_API_KEY');
		}
		if (error instanceof Anthropic.APIError) {
			console.error('[ai]', error.status, error.message);
			throw new HttpError(502, 'ผู้ช่วย AI ตอบไม่ได้ในตอนนี้ ลองใหม่อีกครั้ง');
		}
		throw error;
	}

	if (response.stop_reason === 'refusal') {
		throw new HttpError(422, 'ผู้ช่วย AI ไม่สามารถช่วยเรื่องนี้ได้');
	}
	const text = response.content
		.filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === 'text')
		.map((block) => block.text)
		.join('\n')
		.trim();
	if (!text) {
		throw new HttpError(502, 'ผู้ช่วย AI ไม่ได้ตอบอะไรกลับมา ลองใหม่อีกครั้ง');
	}
	return text;
}

/** Asks for a JSON object and parses the first {...} in the answer; null when the answer has none. */
export async function askClaudeJson<T>(options: Parameters<typeof askClaude>[0]): Promise<{ text: string; data: T | null }> {
	const text = await askClaude({
		...options,
		system: `${options.system ?? ''}\nตอบเป็น JSON object เดียวเท่านั้น ไม่มีข้อความอื่นนอก JSON`.trim()
	});
	const match = text.match(/\{[\s\S]*\}/);
	if (!match) {
		return { text, data: null };
	}
	try {
		return { text, data: JSON.parse(match[0]) as T };
	} catch {
		return { text, data: null };
	}
}
