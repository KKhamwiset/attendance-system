// Face detection + 128-number face embeddings in the browser: OpenCV Zoo's YuNet (detector, MIT) and SFace
// (recognizer, Apache-2.0), run with onnxruntime-web. Loaded on demand, so pages without a camera never download it.
// Photos never leave the device: only embeddings do. The pipeline mirrors OpenCV's FaceDetectorYN + FaceRecognizerSF.
// The models are committed in static/face-models; Vite emits onnxruntime's .wasm engine as a hashed build asset.
import type * as Ort from 'onnxruntime-web';

/** Sent with every enrollment and scan; the server only compares embeddings made by the same model. */
export const FACE_MODEL = 'sface-2021dec';

const DETECTOR_URL = '/face-models/face_detection_yunet_2023mar.onnx';
const RECOGNIZER_URL = '/face-models/face_recognition_sface_2021dec.onnx';
/** YuNet 2023mar takes a fixed 640x640 BGR image; frames are scaled to fit and padded with black. */
const DETECTOR_SIZE = 640;
const DETECTOR_STRIDES = [8, 16, 32] as const;
const MIN_DETECTION_SCORE = 0.6;
const NMS_IOU = 0.3;
/** Faces narrower than this (in video pixels) are too far away for a reliable embedding. */
const MIN_FACE_WIDTH = 90;
/** Where SFace expects the eyes, nose tip and mouth corners in its 112x112 input (OpenCV's alignment template). */
const ALIGN_SIZE = 112;
const ALIGN_TEMPLATE = [
	[38.2946, 51.6963],
	[73.5318, 51.5014],
	[56.0252, 71.7366],
	[41.5493, 92.3655],
	[70.7299, 92.2041]
] as const;

type Engine = { ort: typeof Ort; detector: Ort.InferenceSession; recognizer: Ort.InferenceSession };
type Point = [number, number];
type Detection = { box: FaceBox; score: number; landmarks: Point[] };

let loading: Promise<Engine> | null = null;

export function loadFaceModels() {
	if (!loading) {
		loading = (async () => {
			const ort = await import('onnxruntime-web/wasm');
			// threads need cross-origin isolation, which this site does not turn on
			ort.env.wasm.numThreads = 1;
			const options: Ort.InferenceSession.SessionOptions = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
			const [detector, recognizer] = await Promise.all([
				ort.InferenceSession.create(DETECTOR_URL, options),
				ort.InferenceSession.create(RECOGNIZER_URL, options)
			]);
			return { ort, detector, recognizer };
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

type Source = HTMLVideoElement | HTMLCanvasElement;

function sourceSize(input: Source) {
	return input instanceof HTMLVideoElement ? { width: input.videoWidth, height: input.videoHeight } : { width: input.width, height: input.height };
}

function context2d(width: number, height: number) {
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	const context = canvas.getContext('2d', { willReadFrequently: true });
	if (!context) {
		throw new Error('canvas 2d is not available');
	}
	return context;
}

/** Planar float tensor (1x3xHxW) from RGBA pixels, 0..255 per channel, in the given channel order. */
function toTensor(ort: typeof Ort, pixels: ImageData, order: 'rgb' | 'bgr') {
	const { width, height, data } = pixels;
	const plane = width * height;
	const values = new Float32Array(3 * plane);
	const [first, , third] = order === 'rgb' ? [0, 1, 2] : [2, 1, 0];
	for (let index = 0; index < plane; index++) {
		values[index] = data[index * 4 + first]!;
		values[plane + index] = data[index * 4 + 1]!;
		values[2 * plane + index] = data[index * 4 + third]!;
	}
	return new ort.Tensor('float32', values, [1, 3, height, width]);
}

function overlap(first: FaceBox, second: FaceBox) {
	const left = Math.max(first.x, second.x);
	const top = Math.max(first.y, second.y);
	const right = Math.min(first.x + first.width, second.x + second.width);
	const bottom = Math.min(first.y + first.height, second.y + second.height);
	const intersection = Math.max(0, right - left) * Math.max(0, bottom - top);
	return intersection / (first.width * first.height + second.width * second.height - intersection);
}

/** Every face YuNet finds, in source pixels, best first. */
async function detectFaces(engine: Engine, input: Source): Promise<Detection[]> {
	const { width, height } = sourceSize(input);
	const scale = Math.min(DETECTOR_SIZE / width, DETECTOR_SIZE / height);
	const context = context2d(DETECTOR_SIZE, DETECTOR_SIZE);
	context.fillStyle = '#000';
	context.fillRect(0, 0, DETECTOR_SIZE, DETECTOR_SIZE);
	context.drawImage(input, 0, 0, Math.round(width * scale), Math.round(height * scale));
	const outputs = await engine.detector.run({ input: toTensor(engine.ort, context.getImageData(0, 0, DETECTOR_SIZE, DETECTOR_SIZE), 'bgr') });

	const found: Detection[] = [];
	for (const stride of DETECTOR_STRIDES) {
		const columns = DETECTOR_SIZE / stride;
		const cls = outputs[`cls_${stride}`]!.data as Float32Array;
		const obj = outputs[`obj_${stride}`]!.data as Float32Array;
		const bbox = outputs[`bbox_${stride}`]!.data as Float32Array;
		const kps = outputs[`kps_${stride}`]!.data as Float32Array;
		for (let index = 0; index < cls.length; index++) {
			const score = Math.sqrt(Math.min(Math.max(cls[index]!, 0), 1) * Math.min(Math.max(obj[index]!, 0), 1));
			if (score < MIN_DETECTION_SCORE) {
				continue;
			}
			const row = Math.floor(index / columns);
			const column = index % columns;
			const centerX = (column + bbox[index * 4]!) * stride;
			const centerY = (row + bbox[index * 4 + 1]!) * stride;
			const boxWidth = Math.exp(bbox[index * 4 + 2]!) * stride;
			const boxHeight = Math.exp(bbox[index * 4 + 3]!) * stride;
			const landmarks: Point[] = [];
			for (let point = 0; point < 5; point++) {
				landmarks.push([((kps[index * 10 + point * 2]! + column) * stride) / scale, ((kps[index * 10 + point * 2 + 1]! + row) * stride) / scale]);
			}
			found.push({
				box: { x: (centerX - boxWidth / 2) / scale, y: (centerY - boxHeight / 2) / scale, width: boxWidth / scale, height: boxHeight / scale },
				score,
				landmarks
			});
		}
	}
	found.sort((first, second) => second.score - first.score);
	const kept: Detection[] = [];
	for (const detection of found) {
		if (kept.every((other) => overlap(detection.box, other.box) <= NMS_IOU)) {
			kept.push(detection);
		}
	}
	return kept;
}

/** Least-squares similarity transform (rotation + uniform scale + shift) taking the landmarks onto the template. */
function similarityTransform(landmarks: Point[]) {
	const count = landmarks.length;
	let sourceX = 0;
	let sourceY = 0;
	let targetX = 0;
	let targetY = 0;
	for (let index = 0; index < count; index++) {
		sourceX += landmarks[index]![0] / count;
		sourceY += landmarks[index]![1] / count;
		targetX += ALIGN_TEMPLATE[index]![0] / count;
		targetY += ALIGN_TEMPLATE[index]![1] / count;
	}
	let variance = 0;
	let cosine = 0;
	let sine = 0;
	for (let index = 0; index < count; index++) {
		const x = landmarks[index]![0] - sourceX;
		const y = landmarks[index]![1] - sourceY;
		const u = ALIGN_TEMPLATE[index]![0] - targetX;
		const v = ALIGN_TEMPLATE[index]![1] - targetY;
		variance += x * x + y * y;
		cosine += x * u + y * v;
		sine += x * v - y * u;
	}
	const a = cosine / variance;
	const b = sine / variance;
	return { a, b, shiftX: targetX - (a * sourceX - b * sourceY), shiftY: targetY - (b * sourceX + a * sourceY) };
}

/** SFace embedding of one detected face, scaled to length 1 (so Euclidean distance tracks cosine similarity). */
async function embedFace(engine: Engine, input: Source, detection: Detection) {
	const { a, b, shiftX, shiftY } = similarityTransform(detection.landmarks);
	const context = context2d(ALIGN_SIZE, ALIGN_SIZE);
	context.imageSmoothingQuality = 'high';
	context.setTransform(a, b, -b, a, shiftX, shiftY);
	context.drawImage(input, 0, 0);
	const outputs = await engine.recognizer.run({ data: toTensor(engine.ort, context.getImageData(0, 0, ALIGN_SIZE, ALIGN_SIZE), 'rgb') });
	const values = Array.from(Object.values(outputs)[0]!.data as Float32Array);
	const length = Math.hypot(...values) || 1;
	return values.map((value) => value / length);
}

/** Read the one face in the frame. More than one nearby face, or one too far away, is reported instead of guessed. */
export async function readFace(input: Source): Promise<FaceReading> {
	const engine = await loadFaceModels();
	const faces = await detectFaces(engine, input);
	if (faces.length === 0) {
		return { kind: 'none' };
	}
	// people far behind the one at the camera do not count
	const near = faces.filter((face) => face.box.width >= MIN_FACE_WIDTH);
	if (near.length === 0) {
		return { kind: 'far', box: faces[0]!.box };
	}
	if (near.length > 1) {
		return { kind: 'many' };
	}
	const face = near[0]!;
	return { kind: 'face', descriptor: await embedFace(engine, input, face), box: face.box, score: face.score };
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
