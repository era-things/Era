import { expect, test } from 'bun:test';
import { renderMarkdownPreview } from '../src/lib/markdown-preview';

test('read-only Markdown renders formatted text and inert tasks', () => {
	const html = renderMarkdownPreview(
		'# Plan\n\n- [x] **Done**\n- [ ] Open\n\n```js\nif (a < b) {}\n```'
	);
	expect(html).toContain('<h1>Plan</h1>');
	expect(html).toContain('aria-label="Completed task" checked> <strong>Done</strong>');
	expect(html).toContain('disabled aria-label="Open task"> Open');
	expect(html).toContain('if (a &lt; b) {}');
});

test('read-only Markdown escapes HTML and refuses active link schemes', () => {
	const html = renderMarkdownPreview('<script>test</script>\n\n[link](javascript:alert%281%29)');
	expect(html).toContain('&lt;script&gt;test&lt;/script&gt;');
	expect(html).not.toContain('<script>');
	expect(html).not.toContain('href=');
});
