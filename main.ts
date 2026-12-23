import { Plugin } from 'obsidian';
import { EditorView } from '@codemirror/view';
import { Extension } from '@codemirror/state';
import { UrlFormatterSettingTab } from './src/settings-tab';
import { UrlFormatterSettings, UrlPattern, DEFAULT_SETTINGS } from './src/types';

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

/**
 * URL Formatter Plugin for Obsidian
 * Automatically formats pasted URLs into clean Markdown links using custom patterns
 */
export default class UrlFormatterPlugin extends Plugin {
    settings!: UrlFormatterSettings;
    private saveDebounceTimer: number | null = null;

    async onload() {
        console.log('URL Formatter Plugin loaded. Registering paste handler...');

        await this.loadSettings();
        this.addSettingTab(new UrlFormatterSettingTab(this.app, this));
        this.registerEditorExtension(this.createPasteHandler());
    }

    onunload() {
        console.log('URL Formatter Plugin unloaded.');

        // Flush a pending debounced save so the last settings edits are not lost
        if (this.saveDebounceTimer !== null) {
            window.clearTimeout(this.saveDebounceTimer);
            this.saveDebounceTimer = null;
            this.saveSettings();
        }
    }

    createPasteHandler(): Extension {
        const plugin = this;

        return EditorView.domEventHandlers({
            paste: (event: ClipboardEvent, view: EditorView) => {
                try {
                    const pastedText = event.clipboardData?.getData('text');

                    // Check if text was pasted and if it's a valid URL
                    if (pastedText && plugin.isUrl(pastedText)) {
                        const formattedText = plugin.formatUrl(pastedText);

                        if (formattedText) {
                            event.preventDefault();

                            const { from, to } = view.state.selection.main;
                            const newCursorPos = from + formattedText.length;

                            // Dispatch a transaction to replace the selected text with the formatted text
                            // and update the cursor position to the end of the new text
                            view.dispatch({
                                changes: { from, to, insert: formattedText },
                                selection: { anchor: newCursorPos, head: newCursorPos }
                            });
                            return true;
                        }
                    }
                } catch (error) {
                    console.error('URL Formatter Plugin: Error in paste handler:', error);
                }
                return false;
            }
        });
    }

    /**
     * Loads plugin settings from disk with proper deep merge and backward compatibility
     */
    async loadSettings() {
        const loadedData = await this.loadData();

        this.settings = {
            urlPatterns: loadedData?.urlPatterns ?? DEFAULT_SETTINGS.urlPatterns.map(p => ({ ...p }))
        };

        // Ensure backward compatibility for patternEnabled property
        this.settings.urlPatterns = this.settings.urlPatterns.map(pattern => ({
            ...pattern,
            patternEnabled: pattern.patternEnabled ?? true
        }));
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
        if (this.saveDebounceTimer) {
            window.clearTimeout(this.saveDebounceTimer);
        }
        this.saveDebounceTimer = window.setTimeout(() => {
            this.saveDebounceTimer = null;
            this.saveSettings();
        }, delayMs);
    }

    /**
     * Checks if the provided text is a valid URL
     * @param text - The text to validate
     * @returns true if text is a valid URL, false otherwise
     */
    isUrl(text: string): boolean {
        try {
            new URL(text);
            return true;
        } catch (e) {
            return false;
        }
    }

    /**
     * Formats a URL using configured patterns
     * @param url - The URL to format
     * @returns Markdown link with formatted text, or null if no pattern matches
     */
    formatUrl(url: string): string | null {
        // Iterate through each user-defined pattern
        for (const patternConfig of this.settings.urlPatterns) {

            if (patternConfig.patternEnabled === false) continue;

            const formatted = this.formatUrlWithPattern(url, patternConfig);
            if (formatted) return formatted;
        }

        // No pattern matches
        return null;
    }

    /**
     * Applies a single pattern to a URL, ignoring the pattern's enabled state
     * (also used by the settings tab to preview patterns while editing them)
     * @returns Markdown link, or null if the pattern is incomplete, invalid, or does not match
     */
    formatUrlWithPattern(url: string, patternConfig: UrlPattern): string | null {
        if (!patternConfig.pattern || !patternConfig.formatString) return null;

        try {
            const regex = new RegExp(patternConfig.pattern);
            const match = url.match(regex);
            if (!match) return null;

            // Replace $0, $1, $2, etc., with actual capture group values in a single pass
            const formattedDisplayText = patternConfig.formatString.replace(/\$(\d+)/g,
                (token, groupIndex) => Number(groupIndex) < match.length
                    ? formatCapture(match[Number(groupIndex)] ?? '', patternConfig)
                    : token);

            return `[${formattedDisplayText}](${url})`;
        } catch (e) {
            console.error(`URL Formatter Plugin: Invalid regex pattern "${patternConfig.pattern}":`, e);
            return null;
        }
    }
}
