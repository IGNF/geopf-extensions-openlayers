import { register } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";
import { get as getProjection } from "ol/proj.js";

register(new URL("../../module-loader.mjs", import.meta.url));
globalThis.window = globalThis;
const { default: SourceWMTS } = await import("../../../../src/packages/Layers/SourceWMTS.js");

function createSource (options = {}) {
    return new SourceWMTS({
        layer : "TEST.LAYER",
        configuration : {
            params : {
                url : "https://example.test/private/wmts?token=abc",
                version : "1.0.0",
                styles : "normal",
                format : "image/png",
                projection : "EPSG:3857",
                minScale : 1000,
                TMSLink : "PM",
                nativeResolutions : [1],
                matrixIds : ["0"],
                tileMatrices : { "0" : { topLeftCorner : { x : 0, y : 256 } } }
            }
        },
        apiKey : "secret-key",
        ...options
    });
}

function assertFeatureInfo (source) {
    const url = source.getFeatureInfoUrl([0, 256], 1, getProjection("EPSG:3857"), {
        INFOFORMAT : "text/html",
        STYLES : ""
    });
    const query = new URL(url).searchParams;
    const entries = Array.from(query.entries());
    const values = (key) => entries.filter(([name]) => name.toUpperCase() === key).map(([, value]) => value);
    assert.deepEqual(values("REQUEST"), ["GetFeatureInfo"]);
    assert.deepEqual(values("SERVICE"), ["WMTS"]);
    assert.deepEqual(values("VERSION"), ["1.0.0"]);
    assert.deepEqual(values("LAYER"), ["TEST.LAYER"]);
    assert.deepEqual(values("STYLE"), ["normal"]);
    assert.deepEqual(values("FORMAT"), ["image/png"]);
    assert.deepEqual(values("TILEMATRIX"), ["0"]);
    assert.deepEqual(values("TILEMATRIXSET"), ["PM"]);
    assert.deepEqual(values("TILECOL"), ["0"]);
    assert.deepEqual(values("TILEROW"), ["0"]);
    assert.deepEqual(values("I"), ["0"]);
    assert.deepEqual(values("J"), ["0"]);
    assert.deepEqual(values("INFOFORMAT"), ["text/html"]);
    assert.deepEqual(values("APIKEY"), ["secret-key"]);
    assert.deepEqual(values("TOKEN"), ["abc"]);
    assert.ok(!url.includes("{"));
}

test("GetFeatureInfo remplace les paramètres du template WMTS par défaut", () => {
    const source = createSource();
    assertFeatureInfo(source);
    const tileUrl = source.getTileUrlFunction()([0, 0, 0], 1, getProjection("EPSG:3857"));
    const query = new URL(tileUrl).searchParams;
    assert.equal(query.get("Request"), "GetTile");
    assert.equal(query.get("Layer"), "TEST.LAYER");
    assert.equal(query.get("TileMatrix"), "0");
    assert.equal(query.get("TileCol"), "0");
    assert.equal(query.get("TileRow"), "0");
});

test("GetFeatureInfo remplace les paramètres du template personnalisé sans perdre les paramètres supplémentaires", () => {
    const source = createSource({
        urlTemplate : "service=WMTS&request=GetTile&version={version}&layer={Layer}&style={style}&format={format}&tilematrixset={tilematrixset}&tilematrix={TileMatrix}&tilerow={TileRow}&tilecol={TileCol}&custom=a%2Bb"
    });
    assertFeatureInfo(source);
    const url = source.getFeatureInfoUrl([0, 256], 1, getProjection("EPSG:3857"), { INFOFORMAT : "text/html" });
    assert.equal(new URL(url).searchParams.get("custom"), "a+b");
    const tileUrl = source.getTileUrlFunction()([0, 0, 0], 1, getProjection("EPSG:3857"));
    const query = new URL(tileUrl).searchParams;
    assert.equal(query.get("request"), "GetTile");
    assert.equal(query.get("layer"), "TEST.LAYER");
    assert.equal(query.get("tilematrix"), "0");
    assert.equal(query.get("tilecol"), "0");
    assert.equal(query.get("tilerow"), "0");
});
