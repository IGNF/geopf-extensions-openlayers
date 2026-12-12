const catalogUrl = new URL("../../../../../../src/packages/Controls/CatalogPreview/CatalogPreview.js", import.meta.url).href;
const layerPreviewUrl = new URL("../../../../../../src/packages/Controls/CatalogPreview/LayerPreview.js", import.meta.url).href;
const layerConfigUrl = new URL("../../../../../../src/packages/Utils/LayerConfigUtils.js", import.meta.url).href;
const catalogStub = new URL("./preview-catalog-stub.mjs", import.meta.url).href;
const mapStub = new URL("./preview-map-stub.mjs", import.meta.url).href;

export function resolve (specifier, context, nextResolve) {
    if (context.parentURL === catalogUrl) {
        if (specifier === "../../Utils/Config" || specifier === "../../Utils/LayerConfigUtils") {
            return nextResolve(specifier + ".js", context);
        }
        if ([
            "../../CSS/Controls/CatalogPreview/GPFcatalogPreview.css",
            "../Control",
            "ol/proj",
            "../../Utils/LayerUtils.js",
            "../../Layers/LayerWFS",
            "../../Layers/LayerWMS",
            "../../Layers/LayerWMTS",
            "../../Layers/LayerMapBox",
            "./LayerPreview.js"
        ].includes(specifier)) {
            return { url : catalogStub, shortCircuit : true };
        }
    }
    if (context.parentURL === layerConfigUrl && specifier === "./TMS.json") {
        return { url : catalogStub, shortCircuit : true };
    }
    if (context.parentURL === layerPreviewUrl && specifier === "./MapPreview.js") {
        return { url : mapStub, shortCircuit : true };
    }
    return nextResolve(specifier, context);
}
