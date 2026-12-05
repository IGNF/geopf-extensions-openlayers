import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

test("le pont optionnel des détails gère les lignes dynamiques et son cycle de vie", () => {
    const moduleUrl = new URL("../../src/packages/Controls/CatalogPreview/CatalogPreview.js", import.meta.url).href;
    const mock = `data:text/javascript,${encodeURIComponent(`
        export const toLonLat = () => {};
        export const getPointResolution = () => {};
        export default class {
            constructor(options) { Object.assign(this, options); this.calls = []; }
            setMap() {}
            open(...args) { this.calls.push(["open", ...args]); }
            close(...args) { this.calls.push(["close", ...args]); }
            recordLayerAdd(...args) { this.calls.push(["recordLayerAdd", ...args]); }
            dispose() { this.disposed = true; }
        }
    `)}`;
    const loader = `data:text/javascript,${encodeURIComponent(`
        export function resolve(specifier, context, nextResolve) {
            if (context.parentURL === ${JSON.stringify(moduleUrl)}) {
                return { url: ${JSON.stringify(mock)}, shortCircuit: true };
            }
            return nextResolve(specifier, context);
        }
    `)}`;
    const script = `
        import assert from "node:assert/strict";
        globalThis.window = {};
        globalThis.document = {
            createElement() {
                return { remove() { this.removed = true; } };
            }
        };
        const { default: CatalogPreview } = await import(${JSON.stringify(moduleUrl)});
        const listeners = new Map();
        const container = {
            listeners: new Map(),
            addEventListener(type, fn) { this.listeners.set(type, fn); },
            removeEventListener(type, fn) {
                if (this.listeners.get(type) === fn) this.listeners.delete(type);
            }
        };
        const events = [];
        const catalog = {
            layersList: { layer: {} },
            getContainer: () => container,
            getLayer: name => name === "blocked" ? { preview: { disabled: true } } : {},
            on(type, fn) {
                if (!listeners.has(type)) listeners.set(type, new Set());
                listeners.get(type).add(fn);
            },
            un(type, fn) { listeners.get(type).delete(fn); },
            dispatchEvent(event) {
                events.push(event);
                for (const fn of listeners.get(event.type) || []) fn(event);
            }
        };
        function row(layerId) {
            const detail = {
                children: [],
                querySelector: () => detail.children.find(child => !child.removed),
                appendChild(child) { detail.children.push(child); }
            };
            const row = {
                querySelector(selector) {
                    return selector === "input[data-layer]" ? { dataset: { layer: layerId } } : detail;
                }
            };
            const button = {
                pressed: "true",
                closest: () => row,
                getAttribute() { return this.pressed; }
            };
            return { detail, button, target: { closest: () => button } };
        }
        const disabled = new CatalogPreview({ catalog, hoverBridge: false });
        disabled.setMap({});
        assert.equal(container.listeners.has("click"), false);
        disabled.setMap(null);

        const preview = new CatalogPreview({ catalog, collapseBridge: true });
        preview.setMap({});
        const layerPreview = preview.getLayerPreview();
        const firstListener = container.listeners.get("click");
        catalog.dispatchEvent({ type: "catalog:loaded" });
        assert.equal(container.listeners.get("click"), firstListener);
        const addedLayer = { type: "catalog:layer:add", name: "first", service: "WMTS" };
        catalog.dispatchEvent(addedLayer);
        assert.deepEqual(layerPreview.calls.at(-1), ["recordLayerAdd", addedLayer]);
        const click = target => container.listeners.get("click")({ target });
        click({ closest: () => null });
        const first = row("first:WMTS");
        click(first.target);
        assert.equal(events.at(-1).type, "catalog:row:expand");
        assert.equal(events.at(-1).layerId, "first:WMTS");
        assert.equal(events.at(-1).target, first.detail.children[0]);
        assert.deepEqual(layerPreview.calls.at(-1), [
            "open", "first:WMTS", { trigger: "inline", target: first.detail.children[0] }
        ]);
        const callCount = layerPreview.calls.length;
        catalog.dispatchEvent({ type: "catalog:hover:enter", layerId: "first:WMTS", target: {} });
        catalog.dispatchEvent({ type: "catalog:hover:leave" });
        assert.equal(layerPreview.calls.length, callCount);

        const second = row("second:WMTS");
        click(second.target);
        assert.equal(events.at(-2).type, "catalog:row:collapse");
        assert.equal(events.at(-1).layerId, "second:WMTS");
        first.button.pressed = "false";
        const beforeInactiveClose = layerPreview.calls.length;
        click(first.target);
        assert.equal(layerPreview.calls.length, beforeInactiveClose);
        second.button.pressed = "false";
        click(second.target);
        assert.deepEqual(layerPreview.calls.at(-1), ["close"]);
        second.button.pressed = "true";
        click(second.target);
        assert.equal(second.detail.children.length, 1);

        const blocked = row("blocked:WMTS");
        click(blocked.target);
        assert.equal(events.at(-1).type, "catalog:row:collapse");
        assert.equal(blocked.detail.children.length, 0);
        assert.deepEqual(layerPreview.calls.at(-1), ["close"]);
        const callsBeforeBlockedExpand = layerPreview.calls.length;
        catalog.dispatchEvent({ type: "catalog:row:expand", layerId: "blocked:WMTS", target: {} });
        assert.deepEqual(layerPreview.calls.slice(callsBeforeBlockedExpand), [["close"]]);
        assert.equal(preview._inlineTarget, null);
        first.button.pressed = "true";
        click(first.target);
        assert.equal(events.at(-1).layerId, "first:WMTS");

        preview.setMap(null);
        assert.equal(container.listeners.has("click"), false);
        assert.equal(layerPreview.disposed, true);
        assert.equal(first.detail.children[0].removed, true);
        assert.equal(second.detail.children[0].removed, true);
        preview.setMap({});
        assert.notEqual(container.listeners.get("click"), firstListener);
        first.button.pressed = "true";
        click(first.target);
        assert.equal(first.detail.children.length, 2);
        assert.equal(events.at(-1).layerId, "first:WMTS");
        preview.setMap(null);
    `;
    const result = spawnSync(process.execPath, [
        "--no-warnings", "--experimental-loader", loader, "--input-type=module", "--eval", script
    ], { encoding : "utf8" });
    assert.equal(result.status, 0, result.stderr);
});
