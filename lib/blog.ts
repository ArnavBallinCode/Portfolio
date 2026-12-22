import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { marked } from 'marked';
import { type Post, type PostMeta, formatDate } from './blog-types';

export * from './blog-types';

const BLOG_DIR = path.join(process.cwd(), 'content/blog');

function escapeHtml(value: string): string {
    return value.replace(/[&<>"']/g, (char) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
    })[char]!);
}

function safeMarkdownUrl(href: string): string {
    const url = href.trim();
    // Do not allow javascript:, data:, or other executable URL schemes.
    return new RegExp('^(?:https?://|mailto:|/|#)', 'i').test(url) ? url : '#';
}

function read(file: string): Post {
    const slug = file.replace(/\.md$/, '');
    const { data, content } = matter(
        fs.readFileSync(path.join(BLOG_DIR, file), 'utf8'),
    );
    const wordCount = content.split(/\s+/).filter(Boolean).length;
    const readTime = `${Math.max(1, Math.ceil(wordCount / 220))} min read`;
    return {
        slug,
        title: data.title,
        date: new Date(data.date).toISOString().slice(0, 10),
        summary: data.summary ?? '',
        series: data.series,
        phase: data.phase,
        goal: data.goal,
        prs: data.prs ?? [],
        originalUrl: data.originalUrl ?? data.original_url,
        readTime,
        html: marked.parse(content, {
            async: false,
            renderer: {
                html({ text }) {
                    // Marked does not sanitize raw HTML. Render source HTML as text.
                    return escapeHtml(text);
                },
                link({ href, title, tokens }) {
                    const label = this.parser.parseInline(tokens);
                    const titleAttribute = title ? ` title="${escapeHtml(title)}"` : '';
                    return `<a href="${escapeHtml(safeMarkdownUrl(href))}"${titleAttribute}>${label}</a>`;
                },
                image({ href, title, text }) {
                    const titleAttribute = title ? ` title="${escapeHtml(title)}"` : '';
                    const safeUrl = safeMarkdownUrl(href);
                    if (safeUrl === '#') return escapeHtml(text);
                    return `<img src="${escapeHtml(safeUrl)}" alt="${escapeHtml(text)}"${titleAttribute}>`;
                },
            },
        }),
    };
}

/** All posts, newest first. Drop a .md file into content/blog to publish. */
export function getPosts(): Post[] {
    return fs
        .readdirSync(BLOG_DIR)
        .filter((f) => f.endsWith('.md'))
        .map(read)
        .sort((a, b) => b.date.localeCompare(a.date));
}

export function getPost(slug: string): Post | undefined {
    return getPosts().find((p) => p.slug === slug);
}
