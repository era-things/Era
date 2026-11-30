import MarkdownIt from 'markdown-it';

const markdown = new MarkdownIt({ html: false, breaks: true, linkify: true }).disable('table');

markdown.core.ruler.push('readonly_tasks', ({ tokens, Token }) => {
	for (let i = 2; i < tokens.length; i++) {
		const inline = tokens[i];
		if (
			inline.type !== 'inline' ||
			tokens[i - 1].type !== 'paragraph_open' ||
			tokens[i - 2].type !== 'list_item_open'
		)
			continue;
		const children = inline.children;
		if (!children) continue;
		const text = children[0];
		if (text?.type !== 'text') continue;
		const task = /^\[([ xX])\][ \t]+/.exec(inline.content);
		if (!task) continue;
		const checked = task[1] !== ' ';
		const checkbox = new Token('html_inline', '', 0);
		checkbox.content = `<input type="checkbox" disabled aria-label="${checked ? 'Completed task' : 'Open task'}"${checked ? ' checked' : ''}> `;
		text.content = text.content.slice(task[0].length);
		children.unshift(checkbox);
		tokens[i - 2].attrJoin('class', 'task');
	}
});

export const renderMarkdownPreview = (value: string) => markdown.render(value);
