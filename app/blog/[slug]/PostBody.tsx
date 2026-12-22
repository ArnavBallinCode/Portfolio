'use client';

import { useEffect, useRef } from 'react';

const COPY_BUTTON_CLASS = [
    'absolute right-2 top-2 z-10 rounded-md border border-border bg-background/85 px-2 py-1',
    'font-mono text-[10px] uppercase tracking-wider text-muted-foreground shadow-sm backdrop-blur',
    'cursor-pointer opacity-0 transition hover:text-foreground',
    'focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
    'group-hover:opacity-100 group-focus-within:opacity-100 max-sm:opacity-100',
    'data-[state=copied]:text-emerald-600 dark:data-[state=copied]:text-emerald-400',
    'data-[state=error]:text-red-600 dark:data-[state=error]:text-red-400',
].join(' ');

async function copyText(text: string): Promise<boolean> {
    if (navigator.clipboard && window.isSecureContext) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch {
            // Fall through to the legacy path below.
        }
    }

    const area = document.createElement('textarea');
    try {
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        return document.execCommand('copy');
    } catch {
        return false;
    } finally {
        area.remove();
    }
}

/** Renders post HTML and adds a copy button to every code block. */
export function PostBody({ html }: { html: string }) {
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const root = ref.current;
        if (!root) return;

        const cleanups: Array<() => void> = [];
        for (const pre of root.querySelectorAll('pre')) {
            // Development StrictMode runs effects twice; skip blocks already enhanced.
            if (pre.parentElement?.dataset.copyBlock === 'true') continue;

            const wrapper = document.createElement('div');
            wrapper.dataset.copyBlock = 'true';
            wrapper.className = 'group relative';

            const button = document.createElement('button');
            button.type = 'button';
            button.className = COPY_BUTTON_CLASS;
            button.textContent = 'Copy';
            button.setAttribute('aria-label', 'Copy code to clipboard');
            button.setAttribute('aria-live', 'polite');

            pre.replaceWith(wrapper);
            wrapper.append(pre, button);

            let resetTimer: number | undefined;

            let disposed = false;
            const onCopy = async () => {
                const code = pre.querySelector('code')?.textContent ?? pre.textContent ?? '';
                const copied = await copyText(code.replace(/\s+$/, ''));

                if (disposed) return;
                button.textContent = copied ? 'Copied' : 'Failed';
                button.dataset.state = copied ? 'copied' : 'error';

                if (resetTimer) window.clearTimeout(resetTimer);
                resetTimer = window.setTimeout(() => {
                    button.textContent = 'Copy';
                    delete button.dataset.state;
                }, 1600);
            };
            button.addEventListener('click', onCopy);
            cleanups.push(() => {
                disposed = true;
                button.removeEventListener('click', onCopy);
                if (resetTimer !== undefined) window.clearTimeout(resetTimer);
                if (wrapper.parentNode) wrapper.replaceWith(pre);
            });
        }
        return () => cleanups.forEach((cleanup) => cleanup());
    }, [html]);

    return (
        <div
            ref={ref}
            className="prose-body mt-10"
            dangerouslySetInnerHTML={{ __html: html }}
        />
    );
}
