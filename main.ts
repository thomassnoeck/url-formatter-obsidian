import { Plugin } from 'obsidian';
import { EditorView } from '@codemirror/view';
import { Extension } from '@codemirror/state';
import { formatUrl } from './src/formatter';
import { UrlFormatterSettingTab } from './src/settings-tab';
import { UrlFormatterSettings, DEFAULT_SETTINGS, hasValidPatternFields } from './src/types';

/**
 * URL Formatter Plugin for Obsidian
 * Automatically formats pasted URLs into clean Markdown links using custom patterns
 */
export default class UrlFormatterPlugin extends Plugin {
    settings!: UrlFormatterSettings;
    private saveDebounceTimer: number | null = null;

    async onload() {
        await this.loadSettings();
        this.addSettingTab(new UrlFormatterSettingTab(this.app, this));
        this.registerEditorExtension(this.createPasteHandler());
    }

    onunload() {
        // Flush a pending debounced save so the last settings edits are not lost
        if (this.saveDebounceTimer !== null) {
            window.clearTimeout(this.saveDebounceTimer);
            this.saveDebounceTimer = null;
            this.saveSettings();
        }
    }

    createPasteHandler(): Extension {
        return EditorView.domEventHandlers({
            paste: (event, view) => {
                if (view.state.readOnly || event.defaultPrevented) return false;

                const text = event.clipboardData?.getData('text/plain');
                if (!text) return false;

                const link = this.formatUrl(text);
                if (!link) return false;

                view.dispatch(view.state.replaceSelection(link), {
                    userEvent: 'input.paste',
                    scrollIntoView: true
                });
                event.preventDefault();
                return true;
            }
        });
    }

    formatUrl(text: string): string | null {
        return formatUrl(text, this.settings.urlPatterns);
    }

    async loadSettings() {
        const loadedData = await this.loadData();

        const rows = loadedData?.urlPatterns ?? DEFAULT_SETTINGS.urlPatterns;
        this.settings = { urlPatterns: [] };
        if (!Array.isArray(rows)) return;

        for (const row of rows) {
            if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
            // Keep damaged rules editable, but don't apply them until repaired.
            const pattern = hasValidPatternFields(row) ? row : {
                ...row,
                patternEnabled: false,
                pattern: typeof row.pattern === 'string' ? row.pattern : '',
                formatString: typeof row.formatString === 'string' ? row.formatString : '',
                decodeUrl: row.decodeUrl === true,
                replaceCharacters: typeof row.replaceCharacters === 'string' ? row.replaceCharacters : '',
                replacementText: typeof row.replacementText === 'string' ? row.replacementText : ' ',
            };
            this.settings.urlPatterns.push({
                ...pattern,
                name: typeof pattern.name === 'string' ? pattern.name : '',
                patternEnabled: pattern.patternEnabled ?? true,
            });
        }
    }

    /**
     * Saves current settings to Obsidian's data storage
     */
    async saveSettings() {
        await this.saveData(this.settings);
    }

    /**
     * Debounced save to prevent excessive disk writes during rapid user input
     * @param delayMs - Milliseconds to wait before saving (default: 500ms)
     */
    debouncedSaveSettings(delayMs: number = 500) {
        if (this.saveDebounceTimer !== null) {
            window.clearTimeout(this.saveDebounceTimer);
        }
        this.saveDebounceTimer = window.setTimeout(() => {
            this.saveDebounceTimer = null;
            this.saveSettings();
        }, delayMs);
    }
}
