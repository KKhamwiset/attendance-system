import tailwindcss from '@tailwindcss/vite';
import adapterStatic from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

// `npm run build:demo` → one self-contained build-demo/index.html with an in-browser fake API
// (src/lib/demo-api.ts) and hash routing, so it can run as a static page with no server.
const demo = process.env.VITE_DEMO === '1';

export default defineConfig({
	server: {
		// Elysia API (api/) runs on :3000
		proxy: { '/api': 'http://localhost:3000' }
	},
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// Production: static SPA in web/build, served by the Elysia API (see Dockerfile).
			adapter: demo
				? adapterStatic({ pages: 'build-demo', assets: 'build-demo', fallback: 'index.html' })
				: adapterStatic({ fallback: 'index.html' }),
			...(demo && {
				router: { type: 'hash' },
				output: { bundleStrategy: 'inline' }
			})
		})
	]
});
