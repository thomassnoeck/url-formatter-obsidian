import { EditorSelection, EditorState, type TransactionSpec } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { expect, it, vi } from 'vitest';
import UrlFormatterPlugin from '../main';
import { DEFAULT_SETTINGS } from '../src/types';

const url = 'https://acme.example.com/ABC-123';
const link = `[ABC-123 (acme)](${url})`;

function paste(text: string | null, readOnly = false, defaultPrevented = false) {
    const plugin = new UrlFormatterPlugin({} as never, {} as never);
    plugin.settings = DEFAULT_SETTINGS;
    const handlers = vi.spyOn(EditorView, 'domEventHandlers');
    plugin.createPasteHandler();
    const handler = handlers.mock.calls[0][0].paste!;
    handlers.mockRestore();

    let state = EditorState.create({
        doc: 'old | ',
        selection: EditorSelection.create([EditorSelection.range(0, 3), EditorSelection.cursor(6)]),
        extensions: [EditorState.allowMultipleSelections.of(true), EditorState.readOnly.of(readOnly)],
    });
    const dispatch = vi.fn((...specs: TransactionSpec[]) => {
        state = state.update(...specs).state;
    });
    const view = { state, dispatch } as unknown as EditorView;
    const preventDefault = vi.fn();
    const event = { clipboardData: text === null ? null : { getData: () => text }, preventDefault, defaultPrevented } as unknown as ClipboardEvent;
    const handled = handler.call(view, event, view);
    return { handled, preventDefault, dispatch, state };
}

it('replaces every selection in one paste and leaves a cursor after each link', () => {
    const { state, handled, preventDefault, dispatch } = paste(url);
    expect(handled).toBe(true);
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(dispatch).toHaveBeenCalledOnce();
    expect(state.doc.toString()).toBe(`${link} | ${link}`);
    expect(state.selection.ranges.map(r => r.head)).toEqual([link.length, state.doc.length]);
});

it('trims surrounding clipboard whitespace before matching and inserting', () => {
    expect(paste(` \t${url}\r\n`).state.doc.toString()).toBe(`${link} | ${link}`);
});

it.each([null, url + '\n' + url, '', 'plain text', 'https://unrelated.org', url + ' notes', url + '\nnotes', url + '\tmore', url + ' ' + url])(
    'leaves ordinary paste untouched for %j', text => {
        const { handled, preventDefault, dispatch } = paste(text);
        expect(handled).toBe(false);
        expect(preventDefault).not.toHaveBeenCalled();
        expect(dispatch).not.toHaveBeenCalled();
    });

it('respects read-only editors', () => {
    expect(paste(url, true).dispatch).not.toHaveBeenCalled();
});

it('respects a paste already handled by another extension', () => {
    const { handled, preventDefault, dispatch } = paste(url, false, true);
    expect(handled).toBe(false);
    expect(preventDefault).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
});
