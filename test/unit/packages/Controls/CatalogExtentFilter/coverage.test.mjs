import { test } from "node:test";
import assert from "node:assert/strict";
import { transformExtent } from "ol/proj.js";
import {
    CoverageError,
    validBbox,
    normalizeCoverage,
    prepareCoverages,
    wrapExtentX,
    normalizeViewExtent,
    collectAllowedLayersId,
    collectSelectedOutsideExtentLayersId,
    sameSet
} from "../../../../../src/packages/Controls/CatalogExtentFilter/coverage.js";

const france = { left : -5, bottom : 41, right : 10, top : 51 };
const wmts = (bbox, crs) => ({ service : "WMTS", globalConstraint : crs === undefined ? { bbox } : { bbox, crs } });
const tms = (bbox, crs) => ({ service : "TMS", globalConstraint : { bbox, crs } });
const approx = (actual, expected, epsilon = 1e-6) => {
    assert.equal(actual.length, expected.length);
    actual.forEach((value, i) => assert.ok(Math.abs(value - expected[i]) < epsilon, `${actual} ≈ ${expected}`));
};

test("validBbox reprend la convention de CatalogPreview", () => {
    assert.deepEqual(validBbox(france), france);
    assert.equal(validBbox({ left : 10, bottom : 41, right : -5, top : 51 }), null);
    assert.equal(validBbox({ left : -5, bottom : 51, right : 10, top : 41 }), null);
    assert.equal(validBbox({ left : -181, bottom : 0, right : 0, top : 1 }), null);
    assert.equal(validBbox({ left : "a", bottom : 0, right : 0, top : 1 }), null);
    assert.equal(validBbox(null), null);
});

test("services autres que TMS : bbox en EPSG:4326 par défaut ou explicite", () => {
    assert.deepEqual(normalizeCoverage(wmts(france)), { status : "known", extents : [[-5, 41, 10, 51]] });
    assert.deepEqual(normalizeCoverage(wmts(france, "EPSG:4326")).extents, [[-5, 41, 10, 51]]);
    assert.deepEqual(normalizeCoverage(wmts(france, "epsg:4326")).extents, [[-5, 41, 10, 51]]);
    assert.throws(() => normalizeCoverage(wmts(france, "EPSG:3857")), (e) => e instanceof CoverageError && e.code === "incompatible-crs");
});

test("TMS : bbox EPSG:3857 convertie vers EPSG:4326, CRS manquant ou incompatible refusé", () => {
    const source = transformExtent([-5, 41, 10, 51], "EPSG:4326", "EPSG:3857");
    const bbox = { left : source[0], bottom : source[1], right : source[2], top : source[3] };
    approx(normalizeCoverage(tms(bbox, "EPSG:3857")).extents[0], [-5, 41, 10, 51]);
    const world = 20037508.342789244;
    approx(normalizeCoverage(tms({ left : -world, bottom : -world, right : world, top : world }, "EPSG:3857")).extents[0],
        [-180, -85.0511287798, 180, 85.0511287798]);
    assert.throws(() => normalizeCoverage(tms(bbox, undefined)), { code : "missing-crs" });
    assert.throws(() => normalizeCoverage(tms(bbox, "EPSG:4326")), { code : "incompatible-crs" });
    // le CRS n'est jamais déduit de l'amplitude des coordonnées
    assert.throws(() => normalizeCoverage(tms(france, undefined)), { code : "missing-crs" });
});

test("couverture absente : inconnue sans erreur ; invalide : CoverageError", () => {
    assert.deepEqual(normalizeCoverage({ service : "WMS" }), { status : "unknown", reason : "absent" });
    assert.deepEqual(normalizeCoverage({ service : "WMS", globalConstraint : {} }), { status : "unknown", reason : "absent" });
    assert.throws(() => normalizeCoverage(wmts({ left : 0, bottom : "x", right : 1, top : 1 })), { code : "invalid-bbox" });
    assert.throws(() => normalizeCoverage(wmts([0, 0, 1, 1])), { code : "invalid-bbox" });
    assert.throws(() => normalizeCoverage(wmts({ left : 0, bottom : 5, right : 1, top : 1 })), { code : "invalid-bbox" });
    assert.throws(() => normalizeCoverage(wmts({ left : 0, bottom : 0, right : 200, top : 1 })), { code : "out-of-bounds" });
});

test("une bbox géographique traversant l'antiméridien est découpée", () => {
    const coverage = normalizeCoverage(wmts({ left : 170, bottom : -20, right : -170, top : -10 }));
    assert.deepEqual(coverage.extents, [[170, -20, 180, -10], [-180, -20, -170, -10]]);
});

test("prepareCoverages : avertissement par couverture invalide, exception inattendue propagée", () => {
    const warnings = [];
    const coverages = prepareCoverages([
        { id : "a", layer : wmts(france) },
        { id : "b", layer : { service : "WMS" } },
        { id : "c", layer : tms(france, "EPSG:2154") }
    ], (id, code) => warnings.push([id, code]));
    assert.equal(coverages.get("a").status, "known");
    assert.deepEqual(coverages.get("b"), { status : "unknown", reason : "absent" });
    assert.deepEqual(coverages.get("c"), { status : "unknown", reason : "incompatible-crs" });
    assert.deepEqual(warnings, [["c", "incompatible-crs"]]);
    const broken = { service : "WMS", get globalConstraint () { throw new Error("boom"); } };
    assert.throws(() => prepareCoverages([{ id : "x", layer : broken }]), /boom/);
});

test("vue : mondes répétés translatés et découpés à l'antiméridien", () => {
    assert.deepEqual(wrapExtentX([190, 0, 200, 10], -180, 180), [[-170, 0, -160, 10]]);
    assert.deepEqual(wrapExtentX([170, 0, 190, 10], -180, 180), [[170, 0, 180, 10], [-180, 0, -170, 10]]);
    assert.deepEqual(wrapExtentX([-500, 0, 500, 10], -180, 180), [[-180, 0, 180, 10]]);

    const world = 20037508.342789244;
    // vue EPSG:3857 dans le monde de gauche, à cheval sur l'antiméridien
    const view = transformExtent([170, -20, 190, -10], "EPSG:4326", "EPSG:3857").map((v, i) => (i % 2 === 0 ? v - 2 * world : v));
    const extents = normalizeViewExtent(view, "EPSG:3857");
    assert.equal(extents.length, 2);
    approx(extents[0], [170, -20, 180, -10]);
    approx(extents[1], [-180, -20, -170, -10]);
    approx(normalizeViewExtent([-10, -95, 10, 95], "EPSG:4326")[0], [-10, -90, 10, 90]);
    assert.throws(() => normalizeViewExtent([0, 0, NaN, 1], "EPSG:3857"), { code : "invalid-view" });
    assert.throws(() => normalizeViewExtent([0, 0, 1, 1], "EPSG:99999"), { code : "transform-unavailable" });
});

test("couches autorisées : intersection, bordure, couverture inconnue et sélection", () => {
    const layers = ["local", "border", "national", "outside", "unknown", "selected"].map((id) => ({ id }));
    const coverages = new Map([
        ["local", { status : "known", extents : [[2.2, 48.8, 2.5, 48.9]] }],
        ["border", { status : "known", extents : [[3, 40, 4, 41]] }],
        ["national", { status : "known", extents : [[-5, 41, 10, 51]] }],
        ["outside", { status : "known", extents : [[55, -22, 56, -20]] }],
        ["unknown", { status : "unknown", reason : "absent" }],
        ["selected", { status : "known", extents : [[55, -22, 56, -20]] }]
    ]);
    const view = [[2, 41, 3, 49]];
    const selected = new Set(["selected"]);
    const allowed = collectAllowedLayersId(layers, view, coverages, selected);
    assert.deepEqual([...allowed].sort(), ["border", "local", "national", "selected", "unknown"]);
    assert.deepEqual([...collectSelectedOutsideExtentLayersId(layers, view, coverages, selected)], ["selected"]);
    // intersection partielle sans que le centre de la vue soit dans la couverture
    assert.ok(collectAllowedLayersId([{ id : "local" }], [[2.4, 48.85, 10, 60]], coverages, new Set()).has("local"));
    assert.throws(() => collectAllowedLayersId([{ id : "missing" }], view, coverages, selected), /Couverture non préparée/);
});

test("une couverture traversant l'antiméridien est retenue par une vue de chaque côté", () => {
    const coverages = new Map([["pacific", normalizeCoverage(wmts({ left : 170, bottom : -20, right : -170, top : -10 }))]]);
    const layers = [{ id : "pacific" }];
    assert.ok(collectAllowedLayersId(layers, [[-175, -15, -172, -12]], coverages, new Set()).has("pacific"));
    assert.ok(collectAllowedLayersId(layers, [[172, -15, 175, -12]], coverages, new Set()).has("pacific"));
    assert.equal(collectAllowedLayersId(layers, [[0, -15, 10, -12]], coverages, new Set()).size, 0);
});

test("sameSet compare la taille puis l'appartenance", () => {
    assert.ok(sameSet(new Set(["a", "b"]), new Set(["b", "a"])));
    assert.ok(!sameSet(new Set(["a"]), new Set(["a", "b"])));
    assert.ok(!sameSet(null, new Set()));
});
