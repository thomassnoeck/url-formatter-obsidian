/**
 * Minimal stand-in for the 'obsidian' package, which ships type definitions only
 * (the real API is injected by the Obsidian app at runtime). Aliased in
 * vitest.config.ts so plugin code can be imported and tested in Node.
 */
export class Plugin {
    constructor(..._args: unknown[]) {}

    async loadData(): Promise<unknown> {
        return null;
    }

    async saveData(_data: unknown): Promise<void> {}

    addSettingTab(_tab: unknown): void {}

    registerEditorExtension(_extension: unknown): void {}
}

// Keep each tab's controls and previews in rendering order. No browser DOM required.
export class MockContainer {
    fields: Setting[] = [];
    previews: MockContainer[] = [];
    classes = new Set<string>();
    text = '';
    rows = 0;

    empty() {
        this.fields = [];
        this.previews = [];
    }

    field(name: string, index = 0): Setting {
        const field = this.fields.filter(item => item.name === name)[index];
        if (!field) throw new Error(`Missing field ${name} at index ${index}`);
        return field;
    }

    createDiv(cssClass: string) {
        if (cssClass !== 'url-formatter-preview') return this;
        const preview = new MockContainer();
        this.previews.push(preview);
        return preview;
    }

    createEl() { return this; }
    appendText() {}
    setText(text: string) { this.text = text; }
    addClass(name: string) { this.classes.add(name); }
    removeClass(...names: string[]) { names.forEach(name => this.classes.delete(name)); }
    classList = {
        toggle: (name: string, enabled: boolean) => enabled ? this.addClass(name) : this.removeClass(name),
    };
}

export class PluginSettingTab {
    containerEl = new MockContainer();
    constructor(..._args: unknown[]) {}
}

export class Setting {
    name = '';
    value?: string | boolean;
    settingEl = new MockContainer();
    inputEl = new MockContainer();
    buttonEl = new MockContainer();
    change!: (value: string | boolean) => void | Promise<void>;
    click!: () => void | Promise<void>;

    constructor(container: MockContainer) {
        container.fields.push(this);
    }

    setName(name: string) { this.name = name; return this; }
    setValue(value: string | boolean) { this.value = value; return this; }
    setButtonText(name: string) { return this.setName(name); }
    setHeading() { return this; }
    setDesc() { return this; }
    setPlaceholder() { return this; }
    setClass() { return this; }
    setCta() { return this; }
    setIcon() { return this; }

    addText(setup: (control: Setting) => void) { setup(this); return this; }
    addToggle = this.addText;
    addButton = this.addText;
    addTextArea = this.addText;
    onChange(handler: Setting['change']) { this.change = handler; return this; }
    onClick(handler: Setting['click']) { this.click = handler; return this; }
}
