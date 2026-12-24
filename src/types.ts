export interface UrlPattern {
    name: string;
    pattern: string;
    formatString: string;
    patternEnabled: boolean;
    decodeUrl?: boolean;
    replaceCharacters?: string;
    replacementText?: string;
}

export interface UrlFormatterSettings {
    urlPatterns: UrlPattern[];
}

// Older settings may omit the toggle and all capture transformations.
export function hasValidPatternFields(row: Partial<UrlPattern>): boolean {
    return typeof row.pattern === 'string'
        && typeof row.formatString === 'string'
        && (row.patternEnabled == null || typeof row.patternEnabled === 'boolean')
        && (row.decodeUrl == null || typeof row.decodeUrl === 'boolean')
        && (row.replaceCharacters == null || typeof row.replaceCharacters === 'string')
        && (row.replacementText == null || typeof row.replacementText === 'string');
}

export const DEFAULT_SETTINGS: UrlFormatterSettings = {
    urlPatterns: [
        {
            name: 'Tickets per company',
            pattern: 'https:\\/\\/([A-Za-z0-9-]+)\\.example\\.com\\/([A-Z0-9-]+)',
            formatString: '$2 ($1)', // Example output: ABC-123 (company) (if URL is company.example.com/ABC-123)
            patternEnabled: true,
        },
    ]
};
