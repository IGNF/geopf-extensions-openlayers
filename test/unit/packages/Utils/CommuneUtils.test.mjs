import { test } from "node:test";
import assert from "node:assert/strict";
import { isCommuneCode, formatCommuneLabel, communeFromPlaceAttributes } from "../../../../src/packages/Utils/CommuneUtils.js";

test("isCommuneCode", async (t) => {
    await t.test("codes postaux et INSEE reconnus", () => {
        ["75011", "33063", "01500", "2A004", "2b033", " 75011 "].forEach(code => {
            assert.equal(isCommuneCode(code), true, code);
        });
    });
    await t.test("saisies qui ne sont pas des codes", () => {
        ["7501", "750111", "Paris", "2C004", "", "By", null, undefined].forEach(text => {
            assert.equal(isCommuneCode(text), false, String(text));
        });
    });
});

test("formatCommuneLabel", async (t) => {
    await t.test("commune", () => {
        assert.equal(formatCommuneLabel({ nom : "Bordeaux", code : "33063", arrond : "" }), "Bordeaux (33063)");
    });
    await t.test("arrondissement municipal : code de l'arrondissement", () => {
        assert.equal(formatCommuneLabel({ nom : "Paris 11e Arrondissement", code : "75056", arrond : "75111" }), "Paris 11e Arrondissement (75111)");
    });
    await t.test("absence de commune", () => {
        assert.equal(formatCommuneLabel(null), "");
    });
});

test("communeFromPlaceAttributes", async (t) => {
    await t.test("commune", () => {
        const commune = communeFromPlaceAttributes({
            toponym : "Ajaccio",
            citycode : ["2A004"],
            postcode : ["20000"],
            category : ["administratif", "commune"]
        });
        assert.deepEqual(commune, { nom : "Ajaccio", code : "2A004", arrond : "" });
    });
    await t.test("arrondissement municipal", () => {
        const commune = communeFromPlaceAttributes({
            toponym : "Paris 11e Arrondissement",
            citycode : ["75111", "75056"],
            category : ["administratif", "arrondissement municipal"]
        });
        assert.deepEqual(commune, { nom : "Paris 11e Arrondissement", code : "75056", arrond : "75111" });
    });
    await t.test("Paris, Lyon et Marseille écartés au profit de leurs arrondissements", () => {
        [["Paris", "75056"], ["Lyon", "69123"], ["Marseille", "13055"]].forEach(([toponym, code]) => {
            assert.equal(communeFromPlaceAttributes({
                toponym : toponym,
                citycode : [code],
                category : ["administratif", "commune"]
            }), null, toponym);
        });
    });
    await t.test("résultat incomplet", () => {
        assert.equal(communeFromPlaceAttributes(null), null);
        assert.equal(communeFromPlaceAttributes({ toponym : "Mars" }), null);
        assert.equal(communeFromPlaceAttributes({ citycode : ["42141"] }), null);
    });
});
