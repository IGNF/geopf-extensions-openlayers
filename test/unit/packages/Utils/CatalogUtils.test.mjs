import { test } from "node:test";
import assert from "node:assert/strict";
import CatalogUtils from "../../../../src/packages/Utils/CatalogUtils.js";

const layers = {
    "ORTHOIMAGERY.ORTHOPHOTOS.IRC$GEOPORTAIL:OGC:WMTS" : {},
    "ORTHOIMAGERY.ORTHOPHOTOS$GEOPORTAIL:OGC:WMTS" : {},
    "PLAN.IGN.EXPRESS$GEOPORTAIL:OGC:WMS" : {},
    "PLAN.IGN$GEOPORTAIL:OGC:WMS" : {},
    "PLAN.IGN$GEOPORTAIL:TMS" : {},
    "BDTOPO_V3:departement$GEOPORTAIL:OGC:WFS" : {}
};

test("getLayerKey retrouve la couche au nom identique, pas une couche au nom plus long", () => {
    assert.equal(CatalogUtils.getLayerKey(layers, "ORTHOIMAGERY.ORTHOPHOTOS", "WMTS"), "ORTHOIMAGERY.ORTHOPHOTOS$GEOPORTAIL:OGC:WMTS");
    assert.equal(CatalogUtils.getLayerKey(layers, "ORTHOIMAGERY.ORTHOPHOTOS.IRC", "WMTS"), "ORTHOIMAGERY.ORTHOPHOTOS.IRC$GEOPORTAIL:OGC:WMTS");
    assert.equal(CatalogUtils.getLayerKey(layers, "PLAN.IGN", "WMS"), "PLAN.IGN$GEOPORTAIL:OGC:WMS");
});

test("getLayerKey accepte le type de service seul ou un identifiant de service", () => {
    assert.equal(CatalogUtils.getLayerKey(layers, "PLAN.IGN", "TMS"), "PLAN.IGN$GEOPORTAIL:TMS");
    assert.equal(CatalogUtils.getLayerKey(layers, "PLAN.IGN", "GEOPORTAIL:TMS"), "PLAN.IGN$GEOPORTAIL:TMS");
    assert.equal(CatalogUtils.getLayerKey(layers, "PLAN.IGN", "GEOPORTAIL:OGC:WMS"), "PLAN.IGN$GEOPORTAIL:OGC:WMS");
    assert.equal(CatalogUtils.getLayerKey(layers, "BDTOPO_V3:departement", "WFS"), "BDTOPO_V3:departement$GEOPORTAIL:OGC:WFS");
});

test("getLayerKey ne confond pas des services proches et renvoie null si la couche est absente", () => {
    assert.equal(CatalogUtils.getLayerKey(layers, "PLAN.IGN", "WMTS"), null);
    assert.equal(CatalogUtils.getLayerKey(layers, "PLAN.IGN", "MS"), null);
    assert.equal(CatalogUtils.getLayerKey(layers, "PLAN", "WMS"), null);
    assert.equal(CatalogUtils.getLayerKey(layers, "PLAN.IGN(", "WMS"), null);
    assert.equal(CatalogUtils.getLayerKey(null, "PLAN.IGN", "WMS"), null);
    assert.equal(CatalogUtils.getLayerKey(layers, "", "WMS"), null);
});
