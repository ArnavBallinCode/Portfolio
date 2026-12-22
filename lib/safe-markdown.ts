import { Marked } from 'marked';

function escapeHtml(value: string): string {
    return value.replace(/[&<>"']/g, (char) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[char]!);
}

function safeUrl(href: string, image = false): string | undefined {
    try {
        // Parsing normalizes whitespace and detects schemes instead of relying on prefixes.
        const url = new URL(href, 'https://angarkar.tech/');
        if (url.protocol === 'https:' || url.protocol === 'http:' ||
            (!image && url.protocol === 'mailto:')) return href;
    } catch { /* Invalid URL. */ }
    return undefined;
}

/** Markdown is content, not executable HTML. Preserve only simple named anchors. */
export function createSafeMarkdown() {
    return new Marked({
        async: false,
        renderer: {
            html({ text }) {
                const anchor = /^<a id="([a-zA-Z][a-zA-Z0-9_-]*)"><\/a>$/.exec(text.trim());
                return anchor ? `<a id="${anchor[1]}"></a>` : escapeHtml(text);
            },
            link({ href, title, tokens }) {
                const label = this.parser.parseInline(tokens);
                const url = safeUrl(href);
                if (url === undefined) return label;
                const titleAttribute = title ? ` title="${escapeHtml(title)}"` : '';
                return `<a href="${escapeHtml(url)}"${titleAttribute}>${label}</a>`;
            },
            image({ href, title, text }) {
                const url = safeUrl(href, true);
                if (url === undefined) return escapeHtml(text);
                const titleAttribute = title ? ` title="${escapeHtml(title)}"` : '';
                return `<img src="${escapeHtml(url)}" alt="${escapeHtml(text)}"${titleAttribute}>`;
            },
        },
    });
}
