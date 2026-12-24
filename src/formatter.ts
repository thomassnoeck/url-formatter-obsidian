import { hasValidPatternFields, type UrlPattern } from './types';

export function normalizeUrl(text: string): string | null {
    const url = text.trim();
    // URL parsing alone accepts spaces and silently removes embedded newlines.
    if (!url || /[\s<>]/.test(url)) return null;
    try {
        new URL(url);
        return url;
    } catch {
        return null;
    }
}

function formatCapture(value: string, pattern: UrlPattern): string {
    if (!pattern.decodeUrl && !pattern.replaceCharacters) return value;

    if (pattern.decodeUrl) {
        try {
            value = decodeURIComponent(value);
        } catch {
            // Keep malformed escapes intact so the pattern still works.
        }
    }

    if (pattern.replaceCharacters) {
        const characters = pattern.replaceCharacters;
        value = Array.from(value, char =>
            characters.includes(char) ? (pattern.replacementText ?? ' ') : char
        ).join('');
    }

    // Decoded text must not close the Markdown label or introduce line breaks.
    return value.replace(/[\r\n\t]+/g, ' ').replace(/[\\[\]]/g, '\\$&');
}

function markdownDestination(url: string): string {
    // Angle brackets preserve unmatched parentheses without changing the URL.
    let depth = 0;
    for (const char of url) {
        if (char === '(') depth++;
        if (char === ')' && --depth < 0) break;
    }
    return depth === 0 ? url : `<${url}>`;
}

// Preview also applies disabled patterns, so only the paste path checks the toggle.
export function formatUrlWithPattern(url: string, pattern: UrlPattern): string | null {
    if (!hasValidPatternFields(pattern) || !pattern.pattern || !pattern.formatString) return null;

    let regex: RegExp;
    try {
        regex = new RegExp(pattern.pattern);
    } catch {
        return null;
    }
    const match = url.match(regex);
    if (!match) return null;

    const label = pattern.formatString.replace(/\$(\d+)/g, (token, groupIndex) => {
        const index = Number(groupIndex);
        return index < match.length ? formatCapture(match[index] ?? '', pattern) : token;
    });
    return `[${label}](${markdownDestination(url)})`;
}

export function formatUrl(text: string, patterns: readonly UrlPattern[]): string | null {
    const url = normalizeUrl(text);
    if (!url) return null;

    for (const pattern of patterns) {
        if (pattern.patternEnabled === false) continue;
        const link = formatUrlWithPattern(url, pattern);
        if (link) return link;
    }
    return null;
}
