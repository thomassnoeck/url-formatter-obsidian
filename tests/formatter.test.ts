import { describe, expect, it } from 'vitest';
import { formatUrl, formatUrlWithPattern, normalizeUrl } from '../src/formatter';
import type { UrlPattern } from '../src/types';

function formatterFor(patterns: UrlPattern[]) {
    return (text: string) => formatUrl(text, patterns);
}

const TICKET_PATTERN: UrlPattern = {
    name: 'tickets',
    pattern: 'https:\\/\\/([a-z]+)\\.example\\.com\\/([A-Z0-9-]+)',
    formatString: '$2 ($1)',
    patternEnabled: true,
};

const BLANK_PATTERN: UrlPattern = { name: '', pattern: '', formatString: '', patternEnabled: true };

describe('formatUrl', () => {
    it('formats a matching URL into a markdown link', () => {
        const format = formatterFor([TICKET_PATTERN]);
        expect(format('https://acme.example.com/ABC-123'))
            .toBe('[ABC-123 (acme)](https://acme.example.com/ABC-123)');
    });

    it('returns null when no pattern matches', () => {
        const format = formatterFor([TICKET_PATTERN]);
        expect(format('https://unrelated.org/x')).toBeNull();
    });

    it('skips disabled patterns', () => {
        const format = formatterFor([{ ...TICKET_PATTERN, patternEnabled: false }]);
        expect(format('https://acme.example.com/ABC-123')).toBeNull();
    });

    it('skips blank patterns, so a freshly added row does not match every URL', () => {
        const format = formatterFor([BLANK_PATTERN]);
        expect(format('https://google.com')).toBeNull();
    });

    it('skips patterns with an empty format string', () => {
        const format = formatterFor([{ ...TICKET_PATTERN, formatString: '' }]);
        expect(format('https://acme.example.com/ABC-123')).toBeNull();
    });

    it('still applies a valid pattern listed after a blank row', () => {
        const format = formatterFor([BLANK_PATTERN, TICKET_PATTERN]);
        expect(format('https://acme.example.com/ABC-123'))
            .toBe('[ABC-123 (acme)](https://acme.example.com/ABC-123)');
    });

    it('resolves two-digit group references ($10 and up)', () => {
        const format = formatterFor([{
            name: 'many-groups',
            pattern: 'https:\\/\\/(a)(b)(c)(d)(e)(f)(g)(h)(i)(j)(k)\\.example\\.com',
            formatString: '$11$10$1',
            patternEnabled: true,
        }]);
        expect(format('https://abcdefghijk.example.com'))
            .toBe('[kja](https://abcdefghijk.example.com)');
    });

    it('does not re-substitute placeholders inside captured values', () => {
        const format = formatterFor([{
            name: 'dollar-in-url',
            pattern: 'https:\\/\\/example\\.com\\/(x\\$2y)\\/([A-Z])',
            formatString: '$1-$2',
            patternEnabled: true,
        }]);
        expect(format('https://example.com/x$2y/B'))
            .toBe('[x$2y-B](https://example.com/x$2y/B)');
    });

    it('leaves out-of-range group references as literal text', () => {
        const format = formatterFor([{
            name: 'literal-dollar',
            pattern: 'https:\\/\\/shop\\.example\\.com\\/([a-z]+)',
            formatString: '$1 costs $5',
            patternEnabled: true,
        }]);
        expect(format('https://shop.example.com/widget'))
            .toBe('[widget costs $5](https://shop.example.com/widget)');
    });

    it('ignores patterns with an invalid regex instead of throwing', () => {
        const format = formatterFor([
            { name: 'broken', pattern: '(', formatString: '$1', patternEnabled: true },
            TICKET_PATTERN,
        ]);
        expect(format('https://acme.example.com/ABC-123'))
            .toBe('[ABC-123 (acme)](https://acme.example.com/ABC-123)');
    });
});

describe('captured text formatting', () => {
    const slug = { ...TICKET_PATTERN, pattern: 'https://example[.]com/(.+)', formatString: '$1' };

    it('replaces ticket separators without changing template punctuation or the destination', () => {
        const format = formatterFor([{ ...TICKET_PATTERN, formatString: '$1 - $2', replaceCharacters: '-' }]);
        expect(format('https://acme.example.com/PROJ-12345'))
            .toBe('[acme - PROJ 12345](https://acme.example.com/PROJ-12345)');
    });

    it('decodes once before replacing characters in both preview and paste', () => {
        const pattern = { ...slug, decodeUrl: true, replaceCharacters: '-_' };
        const format = formatterFor([pattern]);
        const url = 'https://example.com/John%27s%20caf%C3%A9%2Dmenu_today+%2520';
        const expected = `[John's café menu today+%20](${url})`;
        expect(format(url)).toBe(expected);
        expect(formatUrlWithPattern(url, { ...pattern, patternEnabled: false })).toBe(expected);
    });

    it('leaves legacy patterns untouched', () => {
        const url = 'https://example.com/John%27s-blog_post';
        expect(formatterFor([slug])(url)).toBe(`[John%27s-blog_post](${url})`);
    });

    it('supports literal replacement text, deletion and $0', () => {
        const pattern = { ...slug, pattern: 'a.b', formatString: '$0', replaceCharacters: '.' };
        const url = 'https://example.com/a.b';
        expect(formatterFor([{ ...pattern, replacementText: '$&' }])(url)).toBe(`[a$&b](${url})`);
        expect(formatterFor([{ ...pattern, replacementText: '' }])(url)).toBe(`[ab](${url})`);
    });

    it('keeps malformed escapes intact and still replaces separators', () => {
        const url = 'https://example.com/100%-done';
        expect(formatterFor([{ ...slug, decodeUrl: true, replaceCharacters: '-' }])(url))
            .toBe(`[100% done](${url})`);
    });

    it('keeps decoded brackets and newlines inside a single Markdown label', () => {
        const url = 'https://example.com/a%5D(b)%0A%5Bc';
        expect(formatterFor([{ ...slug, decodeUrl: true }])(url))
            .toBe(`[a\\](b) \\[c](${url})`);
    });
});

describe('formatUrlWithPattern', () => {
    it('applies a single pattern regardless of its enabled state (used by the settings preview)', () => {
        expect(formatUrlWithPattern('https://acme.example.com/ABC-123', { ...TICKET_PATTERN, patternEnabled: false }))
            .toBe('[ABC-123 (acme)](https://acme.example.com/ABC-123)');
    });

    it('returns null for incomplete or non-matching patterns', () => {
        expect(formatUrlWithPattern('https://acme.example.com/ABC-123', BLANK_PATTERN)).toBeNull();
        expect(formatUrlWithPattern('https://unrelated.org/x', TICKET_PATTERN)).toBeNull();
    });
});

describe('normalizeUrl', () => {
    it('accepts an absolute http(s) URL', () => {
        expect(normalizeUrl('https://example.com/path?q=1')).toBe('https://example.com/path?q=1');
    });

    it('rejects plain text', () => {
        expect(normalizeUrl('just some words')).toBeNull();
    });

    it('rejects relative paths', () => {
        expect(normalizeUrl('/browse/ABC-123')).toBeNull();
    });

    it('accepts non-http schemes (current behavior)', () => {
        expect(normalizeUrl('obsidian://open?vault=notes')).toBe('obsidian://open?vault=notes');
    });
});

describe('Markdown destinations', () => {
    it.each(['a)b', 'a(b', 'a)(b', 'a(b(c)'])('protects unmatched parentheses in %s', path => {
        const url = `https://acme.example.com/ABC-123/${path}`;
        expect(formatterFor([TICKET_PATTERN])(url)).toBe(`[ABC-123 (acme)](<${url}>)`);
    });

    it.each(['a(b(c))', 'a%28b%29', 'a%20b?q=1#heading'])('preserves %s verbatim', path => {
        const url = `https://acme.example.com/ABC-123/${path}`;
        expect(formatterFor([TICKET_PATTERN])(url)).toBe(`[ABC-123 (acme)](${url})`);
    });

    it('uses the first enabled match after trimming whitespace', () => {
        const format = formatterFor([
            { ...TICKET_PATTERN, pattern: '^https://acme[.]example[.]com/ABC-123$', formatString: '$0' },
            TICKET_PATTERN,
        ]);
        const url = 'https://acme.example.com/ABC-123';
        expect(format(`  ${url}\n`)).toBe(`[${url}](${url})`);
    });
});

describe('capture edge cases', () => {
    const slug = { ...TICKET_PATTERN, pattern: '^https://example[.]com/(.+)$', formatString: '$1' };

    it.each([
        ['abc]def', 'abc\\]def'],
        ['abc[def', 'abc\\[def'],
        ['a[b]c', 'a\\[b\\]c'],
    ])('escapes raw brackets in %s without changing the template or destination', (path, label) => {
        const url = `https://example.com/${path}`;
        const pattern = { ...slug, formatString: '**$1**' };
        expect(formatUrl(url, [pattern])).toBe(`[**${label}**](${url})`);
    });

    it('escapes brackets introduced by a replacement exactly once', () => {
        const pattern = { ...slug, replaceCharacters: '-', replacementText: '[]' };
        const url = 'https://example.com/a-b';
        expect(formatUrl(url, [pattern])).toBe(`[a\\[\\]b](${url})`);
    });

    it('substitutes an empty string for an unmatched optional group', () => {
        const pattern = { ...slug, pattern: '/item(-sale)?$', formatString: 'Item$1' };
        expect(formatUrl('https://example.com/item', [pattern])).toBe('[Item](https://example.com/item)');
    });

    it('combines the full match, repeated groups and literal dollars in a partial match', () => {
        const pattern = { ...slug, pattern: '([A-Z]+)-(\\d+)', formatString: '$0 / $1 $1 / $$2 USD' };
        const url = 'https://example.com/ABC-42?ref=notes#details';
        expect(formatUrl(url, [pattern])).toBe(`[ABC-42 / ABC ABC / $42 USD](${url})`);
    });

    it.each([
        ['café-🍎', 'café-🍎'],
        ['caf%C3%A9-%F0%9F%8D%8E', 'café-🍎'],
        ['%241-%240', '$1-$0'],
        ['%5D%28other%29%5B', '\\](other)\\['],
    ])('decodes %s only in the label', (input, label) => {
        const url = `https://example.com/${input}`;
        expect(formatUrl(url, [{ ...slug, decodeUrl: true }])).toBe(`[${label}](${url})`);
    });

    it.each([
        ['a---b', '-', ' ', 'a   b'],
        ['a-b', '-', '--', 'a--b'],
        ['a.*+b', '.*+', '_', 'a___b'],
        ['a🍎b', '🍎', 'fruit', 'afruitb'],
    ])('replaces characters literally in %s in one pass', (input, replaceCharacters, replacementText, label) => {
        const url = `https://example.com/${input}`;
        expect(formatUrl(url, [{ ...slug, replaceCharacters, replacementText }])).toBe(`[${label}](${url})`);
    });
});

describe('pattern priority', () => {
    const url = 'https://acme.example.com/ABC-123';
    const first = { ...TICKET_PATTERN, formatString: 'First' };
    const second = { ...TICKET_PATTERN, formatString: 'Second' };

    it.each([
        { formatString: 42 }, { pattern: true }, { replaceCharacters: 12 },
        { replacementText: [] }, { patternEnabled: 'false' }, { decodeUrl: 'false' },
    ])('skips malformed settings %j before a valid match', invalid => {
        const broken = { ...first, ...invalid } as unknown as UrlPattern;
        expect(formatUrlWithPattern(url, broken)).toBeNull();
        expect(formatUrl(url, [broken, second])).toBe(`[Second](${url})`);
    });

    it('leaves the URL alone when there are no patterns', () => {
        expect(formatUrl(url, [])).toBeNull();
    });

    it('changes the result when two matching patterns swap positions', () => {
        expect(formatUrl(url, [first, second])).toBe(`[First](${url})`);
        expect(formatUrl(url, [second, first])).toBe(`[Second](${url})`);
    });

    it('falls back to the next matching pattern when the first is disabled', () => {
        expect(formatUrl(url, [{ ...first, patternEnabled: false }, second])).toBe(`[Second](${url})`);
    });
});
