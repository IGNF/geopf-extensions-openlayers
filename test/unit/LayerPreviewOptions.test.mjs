import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

test("les options undefined conservent les valeurs par défaut sans écraser les valeurs explicites", () => {
    const moduleUrl = new URL("../../src/packages/Controls/CatalogPreview/LayerPreview.js", import.meta.url).href;
    const loader = `data:text/javascript,${encodeURIComponent(`
        export function resolve(specifier, context, nextResolve) {
            if (["ol/Map", "ol/View", "ol/proj"].includes(specifier)) {
                return nextResolve(specifier + ".js", context);
            }
            return nextResolve(specifier, context);
        }
    `)}`;
    const script = `
        import assert from "node:assert/strict";
        const { default: LayerPreview, DEFAULTS_OPTIONS } = await import(${JSON.stringify(moduleUrl)});
        globalThis.document = {
            createElement() {
                return { setAttribute() {}, append() {}, addEventListener() {} };
            }
        };
        const required = {
            target: { appendChild() {} },
            createLayer() {},
            createBasemap() {},
            resolveLayer() {}
        };
        const preview = new LayerPreview({
            ...required,
            intentDelay: undefined,
            closeDelay: undefined,
            loadTimeout: undefined,
            cacheSize: undefined
        });
        for (const key of ["intentDelay", "closeDelay", "loadTimeout", "cacheSize"]) {
            assert.equal(preview.options[key], DEFAULTS_OPTIONS[key]);
        }
        const custom = new LayerPreview({ ...required, intentDelay: 0, loadTimeout: 250 });
        assert.equal(custom.options.intentDelay, 0);
        assert.equal(custom.options.loadTimeout, 250);
    `;
    const result = spawnSync(process.execPath, [
        "--no-warnings", "--experimental-loader", loader, "--input-type=module", "--eval", script
    ], { encoding : "utf8" });
    assert.equal(result.status, 0, result.stderr);
});
