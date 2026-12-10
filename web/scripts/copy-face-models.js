// Copies the face-api.js model weights the app uses from node_modules into static/face-models, so the site serves
// them itself (the CSP only allows this origin). Runs before `vite dev` and `vite build`; the folder is gitignored.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const webDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = join(webDir, 'node_modules', '@vladmandic', 'face-api', 'model');
const targetDir = join(webDir, 'static', 'face-models');
const MODELS = ['tiny_face_detector_model', 'face_landmark_68_model', 'face_recognition_model'];

mkdirSync(targetDir, { recursive: true });
for (const model of MODELS) {
	for (const file of [`${model}-weights_manifest.json`, `${model}.bin`]) {
		const target = join(targetDir, file);
		if (!existsSync(target)) {
			copyFileSync(join(sourceDir, file), target);
		}
	}
}
console.log(`face models ready in static/face-models (${MODELS.length} models)`);
