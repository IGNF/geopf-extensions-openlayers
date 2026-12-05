import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

test("l'ajout de la couche prévisualisée émet sa durée depuis l'ouverture", () => {
    const moduleUrl = new URL("../../src/packages/Controls/CatalogPreview/LayerPreview.js", import.meta.url).href;
    const mapPreviewStub = `data:text/javascript,${encodeURIComponent(`
        export default class {
            static disposeLayer() {}
            constructor() {}
            show() {}
            whenReady() { return Promise.resolve(); }
            clearLayer() {}
            setView() {}
            dispose() {}
        }
    `)}`;
    const loader = `data:text/javascript,${encodeURIComponent(`
        export function resolve(specifier, context, nextResolve) {
            if (specifier === "./MapPreview.js" && context.parentURL === ${JSON.stringify(moduleUrl)}) {
                return { url: ${JSON.stringify(mapPreviewStub)}, shortCircuit: true };
            }
            if (["ol/Map", "ol/View", "ol/proj"].includes(specifier)) {
                return nextResolve(specifier + ".js", context);
            }
            return nextResolve(specifier, context);
        }
    `)}`;
    const script = `
        import assert from "node:assert/strict";
        const { default: LayerPreview } = await import(${JSON.stringify(moduleUrl)});
        const element = () => ({
            children: [],
            classList: { add() {}, remove() {} },
            append(...children) { this.children.push(...children); },
            setAttribute() {},
            addEventListener() {},
            removeEventListener() {},
            remove() {},
            isConnected: true
        });
        globalThis.document = {
            createElement: element,
            addEventListener() {},
            removeEventListener() {}
        };
        const entry = {
            name: "layer",
            service: "WMTS",
            globalConstraint: { bbox: { left: -5, bottom: 40, right: 10, top: 52 } }
        };
        const events = [];
        const preview = new LayerPreview({
            target: { appendChild() {} },
            createLayer: () => ({}),
            createBasemap() {},
            resolveLayer: id => id === "layer:WMTS" ? entry : undefined,
            onEvent: event => events.push(event)
        });
        preview._activeId = "layer:WMTS";
        preview._lastTrigger = "focus";
        await preview._run("layer:WMTS", "focus", preview._token);
        preview.recordLayerAdd({ name: "layer", service: "WMTS" });
        assert.equal(events.at(-1).type, "add");
        assert.equal(events.at(-1).layerId, "layer:WMTS");
        assert.equal(events.at(-1).trigger, "focus");
        assert.ok(events.at(-1).value >= 0);
        assert.ok(events.at(-1).value <= 10000);

        const count = events.length;
        preview.recordLayerAdd({ name: "other-layer", service: "WMTS" });
        assert.equal(events.length, count);
        preview._openedAt = performance.now() - 10001;
        preview.recordLayerAdd({ name: "layer", service: "WMTS" });
        assert.equal(events.length, count);
        preview._activeId = null;
        preview._openedAt = performance.now();
        preview.recordLayerAdd({ name: "layer", service: "WMTS" });
        assert.equal(events.length, count);
        preview.dispose();
    `;
    const result = spawnSync(process.execPath, [
        "--no-warnings", "--experimental-loader", loader, "--input-type=module", "--eval", script
    ], { encoding : "utf8" });
    assert.equal(result.status, 0, result.stderr);
});
