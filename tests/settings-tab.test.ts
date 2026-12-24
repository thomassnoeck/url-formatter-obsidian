import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import UrlFormatterPlugin from '../main';
import { UrlFormatterSettingTab } from '../src/settings-tab';
import type { UrlFormatterSettings, UrlPattern } from '../src/types';
import type { MockContainer } from './obsidian-mock';

const slug: UrlPattern = {
    name: 'Blog', pattern: 'example[.]com/(.+)', formatString: '$1', patternEnabled: true,
};
const sample = 'Test with a sample URL';
const url = 'https://example.com/John%27s-blog';

function render(patterns = [slug]) {
    const plugin = new UrlFormatterPlugin({} as never, {} as never);
    plugin.settings = { urlPatterns: patterns.map(pattern => ({ ...pattern })) };
    const saves: UrlFormatterSettings[] = [];
    plugin.saveData = async data => { saves.push(structuredClone(data)); };
    const tab = new UrlFormatterSettingTab(plugin.app, plugin);
    tab.display();
    const ui = tab.containerEl as unknown as MockContainer;
    return { ui, plugin, saves };
}

beforeEach(() => {
    vi.stubGlobal('window', globalThis);
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

it('appends a blank enabled pattern without modifying existing settings', async () => {
    const { ui, saves } = render();
    await ui.field('Add new pattern').click();
    expect(saves[0].urlPatterns).toEqual([slug, { name: '', pattern: '', formatString: '', patternEnabled: true }]);
    expect(ui.previews).toHaveLength(2);
    expect(ui.field('Pattern 2').value).toBe(true);
});

it('removes only the selected duplicate and keeps the remaining order', async () => {
    const other = { ...slug, name: 'Other' };
    const { ui, saves } = render([slug, other, slug]);
    await ui.field('Remove pattern').click();
    expect(saves[0].urlPatterns).toEqual([other, slug]);
    expect(ui.previews).toHaveLength(2);
});

it('updates the heading and restores the fallback when the name is cleared', () => {
    const { ui } = render();
    const heading = ui.field('Blog');
    ui.field('Pattern name').change('Articles');
    expect(heading.name).toBe('Articles');
    ui.field('Pattern name').change('');
    expect(heading.name).toBe('Pattern 1');
});

it('keeps disabled rules editable and previewable without formatting pastes', async () => {
    const configured = { ...slug, decodeUrl: true, replaceCharacters: '-' };
    const { ui, plugin, saves } = render([configured]);
    await ui.field('Blog').change(false);
    ui.field(sample).change(url);
    expect(ui.previews[0].text).toBe(`✓ [John's blog](${url})`);
    expect(plugin.formatUrl(url)).toBeNull();
    expect(saves[0].urlPatterns).toEqual([{ ...configured, patternEnabled: false }]);
    await ui.field('Blog').change(true);
    expect(saves[1].urlPatterns).toEqual([configured]);
});

it('refreshes only the edited preview and saves the latest changes once on unload', async () => {
    const { ui, plugin, saves } = render([slug, slug]);
    ui.field(sample).change(url);
    ui.field(sample, 1).change(url);
    ui.field('Decode URL escapes', 1).change(true);
    ui.field('Characters to replace', 1).change('-');
    ui.field('Replace each with', 1).change(' / ');
    ui.field('Output format string', 1).change('Post $1');
    expect(ui.previews[0].text).toBe(`✓ [John%27s-blog](${url})`);
    expect(ui.previews[1].text).toBe(`✓ [Post John's / blog](${url})`);
    expect(saves).toHaveLength(0);
    plugin.onunload();
    await vi.advanceTimersByTimeAsync(1000);
    expect(saves).toEqual([{ urlPatterns: [slug, {
        ...slug, decodeUrl: true, replaceCharacters: '-', replacementText: ' / ', formatString: 'Post $1',
    }] }]);
});

it('never saves a sample URL, even during a later settings change', async () => {
    const { ui, saves } = render();
    ui.field(sample).change(url);
    await vi.advanceTimersByTimeAsync(1000);
    expect(saves).toHaveLength(0);
    await ui.field('Blog').change(false);
    expect(saves).toEqual([{ urlPatterns: [{ ...slug, patternEnabled: false }] }]);
});

it('clears regex errors after correction and renders the new match', () => {
    const { ui } = render();
    const regex = ui.field('Regular expression');
    const preview = ui.previews[0];
    ui.field(sample).change(url);
    regex.change('(');
    expect(regex.inputEl.classes.has('url-formatter-invalid-regex')).toBe(true);
    expect(preview.text).toContain('Invalid regular expression');
    expect([...preview.classes]).toEqual(['is-error']);
    regex.change('(blog)$');
    expect(regex.inputEl.classes.size).toBe(0);
    expect(preview.text).toBe(`✓ [blog](${url})`);
    expect([...preview.classes]).toEqual(['is-match']);
});

it('rejects mixed text in preview and resets feedback when cleared', () => {
    const { ui } = render();
    const input = ui.field(sample);
    const preview = ui.previews[0];
    input.change(`  ${url}\n`);
    expect(preview.text).toBe(`✓ [John%27s-blog](${url})`);
    input.change(url + '\nnotes');
    expect([...preview.classes]).toEqual(['is-error']);
    input.change('');
    expect(preview.classes.size).toBe(0);
    expect(preview.text).not.toContain(url);
});
