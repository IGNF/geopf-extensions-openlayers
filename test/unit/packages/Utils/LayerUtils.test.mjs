import { test } from "node:test";
import assert from "node:assert/strict";
import LayerUtils from "../../../../src/packages/Utils/LayerUtils.js";

test("conversion entre résolution au sol et dénominateur d'échelle OGC", () => {
    assert.ok(Math.abs(LayerUtils.getScaleDenominatorFromGroundResolution(14) - 50000) < 1e-8);
    assert.ok(Math.abs(LayerUtils.getGroundResolutionFromScaleDenominator(50000) - 14) < 1e-12);
    const resolution = 0.75;
    const scale = LayerUtils.getScaleDenominatorFromGroundResolution(resolution);
    assert.ok(Math.abs(LayerUtils.getGroundResolutionFromScaleDenominator(scale) - resolution) < 1e-12);
});

test("la conversion OGC ne modifie pas les niveaux de zoom existants", () => {
    assert.equal(LayerUtils.getZoomLevelFromScaleDenominator(50000, "EPSG:3857"), 14);
    assert.equal(LayerUtils.getZoomLevelFromScaleDenominator(50000, "EPSG:2154"), 13);
});
