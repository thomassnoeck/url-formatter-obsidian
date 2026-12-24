import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import UrlFormatterPlugin from '../main';
import { DEFAULT_SETTINGS, UrlPattern } from '../src/types';

function createPlugin(patterns: UrlPattern[] = []): UrlFormatterPlugin {
    const plugin = new UrlFormatterPlugin({} as never, {} as never);
    plugin.settings = { urlPatterns: patterns };
    return plugin;
}

describe('loadSettings', () => {
    it('keeps later rules usable when saved rows are malformed', async () => {
        const plugin = createPlugin();
        const valid = DEFAULT_SETTINGS.urlPatterns[0];
        plugin.loadData = async () => ({
            urlPatterns: [null, { ...valid, formatString: 42 }, { ...valid, replaceCharacters: 7 }, valid],
        });

        await plugin.loadSettings();
        expect(plugin.settings.urlPatterns).toMatchObject([
            { patternEnabled: false, formatString: '', pattern: valid.pattern },
            { patternEnabled: false, replaceCharacters: '', formatString: valid.formatString },
            valid,
        ]);
        expect(plugin.formatUrl('https://acme.example.com/ABC-123'))
            .toBe('[ABC-123 (acme)](https://acme.example.com/ABC-123)');
    });

    it('does not throw or activate unrelated defaults for a malformed pattern list', async () => {
        const plugin = createPlugin();
        plugin.loadData = async () => ({ urlPatterns: 'invalid' });
        await plugin.loadSettings();
        expect(plugin.settings.urlPatterns).toEqual([]);
    });

    it('falls back to the default patterns when no data is stored', async () => {
        const plugin = new UrlFormatterPlugin({} as never, {} as never);
        plugin.loadData = async () => null;

        await plugin.loadSettings();

        expect(plugin.settings.urlPatterns).toEqual(DEFAULT_SETTINGS.urlPatterns);

        // The fallback must be a copy: editing settings must not mutate DEFAULT_SETTINGS
        plugin.settings.urlPatterns[0].patternEnabled = false;
        expect(DEFAULT_SETTINGS.urlPatterns[0].patternEnabled).toBe(true);
    });

    it('backfills patternEnabled on patterns saved by older plugin versions', async () => {
        const plugin = new UrlFormatterPlugin({} as never, {} as never);
        plugin.loadData = async () => ({
            urlPatterns: [{ name: 'legacy', pattern: 'p', formatString: 'f' }],
        });

        await plugin.loadSettings();

        expect(plugin.settings.urlPatterns).toEqual([
            { name: 'legacy', pattern: 'p', formatString: 'f', patternEnabled: true },
        ]);
    });
});

describe('plugin lifecycle', () => {
    it('onload completes: settings load and the paste handler builds against real CodeMirror', async () => {
        const plugin = new UrlFormatterPlugin({} as never, {} as never);

        await plugin.onload();

        expect(plugin.settings.urlPatterns.length).toBeGreaterThan(0);
        expect(plugin.createPasteHandler()).toBeDefined();
    });
});

describe('debounced saving', () => {
    beforeEach(() => {
        // The plugin uses window.setTimeout; vitest's node environment has no window
        vi.stubGlobal('window', globalThis);
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it('collapses rapid calls into a single save after the delay', async () => {
        const plugin = createPlugin();
        const saveData = vi.spyOn(plugin, 'saveData').mockResolvedValue(undefined);

        plugin.debouncedSaveSettings();
        plugin.debouncedSaveSettings();
        plugin.debouncedSaveSettings();
        expect(saveData).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(500);
        expect(saveData).toHaveBeenCalledTimes(1);
    });

    it('flushes a pending save on unload instead of losing it', async () => {
        const plugin = createPlugin();
        const saveData = vi.spyOn(plugin, 'saveData').mockResolvedValue(undefined);

        plugin.debouncedSaveSettings();
        plugin.onunload();
        expect(saveData).toHaveBeenCalledTimes(1);

        // The pending timer was cleared: no second save fires later
        await vi.advanceTimersByTimeAsync(1000);
        expect(saveData).toHaveBeenCalledTimes(1);
    });

    it('does not save on unload when nothing is pending', () => {
        const plugin = createPlugin();
        const saveData = vi.spyOn(plugin, 'saveData').mockResolvedValue(undefined);

        plugin.onunload();
        expect(saveData).not.toHaveBeenCalled();
    });

    it('does not save again on unload after the debounce already fired', async () => {
        const plugin = createPlugin();
        const saveData = vi.spyOn(plugin, 'saveData').mockResolvedValue(undefined);

        plugin.debouncedSaveSettings();
        await vi.advanceTimersByTimeAsync(500);
        expect(saveData).toHaveBeenCalledTimes(1);

        plugin.onunload();
        expect(saveData).toHaveBeenCalledTimes(1);
    });
});

describe('settings round trips', () => {
    it('preserves pattern order and priority across a reload', async () => {
        const patterns = ['Z', 'A', 'B'].map(name => ({
            name, pattern: 'example', formatString: name, patternEnabled: true,
        }));
        const plugin = createPlugin(patterns);
        let stored: unknown;
        plugin.saveData = async data => { stored = structuredClone(data); };
        await plugin.saveSettings();

        const reloaded = createPlugin();
        reloaded.loadData = async () => stored;
        await reloaded.loadSettings();
        expect(reloaded.settings.urlPatterns).toEqual(patterns);
        expect(reloaded.formatUrl('https://example.com')).toBe('[Z](https://example.com)');
    });

    it('keeps an intentionally empty pattern list empty', async () => {
        const plugin = createPlugin();
        plugin.loadData = async () => ({ urlPatterns: [] });
        await plugin.loadSettings();
        expect(plugin.settings.urlPatterns).toEqual([]);
    });
});
