import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

test("en cas d'erreur, seule la couche de fond reste affichée", () => {
    const moduleUrl = new URL("../../src/packages/Controls/CatalogPreview/LayerPreview.js", import.meta.url).href;
    const mock = `data:text/javascript,${encodeURIComponent(`
        export default class MapPreview {
            static disposeLayer() {}
            constructor({ basemap }) { this.basemap = basemap; this.layer = null; }
            updateSize() {}
            show(layer, view) { this.layer = layer; this.view = view; }
            setView(view) { this.view = view; }
            clearLayer() { this.layer = null; }
            whenReady() {
                if (this.layer.pending) {
                    return new Promise((resolve, reject) => { this.reject = reject; });
                }
                return this.layer.fail ? Promise.reject({ code: "load" }) : Promise.resolve();
            }
        }
    `)}`;
    const loader = `data:text/javascript,${encodeURIComponent(`
        export function resolve(specifier, context, nextResolve) {
            if (specifier === "./MapPreview.js") {
                return { url: ${JSON.stringify(mock)}, shortCircuit: true };
            }
            return nextResolve(specifier, context);
        }
    `)}`;
    const script = `
        import assert from "node:assert/strict";
        const { default: LayerPreview } = await import(${JSON.stringify(moduleUrl)});
        globalThis.document = {
            addEventListener() {},
            removeEventListener() {},
            createElement() {
                return {
                    isConnected: true,
                    classList: { add() {}, remove() {} },
                    setAttribute() {}, append() {}, addEventListener() {}
                };
            }
        };
        const basemap = {};
        const current = { center: [2, 48], scaleDenominator: 50000 };
        const events = [];
        const preview = new LayerPreview({
            target: { appendChild() {} },
            createBasemap: () => basemap,
            createLayer: entry => {
                if (entry.name === "factory") throw new Error("factory");
                return { fail: entry.name === "failed", pending: entry.name === "pending" };
            },
            resolveLayer: id => {
                if (id === "unknown") return undefined;
                if (id === "no-view") return { name: id };
                return {
                    name: id,
                    globalConstraint: { bbox: { left: -5, bottom: 40, right: 10, top: 52 } },
                    preview: id === "editorial" ? { zone: { center: [2.3522, 48.8566], scaleDenominator: 5000 } } :
                        id === "outside-editorial" ? { zone: { center: [11, 48], scaleDenominator: 5000 } } :
                        id === "invalid-editorial" ? { zone: { center: [2, 48], scaleDenominator: 0 } } : undefined
                };
            },
            getCurrentView: () => current,
            zones: undefined,
            onEvent: event => events.push(event)
        });
        for (const id of ["unknown", "no-view", "factory", "failed"]) {
            await preview._run(id, "focus", preview._token);
            assert.equal(events.at(-1).type, "error");
            assert.equal(preview._mapPreview.basemap, basemap);
            assert.equal(preview._mapPreview.layer, null);
            assert.deepEqual(preview._mapPreview.view.center, current.center);
        }
        await preview._run("success", "focus", preview._token);
        assert.equal(events.at(-1).type, "ready");
        assert.notEqual(preview._mapPreview.layer, null);

        await preview._run("editorial", "focus", preview._token);
        assert.equal(events.at(-1).type, "ready");
        assert.equal(events.at(-1).mode, "editorial");
        assert.deepEqual(preview._mapPreview.view.center, [2.3522, 48.8566]);
        assert.equal(preview._mapPreview.view.scaleDenominator, 5000);
        await preview._run("outside-editorial", "focus", preview._token);
        assert.equal(events.at(-2).type, "warning");
        assert.equal(events.at(-2).code, "preview-outside-bbox");
        assert.equal(events.at(-1).mode, "current");
        assert.deepEqual(preview._mapPreview.view.center, current.center);
        await preview._run("invalid-editorial", "focus", preview._token);
        assert.equal(events.at(-1).code, "invalid-preview");

        const pending = preview._run("pending", "focus", preview._token);
        preview._token++;
        const activeLayer = {};
        preview._mapPreview.layer = activeLayer;
        preview._mapPreview.reject({ code: "load" });
        await pending;
        assert.equal(preview._mapPreview.layer, activeLayer);

        preview.options.getCurrentView = () => null;
        const firstDefaultZone = preview.options.zones[0];
        assert.equal(firstDefaultZone.id, "paris");
        await preview._run("unknown", "focus", preview._token);
        assert.deepEqual(preview._mapPreview.view, { center: firstDefaultZone.center, scaleDenominator: 50000 });
        await preview._run("reference", "focus", preview._token);
        assert.equal(events.at(-1).mode, "reference-zone");
        assert.deepEqual(preview._mapPreview.view.center, firstDefaultZone.center);
        assert.equal(preview._mapPreview.view.scaleDenominator, 50000);
        preview.options.zones = [];
        await preview._run("no-zones", "focus", preview._token);
        assert.equal(events.at(-1).mode, "bbox-center");

        const bubble = { appendChild() {} };
        const detail = { appendChild(node) { this.child = node; } };
        preview.open("same-layer", { trigger: "pointer", target: bubble });
        const token = preview._token;
        preview.open("same-layer", { trigger: "inline", target: detail });
        assert.equal(preview._host, detail);
        assert.equal(detail.child, preview._dom.root);
        assert.ok(preview._token > token);
        const inlineToken = preview._token;
        preview.open("same-layer", { trigger: "inline", target: detail });
        assert.equal(preview._token, inlineToken);
        preview.close();

        const runs = [];
        const disabledEvents = [];
        const guarded = new LayerPreview({
            target: { appendChild() {} },
            createBasemap: () => { throw new Error("must not create a basemap"); },
            createLayer: () => { throw new Error("must not create a layer"); },
            resolveLayer: id => ({
                preview: id === "blocked" ? { disabled: true, zone: { center: [2, 48], scaleDenominator: 5000 } } :
                    id === "enabled" ? { disabled: false } : undefined
            }),
            intentDelay: 10,
            onEvent: event => disabledEvents.push(event)
        });
        guarded._run = id => runs.push(id);
        for (const trigger of ["pointer", "focus", "inline"]) {
            guarded.open("blocked", { trigger });
        }
        await new Promise(resolve => setTimeout(resolve, 30));
        assert.deepEqual(runs, []);
        assert.deepEqual(disabledEvents, []);
        assert.equal(guarded._mapPreview, null);
        assert.equal(guarded._activeId, null);
        guarded.open("enabled", { trigger: "pointer" });
        guarded.open("blocked", { trigger: "focus" });
        await new Promise(resolve => setTimeout(resolve, 30));
        assert.deepEqual(runs, []);
        assert.equal(guarded._activeId, null);
        guarded.open("enabled", { trigger: "focus" });
        await new Promise(resolve => setTimeout(resolve, 30));
        assert.deepEqual(runs, ["enabled"]);
        guarded.open("blocked", { trigger: "inline" });
        assert.equal(guarded._activeId, null);
        guarded.open("default", { trigger: "focus" });
        await new Promise(resolve => setTimeout(resolve, 30));
        assert.deepEqual(runs, ["enabled", "default"]);
        guarded.close();
    `;
    const result = spawnSync(process.execPath, [
        "--no-warnings", "--experimental-loader", loader, "--input-type=module", "--eval", script
    ], { encoding : "utf8" });
    assert.equal(result.status, 0, result.stderr);
});
