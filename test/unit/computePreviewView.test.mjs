import { test } from "node:test";
import assert from "node:assert/strict";
import { transformExtent } from "ol/proj.js";
import computePreviewView from "../../src/packages/Controls/CatalogPreview/computePreviewView.js";

const france = { left : -5, bottom : 41, right : 10, top : 51 };
const paris = { center : [2.35, 48.85], scaleDenominator : 25000 };
const referenceScale = 50000;
const zones = [
    { id : "paris", name : "Paris", center : [2.3522, 48.8566] },
    { id : "pointe-a-pitre", name : "Pointe-à-Pitre", center : [-61.551, 16.241] }
];

test("current : centre dans l'emprise, échelle dans la plage", () => {
    const v = computePreviewView({ constraint : { bbox : france, minScaleDenominator : 1000, maxScaleDenominator : 100000 }, current : paris, zones, referenceScale });
    assert.equal(v.mode, "current");
    assert.equal(v.scaleDenominator, 25000);
});

test("scale-clamped : échelle ramenée à la borne la plus proche", () => {
    const v = computePreviewView({
        constraint : { bbox : france, minScaleDenominator : 1000, maxScaleDenominator : 100000 },
        current : Object.assign({}, paris, { scaleDenominator : 5e6 }),
        zones,
        referenceScale
    });
    assert.equal(v.mode, "scale-clamped");
    assert.equal(v.scaleDenominator, 100000);
});

test("reference-zone : Guadeloupe depuis Paris", () => {
    const v = computePreviewView({ constraint : { bbox : { left : -61.9, bottom : 15.8, right : -60.9, top : 16.6 } }, current : paris, zones, referenceScale });
    assert.equal(v.mode, "reference-zone");
    assert.equal(v.zone.id, "pointe-a-pitre");
    assert.equal(v.scaleDenominator, 50000);
});

test("bbox-center : aucune zone dans l'emprise", () => {
    const v = computePreviewView({ constraint : { bbox : { left : -178.2, bottom : -14.4, right : -176.1, top : -13.1 } }, current : paris, zones, referenceScale });
    assert.equal(v.mode, "bbox-center");
});

test("emprise invalide ou absente : aucune vue", () => {
    assert.equal(computePreviewView({ constraint : {}, current : paris, zones, referenceScale }), null);
    assert.equal(computePreviewView({ constraint : { bbox : { left : 5, bottom : 0, right : 1, top : 1 } }, zones, referenceScale }), null);
    assert.equal(computePreviewView({ constraint : { crs : "EPSG:3857", bbox : { left : 5, bottom : 0, right : 1, top : 1 } }, zones, referenceScale }), null);
    assert.equal(computePreviewView({ constraint : { crs : "EPSG:3857", bbox : { left : 0, bottom : NaN, right : 1, top : 1 } }, zones, referenceScale }), null);
});

test("emprise EPSG:3857 convertie en degrés pour le choix de vue", () => {
    const [left, bottom, right, top] = transformExtent([-5, 41, 10, 51], "EPSG:4326", "EPSG:3857");
    const bbox = { left, bottom, right, top };
    const constraint = { bbox, crs : "EPSG:3857" };
    const original = { ...bbox };

    const currentView = computePreviewView({ constraint, current : paris, zones, referenceScale });
    assert.equal(currentView.mode, "current");
    assert.deepEqual(currentView.center, paris.center);

    const zoneView = computePreviewView({ constraint, zones, referenceScale });
    assert.equal(zoneView.mode, "reference-zone");
    assert.equal(zoneView.zone.id, "paris");

    const centerView = computePreviewView({ constraint, zones : [], referenceScale });
    assert.equal(centerView.mode, "bbox-center");
    assert.ok(Math.abs(centerView.center[0] - 2.5) < 1e-10);
    assert.ok(Math.abs(centerView.center[1] - 46) < 1e-10);
    assert.deepEqual(bbox, original);
});

test("emprise géographique explicite et CRS non transformable", () => {
    const view = computePreviewView({ constraint : { bbox : france, crs : "EPSG:4326" }, current : paris, zones, referenceScale });
    assert.equal(view.mode, "current");
    assert.throws(
        () => computePreviewView({ constraint : { bbox : france, crs : "EPSG:999999" }, zones, referenceScale }),
        /EPSG:999999/
    );
});

test("plage d'échelles inversée tolérée", () => {
    const v = computePreviewView({
        constraint : { bbox : france, minScaleDenominator : 100000, maxScaleDenominator : 1000 },
        current : Object.assign({}, paris, { scaleDenominator : 5e6 }),
        zones,
        referenceScale
    });
    assert.equal(v.scaleDenominator, 100000);
});

test("sans vue courante : zone de référence bornée à la plage", () => {
    const v = computePreviewView({ constraint : { bbox : france, minScaleDenominator : 100000, maxScaleDenominator : 500000 }, zones, referenceScale });
    assert.equal(v.zone.id, "paris");
    assert.equal(v.scaleDenominator, 100000);
});

test("les zones fournies remplacent les zones de référence", () => {
    const zones = [{ id : "test", name : "Test", center : [3, 47] }];
    const view = computePreviewView({ constraint : { bbox : france }, zones, referenceScale });
    assert.deepEqual(view.zone, { id : "test", name : "Test" });
    assert.deepEqual(view.center, [3, 47]);
    assert.equal(computePreviewView({ constraint : { bbox : france }, zones : [], referenceScale }).mode, "bbox-center");
});

test("l'échelle de référence fournie est utilisée et bornée", () => {
    const view = computePreviewView({
        constraint : { bbox : france, minScaleDenominator : 1000, maxScaleDenominator : 20000 },
        zones,
        referenceScale : 15000
    });
    assert.equal(view.scaleDenominator, 15000);
    const clamped = computePreviewView({
        constraint : { bbox : france, maxScaleDenominator : 10000 },
        zones : [],
        referenceScale : 15000
    });
    assert.equal(clamped.scaleDenominator, 10000);
});
