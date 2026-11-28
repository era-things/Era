import adapter from '@sveltejs/adapter-bun';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	// Prebundle dependencies used by the initial page and lazy timeline widgets
	// so discovery does not reload the page while it is starting.
	optimizeDeps: {
		exclude: ['@lucide/svelte'],
		include: [
			'@codemirror/commands',
			'@codemirror/lang-markdown',
			'@codemirror/language',
			'@codemirror/state',
			'@codemirror/view',
			'@internationalized/date',
			'@lezer/highlight',
			'@lezer/markdown',
			'@silkdown/core',
			'bits-ui',
			'echarts/core',
			'echarts/charts',
			'echarts/components',
			'echarts/renderers',
			'emoji-picker-element/picker',
			'valibot'
		]
	},
	server: {
		fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/data/**', '**/*.sqlite*'] }
	},
	ssr: { external: ['bun:sqlite'] },
	// The JSON API checks browser origins itself and also accepts bodyless HTTP DELETEs.
	plugins: [tailwindcss(), sveltekit({ adapter: adapter({ precompress: true }), csrf: { trustedOrigins: ['*'] } })]
});
