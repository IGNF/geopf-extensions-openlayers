import { test } from "node:test";
import assert from "node:assert/strict";
import LayerPreview, { DEFAULTS_OPTIONS } from "../../../../../src/packages/Controls/CatalogPreview/LayerPreview.js";

test("les options undefined conservent les valeurs par défaut sans écraser les valeurs explicites", () => {
    globalThis.document = {
        createElement () {
            return { setAttribute () {}, append () {}, addEventListener () {} };
        }
    };
    const required = {
        target : { appendChild () {} },
        createLayer () {},
        createBasemap () {},
        resolveLayer () {}
    };
    const preview = new LayerPreview({
        ...required,
        intentDelay : undefined,
        closeDelay : undefined,
        loadTimeout : undefined,
        cacheSize : undefined
    });
    for (const key of ["intentDelay", "closeDelay", "loadTimeout", "cacheSize"]) {
        assert.equal(preview.options[key], DEFAULTS_OPTIONS[key]);
    }
    const custom = new LayerPreview({ ...required, intentDelay : 0, loadTimeout : 250 });
    assert.equal(custom.options.intentDelay, 0);
    assert.equal(custom.options.loadTimeout, 250);
});
