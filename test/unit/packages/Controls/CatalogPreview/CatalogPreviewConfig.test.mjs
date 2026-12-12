import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

register("./fixtures/preview-loader.mjs", import.meta.url);

test("gère les configurations du catalogue lorsque Gp.Config est absente", async () => {
    globalThis.window = {};
    globalThis.document = { createElement : () => ({}) };
    const { default : Config } = await import("../../../../../src/packages/Utils/Config.js");
    assert.equal(Config.isConfigLoaded(), false);
    const { default : CatalogPreview } = await import("../../../../../src/packages/Controls/CatalogPreview/CatalogPreview.js");
    const catalog = { on () {}, un () {}, dispatchEvent () {} };
    const preview = new CatalogPreview({ catalog });
    const entry = {
        name : "example-layer",
        service : "WMTS",
        serviceParams : {
            id : "example-layer:WMTS",
            serverUrl : { default : "https://example.test/wmts" },
            version : "1.0.0"
        },
        formats : [{ name : "image/png" }],
        styles : [{ name : "normal" }],
        defaultProjection : "EPSG:3857"
    };
    assert.deepEqual(preview._configurationFor(entry), {
        params : {
            url : "https://example.test/wmts",
            styles : "normal",
            version : "1.0.0",
            format : "image/png",
            projection : "EPSG:3857",
            minScale : null,
            maxScale : null,
            extent : null,
            legends : undefined,
            title : undefined,
            description : undefined
        }
    });

    const tmsEntry = {
        name : "PLAN.IGN",
        service : "TMS",
        serviceParams : {
            id : "GPP:TMS",
            serverUrl : { full : "https://example.test/tms/1.0.0/" },
            version : "1.0.0"
        },
        styles : [{
            name : "standard",
            title : "Style standard",
            current : true,
            url : "https://example.test/styles/standard.json"
        }],
        title : "Plan IGN",
        description : "Plan IGN vector tiles",
        defaultProjection : "EPSG:3857"
    };
    assert.strictEqual(preview._configurationFor(tmsEntry), tmsEntry);
});
