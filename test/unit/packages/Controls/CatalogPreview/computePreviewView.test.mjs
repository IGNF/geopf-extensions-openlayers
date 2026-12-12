import { test } from "node:test";
import assert from "node:assert/strict";
import { transformExtent } from "ol/proj.js";
import computePreviewView from "../../../../../src/packages/Controls/CatalogPreview/computePreviewView.js";

const france = { left : -5, bottom : 41, right : 10, top : 51 };
const paris = { center : [2.35, 48.85], scaleDenominator : 25000 };
const referenceScale = 50000;
const zones = [
    { id : "paris", name : "Paris", center : [2.3522, 48.8566] },
    { id : "pointe-a-pitre", name : "Pointe-à-Pitre", center : [-61.551, 16.241] }
];

test("centre courant conservé, échelle dans la plage remplacée par la moyenne géométrique", () => {
    const v = computePreviewView({ constraint : { bbox : france, minScaleDenominator : 1000, maxScaleDenominator : 100000 }, current : paris, zones, referenceScale });
    assert.equal(v.mode, "scale-clamped");
    assert.deepEqual(v.center, paris.center);
    assert.equal(v.scaleDenominator, 10000);
});

test("scale-clamped : échelle hors plage remplacée par la moyenne géométrique", () => {
    const v = computePreviewView({
        constraint : { bbox : france, minScaleDenominator : 1000, maxScaleDenominator : 100000 },
        current : Object.assign({}, paris, { scaleDenominator : 5e6 }),
        zones,
        referenceScale
    });
    assert.equal(v.mode, "scale-clamped");
    assert.equal(v.scaleDenominator, 10000);
});

test("current : échelle courante déjà égale à l'échelle automatique", () => {
    const current = { ...paris, scaleDenominator : 10000 };
    const v = computePreviewView({
        constraint : { bbox : france, minScaleDenominator : 1000, maxScaleDenominator : 100000 },
        current, zones, referenceScale
    });
    assert.deepEqual(v, { mode : "current", ...current });
});

test("zone imposée prioritaire sur la vue courante et bornée aux échelles de la couche", () => {
    const zoneOverride = { center : [2.3522, 48.8566], scaleDenominator : 5000 };
    const constraint = { bbox : france, minScaleDenominator : 10000, maxScaleDenominator : 100000 };
    assert.deepEqual(computePreviewView({ constraint, current : paris, zoneOverride, zones, referenceScale }), {
        mode : "editorial", center : zoneOverride.center, scaleDenominator : 10000
    });
    assert.deepEqual(computePreviewView({ constraint : { bbox : france }, zoneOverride, zones, referenceScale }), {
        mode : "editorial", center : zoneOverride.center, scaleDenominator : 5000
    });
    assert.equal(computePreviewView({ constraint : {}, zoneOverride, zones, referenceScale }), null);
});

test("zone imposée invalide : erreur explicite", () => {
    for (const zoneOverride of [
        null,
        { center : [2, NaN], scaleDenominator : 5000 },
        { center : [181, 48], scaleDenominator : 5000 },
        { center : [2, 90], scaleDenominator : 5000 },
        { center : [2, 48], scaleDenominator : 0 }
    ]) {
        assert.throws(
            () => computePreviewView({ constraint : { bbox : france }, zoneOverride, zones, referenceScale }),
            { code : "invalid-preview" }
        );
    }
});

test("zone imposée : centre sur la limite et échelle supérieure bornée", () => {
    const zoneOverride = { center : [france.left, france.top], scaleDenominator : 200000 };
    const constraint = { bbox : france, minScaleDenominator : 1000, maxScaleDenominator : 100000 };
    assert.deepEqual(computePreviewView({ constraint, zoneOverride, zones, referenceScale }), {
        mode : "editorial", center : zoneOverride.center, scaleDenominator : 100000
    });
});

test("zone imposée hors emprise : choix automatique de la vue", () => {
    const constraint = { bbox : france, maxScaleDenominator : 10000 };
    const zoneOverride = { center : [11, 48], scaleDenominator : 5000 };
    assert.deepEqual(computePreviewView({ constraint, current : paris, zoneOverride, zones, referenceScale }), {
        mode : "scale-clamped", center : paris.center, scaleDenominator : 10000
    });
    const zoneView = computePreviewView({ constraint, zoneOverride, zones, referenceScale });
    assert.equal(zoneView.mode, "reference-zone");
    assert.equal(zoneView.zone.id, "paris");
    const centerView = computePreviewView({ constraint, zoneOverride, zones : [], referenceScale });
    assert.deepEqual(centerView.center, [2.5, 46]);
    assert.equal(centerView.mode, "bbox-center");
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

    const editorial = computePreviewView({
        constraint, zoneOverride : { center : [2, 48], scaleDenominator : 5000 }, zones, referenceScale
    });
    assert.equal(editorial.mode, "editorial");
    const outside = computePreviewView({
        constraint, zoneOverride : { center : [12, 48], scaleDenominator : 5000 }, zones, referenceScale
    });
    assert.equal(outside.mode, "reference-zone");

    const currentView = computePreviewView({ constraint, current : paris, zones, referenceScale });
    assert.equal(currentView.mode, "scale-clamped");
    assert.equal(currentView.scaleDenominator, referenceScale);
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
    assert.equal(view.mode, "scale-clamped");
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
    assert.equal(v.scaleDenominator, 10000);
});

test("moyenne géométrique commune à la zone de référence et au centre de l'emprise", () => {
    const constraint = { bbox : france, minScaleDenominator : 1000, maxScaleDenominator : 100000 };
    const v = computePreviewView({ constraint, zones, referenceScale });
    assert.equal(v.zone.id, "paris");
    assert.equal(v.scaleDenominator, 10000);
    const centerView = computePreviewView({ constraint, zones : [], referenceScale });
    assert.equal(centerView.mode, "bbox-center");
    assert.deepEqual(centerView.center, [2.5, 46]);
    assert.equal(centerView.scaleDenominator, 10000);
});

test("les zones fournies remplacent les zones de référence", () => {
    const zones = [{ id : "test", name : "Test", center : [3, 47] }];
    const view = computePreviewView({ constraint : { bbox : france }, zones, referenceScale });
    assert.deepEqual(view.zone, { id : "test", name : "Test" });
    assert.deepEqual(view.center, [3, 47]);
    assert.equal(computePreviewView({ constraint : { bbox : france }, zones : [], referenceScale }).mode, "bbox-center");
});

test("plage incomplète : l'échelle de référence fournie est utilisée et bornée", () => {
    const view = computePreviewView({
        constraint : { bbox : france, minScaleDenominator : 1000 },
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

test("bornes non positives ou non finies : repli sur l'échelle de référence bornée", () => {
    for (const minScaleDenominator of [0, -1000, NaN, Infinity]) {
        const view = computePreviewView({
            constraint : { bbox : france, minScaleDenominator, maxScaleDenominator : 20000 },
            current : paris, zones, referenceScale
        });
        assert.equal(view.scaleDenominator, 20000);
    }
    for (const maxScaleDenominator of [0, -1000, NaN, Infinity]) {
        const view = computePreviewView({
            constraint : { bbox : france, minScaleDenominator : 100000, maxScaleDenominator },
            zones, referenceScale
        });
        assert.equal(view.scaleDenominator, 100000);
    }
});

test("bornes identiques : échelle unique conservée", () => {
    const view = computePreviewView({
        constraint : { bbox : france, minScaleDenominator : 12345, maxScaleDenominator : 12345 },
        current : paris, zones, referenceScale
    });
    assert.equal(view.scaleDenominator, 12345);
});
