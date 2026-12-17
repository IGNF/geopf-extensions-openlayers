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
        formats : [
            { name : "image/jpeg" },
            { name : "image/png", current : true }
        ],
        styles : [
            { name : "alternate" },
            { name : "normal", current : true }
        ],
        globalConstraint : {
            minScaleDenominator : 100,
            maxScaleDenominator : 1000,
            bbox : { left : -1, right : 1, top : 1, bottom : -1 }
        },
        title : "Example WMTS",
        description : "WMTS test layer",
        legends : [{ url : "https://example.test/legend.png" }],
        originators : [{ attribution : "Example" }],
        defaultProjection : "EPSG:3857"
    };
    assert.deepEqual(preview._configurationFor(entry), {
        ...entry,
        params : {
            url : "https://example.test/wmts",
            styles : "normal",
            version : "1.0.0",
            format : "image/png",
            projection : "EPSG:3857",
            minScale : 100,
            maxScale : 1000,
            extent : entry.globalConstraint.bbox,
            legends : entry.legends,
            title : entry.title,
            description : entry.description,
            originators : entry.originators
        }
    });

    const wmsEntry = {
        name : "vector-layer",
        service : "WMS",
        serviceParams : {
            id : "OGC:WMS",
            serverUrl : { default : "https://example.test/wms-v/ows" },
            version : "1.3.0"
        },
        formats : [
            { name : "image/png" },
            { name : "image/jpeg", current : true }
        ],
        styles : [{ name : "default-style" }],
        globalConstraint : {
            minScaleDenominator : 10,
            maxScaleDenominator : 1000,
            bbox : { left : -2, right : 2, top : 2, bottom : -2 }
        },
        metadata : [{ url : "https://example.test/metadata" }],
        defaultProjection : "EPSG:4326"
    };
    const wmsConfiguration = preview._configurationFor(wmsEntry);
    assert.equal(wmsConfiguration.params.styles, " ");
    assert.equal(wmsConfiguration.params.format, "image/jpeg");
    assert.deepEqual(wmsConfiguration.globalConstraint, wmsEntry.globalConstraint);
    assert.deepEqual(wmsConfiguration.metadata, wmsEntry.metadata);

    // WMS raster : style courant, sinon le premier style déclaré
    const wmsRasterEntry = {
        ...wmsEntry,
        serviceParams : { ...wmsEntry.serviceParams, serverUrl : { default : "https://example.test/wms-r/ows" } },
        styles : [{ name : "first-style" }, { name : "current-style", current : true }]
    };
    assert.equal(preview._configurationFor(wmsRasterEntry).params.styles, "current-style");
    assert.equal(preview._configurationFor({ ...wmsRasterEntry, styles : [{ name : "first-style" }] }).params.styles, "first-style");

    const wfsEntry = {
        name : "feature-layer",
        service : "WFS",
        serviceParams : {
            id : "GEO:OGC:WFS",
            serverUrl : { default : "https://example.test/wfs" },
            version : "2.0.0"
        },
        formats : [{ name : "application/json", current : true }],
        styles : [],
        globalConstraint : {
            minScaleDenominator : 0,
            maxScaleDenominator : 1000,
            bbox : { left : -3, right : 3, top : 3, bottom : -3 }
        },
        legends : [],
        metadata : [{ url : "https://example.test/wfs-metadata" }],
        defaultProjection : "EPSG:4326"
    };
    const wfsConfiguration = preview._configurationFor(wfsEntry);
    assert.equal(wfsConfiguration.params.url, "https://example.test/wfs");
    assert.equal(wfsConfiguration.params.version, "2.0.0");
    assert.equal(wfsConfiguration.params.format, "application/json");
    assert.deepEqual(wfsConfiguration.globalConstraint, wfsEntry.globalConstraint);
    assert.deepEqual(wfsConfiguration.metadata, wfsEntry.metadata);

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
