import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

test("construit la configuration depuis le catalogue lorsque Gp.Config est absente", () => {
    const moduleUrl = new URL("../../src/packages/Controls/CatalogPreview/CatalogPreview.js", import.meta.url).href;
    const configUrl = new URL("../../src/packages/Utils/Config.js", import.meta.url).href;
    const layerConfigUrl = new URL("../../src/packages/Utils/LayerConfigUtils.js", import.meta.url).href;
    const stub = (source) => `data:text/javascript,${encodeURIComponent(source)}`;
    const dependencies = {
        css : stub("export default {};"),
        control : stub("export default class { constructor(options) { this.element = options.element; } setMap() {} }"),
        proj : stub("export const toLonLat = () => [0, 0]; export const getPointResolution = () => 1;"),
        layerUtils : stub("export default {};"),
        tms : stub("export default {};"),
        layer : stub("export default class {};"),
        layerPreview : stub("export default class {};")
    };
    const loader = `data:text/javascript,${encodeURIComponent(`
        export function resolve(specifier, context, nextResolve) {
            if (context.parentURL === ${JSON.stringify(moduleUrl)}) {
                if (specifier.endsWith(".css")) return { url: ${JSON.stringify(dependencies.css)}, shortCircuit: true };
                if (specifier === "../Control") return { url: ${JSON.stringify(dependencies.control)}, shortCircuit: true };
                if (specifier === "ol/proj") return { url: ${JSON.stringify(dependencies.proj)}, shortCircuit: true };
                if (specifier === "../../Utils/Config") return { url: ${JSON.stringify(configUrl)}, shortCircuit: true };
                if (specifier === "../../Utils/LayerConfigUtils") return { url: ${JSON.stringify(layerConfigUrl)}, shortCircuit: true };
                if (specifier === "../../Utils/LayerUtils.js") return { url: ${JSON.stringify(dependencies.layerUtils)}, shortCircuit: true };
                if (specifier.startsWith("../../Layers/")) return { url: ${JSON.stringify(dependencies.layer)}, shortCircuit: true };
                if (specifier === "./LayerPreview.js") return { url: ${JSON.stringify(dependencies.layerPreview)}, shortCircuit: true };
            }
            if (context.parentURL === ${JSON.stringify(layerConfigUrl)} && specifier === "./TMS.json") {
                return { url: ${JSON.stringify(dependencies.tms)}, shortCircuit: true };
            }
            return nextResolve(specifier, context);
        }
    `)}`;
    const script = `
        import assert from "node:assert/strict";
        globalThis.window = {};
        globalThis.document = { createElement: () => ({}) };
        const { default: Config } = await import(${JSON.stringify(configUrl)});
        assert.equal(Config.isConfigLoaded(), false);
        const { default: CatalogPreview } = await import(${JSON.stringify(moduleUrl)});
        const catalog = { on() {}, un() {}, dispatchEvent() {} };
        const preview = new CatalogPreview({ catalog });
        const entry = {
            name: "example-layer",
            service: "WMTS",
            serviceParams: {
                id: "example-layer:WMTS",
                serverUrl: { default: "https://example.test/wmts" },
                version: "1.0.0"
            },
            formats: [{ name: "image/png" }],
            styles: [{ name: "normal" }],
            defaultProjection: "EPSG:3857"
        };
        assert.deepEqual(preview._configurationFor(entry), {
            params: {
                url: "https://example.test/wmts",
                styles: "normal",
                version: "1.0.0",
                format: "image/png",
                projection: "EPSG:3857",
                minScale: null,
                maxScale: null,
                extent: null,
                legends: undefined,
                title: undefined,
                description: undefined
            }
        });
    `;
    const result = spawnSync(process.execPath, [
        "--no-warnings", "--experimental-loader", loader, "--input-type=module", "--eval", script
    ], { encoding : "utf8" });
    assert.equal(result.status, 0, result.stderr);
});
