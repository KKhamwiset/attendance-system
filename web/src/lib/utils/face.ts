// Face detection + 128-number face descriptors in the browser (face-api.js on TensorFlow.js).
// Loaded on demand, so pages without a camera never download it. Photos never leave the device: only descriptors do.
import type * as FaceApi from '@vladmandic/face-api';

const MODEL_URL = '/face-models';
/** Faces narrower than this (in video pixels) are too far away for a reliable descriptor. */
const MIN_FACE_WIDTH = 90;

let loading: Promise<typeof FaceApi> | null = null;

export function loadFaceApi() {
	if (!loading) {
		loading = (async () => {
			const faceapi = await import('@vladmandic/face-api');
			// the bundled TensorFlow.js; its types point at @tensorflow/tfjs, which is not installed on its own
			const tf = faceapi.tf as unknown as { setBackend(name: string): Promise<boolean>; ready(): Promise<void> };
			const hasWebgl = await tf.setBackend('webgl').catch(() => false);
			if (!hasWebgl) {
				await tf.setBackend('cpu');
			}
			await tf.ready();
			await Promise.all([
				faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
				faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
				faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL)
			]);
			return faceapi;
		})();
		loading.catch(() => {
			loading = null;
		});
	}
	return loading;
}

export type FaceBox = { x: number; y: number; width: number; height: number };
export type FaceReading =
	| { kind: 'face'; descriptor: number[]; box: FaceBox; score: number }
	| { kind: 'none' }
	| { kind: 'many' }
	| { kind: 'far'; box: FaceBox };

/** Read the one face in the frame. More than one face, or one too far away, is reported instead of guessed. */
export async function readFace(input: HTMLVideoElement | HTMLCanvasElement): Promise<FaceReading> {
	const faceapi = await loadFaceApi();
	const options = new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.5 });
	const results = await faceapi.detectAllFaces(input, options).withFaceLandmarks().withFaceDescriptors();
	if (results.length === 0) {
		return { kind: 'none' };
	}
	if (results.length > 1) {
		return { kind: 'many' };
	}
	const result = results[0]!;
	const { x, y, width, height } = result.detection.box;
	const box = { x, y, width, height };
	if (width < MIN_FACE_WIDTH) {
		return { kind: 'far', box };
	}
	return { kind: 'face', descriptor: Array.from(result.descriptor), box, score: result.detection.score };
}

export function faceDistance(first: number[], second: number[]) {
	let sum = 0;
	for (let index = 0; index < first.length; index++) {
		const difference = first[index]! - second[index]!;
		sum += difference * difference;
	}
	return Math.sqrt(sum);
}

/** Why the camera could not start, in Thai. */
export function describeCameraError(error: unknown) {
	if (!globalThis.isSecureContext) {
		return 'กล้องใช้ได้เฉพาะเว็บที่เป็น https (หรือ localhost)';
	}
	const name = error instanceof DOMException ? error.name : '';
	if (name === 'NotAllowedError') {
		return 'ไม่ได้รับอนุญาตให้ใช้กล้อง — กดอนุญาตกล้องในเบราว์เซอร์แล้วลองใหม่';
	}
	if (name === 'NotFoundError' || name === 'OverconstrainedError') {
		return 'ไม่พบกล้องบนเครื่องนี้';
	}
	if (name === 'NotReadableError') {
		return 'กล้องถูกโปรแกรมอื่นใช้อยู่ — ปิดโปรแกรมนั้นแล้วลองใหม่';
	}
	return 'เปิดกล้องไม่ได้ ลองรีเฟรชหน้า';
}
