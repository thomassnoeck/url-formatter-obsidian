import { App, PluginSettingTab, Setting } from 'obsidian';
import { formatUrlWithPattern, normalizeUrl } from './formatter';
import type UrlFormatterPlugin from '../main';
import type { UrlPattern } from './types';

function regexError(pattern: string): string | null {
    try {
        new RegExp(pattern);
        return null;
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

export class UrlFormatterSettingTab extends PluginSettingTab {
    constructor(app: App, public plugin: UrlFormatterPlugin) {
        super(app, plugin);
    }

    display(): void {
        const { containerEl } = this;
        containerEl.empty();
        this.renderInstructions(containerEl);
        this.plugin.settings.urlPatterns.forEach((pattern, index) => {
            this.renderPatternItem(pattern, index);
        });
        this.renderAddButton(containerEl);
        this.renderSupportButton(containerEl);
    }

    private renderInstructions(containerEl: HTMLElement): void {
        new Setting(containerEl).setName('Custom URL patterns').setHeading();
        containerEl.createEl('p', { text: 'The first enabled pattern that matches a pasted URL determines the link text. Each pattern has:' });

        const ul = containerEl.createEl('ul');
        ul.createEl('li', { text: 'A friendly name for identification.' });
        ul.createEl('li', { text: 'A regular expression (regex) that matches the URL.' });
        const liWithCode = ul.createEl('li');
        liWithCode.appendText('An output format string using ');
        liWithCode.createEl('code', { text: '$0' });
        liWithCode.appendText(' for the full match, and ');
        liWithCode.createEl('code', { text: '$1' });
        liWithCode.appendText(', ');
        liWithCode.createEl('code', { text: '$2' });
        liWithCode.appendText(', etc., for capture groups.');
        ul.createEl('li', { text: 'Use the test field under each pattern to try it on a sample URL and preview the result.' });
    }

    private renderAddButton(containerEl: HTMLElement): void {
        new Setting(containerEl)
            .addButton(button => button
                .setButtonText('Add new pattern')
                .setCta()
                .onClick(async () => {
                    this.plugin.settings.urlPatterns.push({ name: '', pattern: '', formatString: '', patternEnabled: true });
                    await this.plugin.saveSettings();
                    this.display();
                }));
    }

    private renderSupportButton(containerEl: HTMLElement): void {
        const bmcButtonContainer = containerEl.createDiv('url-formatter-bmc-container');

        new Setting(bmcButtonContainer)
            .addButton(button => {
                button.setButtonText('Buy me a coffee ☕')
                    .setClass('mod-cta')
                    .onClick(() => {
                        window.open('https://www.buymeacoffee.com/snoeckie', '_blank');
                    });

                button.buttonEl.addClass('url-formatter-bmc-button');
            });
    }

    private renderPatternItem(pattern: UrlPattern, index: number): void {
        const container = this.containerEl.createDiv('url-formatter-pattern-item');
        const onChange = () => {
            refreshPreview();
            this.plugin.debouncedSaveSettings();
        };

        this.renderPatternHeader(container, pattern, index);
        this.renderRegexSetting(container, pattern, onChange);
        this.renderFormatSetting(container, pattern, onChange);
        this.renderCaptureOptions(container, pattern, onChange);
        const refreshPreview = this.renderPreview(container, pattern);
        this.renderRemoveButton(container, pattern);
    }

    private renderPatternHeader(container: HTMLElement, pattern: UrlPattern, index: number): void {
        const fallbackHeading = `Pattern ${index + 1}`;
        const headingSetting = new Setting(container)
            .setName(pattern.name || fallbackHeading)
            .setHeading()
            .addToggle(toggle => toggle
                .setValue(pattern.patternEnabled)
                .onChange(async value => {
                    pattern.patternEnabled = value;
                    await this.plugin.saveSettings();
                }));

        new Setting(container)
            .setName('Pattern name')
            .setDesc('Give the pattern a name so you can identify its purpose. (e.g., "Blog X", "Jira Ticket", ... )')
            .addText(text => text
                .setPlaceholder('e.g., "example.com"')
                .setValue(pattern.name)
                .onChange(value => {
                    pattern.name = value;
                    headingSetting.setName(value || fallbackHeading);
                    this.plugin.debouncedSaveSettings();
                }));
    }

    private renderRegexSetting(container: HTMLElement, pattern: UrlPattern, onChange: () => void): void {
        const regexSetting = new Setting(container)
            .setName('Regular expression')
            .setDesc('Match the URL with a regular expression. Use \\. for a literal dot.');
        regexSetting.settingEl.addClass('url-formatter-stacked');
        regexSetting.addText(text => {
            text.setPlaceholder('e.g., https:\\/\\/([A-Za-z0-9-]+)\\.example\\.com\\/([A-Z0-9-]+)')
                .setValue(pattern.pattern)
                .onChange(value => {
                    pattern.pattern = value;
                    text.inputEl.classList.toggle('url-formatter-invalid-regex', regexError(value) !== null);
                    onChange();
                });
        });
    }

    private renderFormatSetting(container: HTMLElement, pattern: UrlPattern, onChange: () => void): void {
        const formatSetting = new Setting(container)
            .setName('Output format string')
            .setDesc('Use $0 for the full match and $1, $2, etc. for capture groups.');
        formatSetting.settingEl.addClass('url-formatter-stacked');
        formatSetting.addText(text => {
            text.setPlaceholder('e.g., $2 ($1)')
                .setValue(pattern.formatString)
                .onChange(value => {
                    pattern.formatString = value;
                    onChange();
                });
        });
    }

    private renderCaptureOptions(container: HTMLElement, pattern: UrlPattern, onChange: () => void): void {
        const options = container.createEl('details');
        options.createEl('summary', { text: 'Format captured text' });
        new Setting(options)
            .setName('Decode URL escapes')
            .setDesc("Turn %20 into a space and %27 into an apostrophe before replacing characters.")
            .addToggle(toggle => toggle
                .setValue(pattern.decodeUrl ?? false)
                .onChange(value => {
                    pattern.decodeUrl = value;
                    onChange();
                }));

        new Setting(options)
            .setName('Characters to replace')
            .setDesc('Enter each character once, e.g. -_ for hyphens and underscores. Leave blank to skip.')
            .addText(text => text
                .setPlaceholder('-_')
                .setValue(pattern.replaceCharacters ?? '')
                .onChange(value => {
                    pattern.replaceCharacters = value;
                    onChange();
                }));

        new Setting(options)
            .setName('Replace each with')
            .setDesc('Defaults to one space. Clear the field to remove the characters.')
            .addText(text => text
                .setPlaceholder('Remove characters')
                .setValue(pattern.replacementText ?? ' ')
                .onChange(value => {
                    pattern.replacementText = value;
                    onChange();
                }));
    }

    private renderPreview(container: HTMLElement, pattern: UrlPattern): () => void {
        let testUrl = '';
        const refresh = () => this.updatePreview(preview, pattern, testUrl);

        const testSetting = new Setting(container)
            .setName('Test with a sample URL')
            .setDesc('Try one URL, even while the pattern is disabled. Your sample is never saved.');
        testSetting.settingEl.addClass('url-formatter-stacked');
        testSetting.addTextArea(text => {
            text.inputEl.rows = 2;
            text.setPlaceholder('e.g., https://acme.example.com/ABC-123')
                .onChange(value => {
                    testUrl = value.trim();
                    refresh();
                });
        });

        const preview = container.createDiv('url-formatter-preview');
        refresh();
        return refresh;
    }

    private updatePreview(preview: HTMLElement, pattern: UrlPattern, testUrl: string): void {
        preview.removeClass('is-match', 'is-error');
        const showError = (message: string) => {
            preview.addClass('is-error');
            preview.setText(message);
        };

        if (!testUrl) {
            preview.setText('Enter a test URL above to see a live preview of the result.');
            return;
        }

        const error = regexError(pattern.pattern);
        if (error !== null) {
            showError(`Invalid regular expression: ${error}`);
            return;
        }
        if (!pattern.pattern || !pattern.formatString) {
            preview.setText('Fill in the regular expression and output format string to preview.');
            return;
        }

        const url = normalizeUrl(testUrl);
        if (!url) {
            showError('Enter one absolute URL without spaces or line breaks.');
            return;
        }

        const result = formatUrlWithPattern(url, pattern);
        if (!result) {
            showError('✗ This URL does not match the regular expression.');
            return;
        }
        preview.addClass('is-match');
        preview.setText(`✓ ${result}`);
    }

    private renderRemoveButton(container: HTMLElement, pattern: UrlPattern): void {
        new Setting(container)
            .addButton(button => button
                .setButtonText('Remove pattern')
                .setIcon('trash')
                .setClass('mod-warning')
                .onClick(async () => {
                    this.plugin.settings.urlPatterns = this.plugin.settings.urlPatterns.filter(
                        p => p !== pattern
                    );
                    await this.plugin.saveSettings();
                    this.display();
                }));
    }
}
