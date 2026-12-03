import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

const moduleUrl = new URL("../../src/packages/Controls/CatalogPreview/MapPreview.js", import.meta.url).href;
const loader = `data:text/javascript,${encodeURIComponent(`
    export function resolve(specifier, context, nextResolve) {
        if (["ol/Map", "ol/View", "ol/proj"].includes(specifier)) {
            return nextResolve(specifier + ".js", context);
        }
        return nextResolve(specifier, context);
    }
`)}`;

function runScript (script) {
    const result = spawnSync(process.execPath, [
        "--no-warnings", "--experimental-loader", loader, "--input-type=module", "--eval", script
    ], { encoding : "utf8" });
    assert.equal(result.status, 0, result.stderr);
}

test("la résolution de l'aperçu conserve l'échelle aux différentes latitudes", () => {
    const script = `
        import assert from "node:assert/strict";
        import View from "ol/View.js";
        import { fromLonLat } from "ol/proj.js";
        const { default: MapPreview } = await import(${JSON.stringify(moduleUrl)});
        const preview = Object.create(MapPreview.prototype);
        preview.view = new View();
        const reference = new View();
        for (const lat of [0, 48.85, -61, 85]) {
            for (const scale of [1000, 50000, 1000000]) {
                const center = [2, lat];
                preview.setView({ center, scaleDenominator: scale });
                const expected = scale * 0.00028 / Math.cos(lat * Math.PI / 180);
                reference.setCenter(fromLonLat(center));
                reference.setResolution(expected);
                assert.deepEqual(preview.view.getCenter(), reference.getCenter());
                assert.ok(Math.abs(preview.view.getResolution() / expected - 1) < 1e-12);
            }
        }
    `;
    runScript(script);
});

test("le cache libère les couches et leurs sources à l'éviction et à la fermeture", () => {
    const cacheUrl = new URL("../../src/packages/Controls/CatalogPreview/LruCache.js", import.meta.url).href;
    const script = `
        import assert from "node:assert/strict";
        const { default: MapPreview } = await import(${JSON.stringify(moduleUrl)});
        const { default: LruCache } = await import(${JSON.stringify(cacheUrl)});
        const disposed = [];
        const layer = name => ({
            getSource: () => ({ dispose: () => disposed.push(name + "-source") }),
            dispose: () => disposed.push(name + "-layer")
        });
        const cache = new LruCache(1, MapPreview.disposeLayer);
        cache.set("first", layer("first"));
        cache.set("second", layer("second"));
        assert.deepEqual(disposed, ["first-source", "first-layer"]);
        cache.clear();
        assert.deepEqual(disposed, ["first-source", "first-layer", "second-source", "second-layer"]);
    `;
    runScript(script);
});
