import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

register("./fixtures/preview-loader.mjs", import.meta.url);

test("place le contrôle de preview dans le body par défaut", async () => {
    globalThis.window = {};
    const body = {};
    globalThis.document = {
        body,
        createElement () {
            return { style : {} };
        }
    };
    const { default : CatalogPreview } = await import("../../../../../src/packages/Controls/CatalogPreview/CatalogPreview.js");
    const preview = new CatalogPreview({ catalog : { on () {}, un () {}, dispatchEvent () {} } });

    assert.equal(preview.target, body);
});

test("aligne la preview sur le panneau et la ligne et réduit sa largeur si nécessaire", async () => {
    globalThis.window = { innerWidth : 633, innerHeight : 565 };
    globalThis.document = {
        body : {},
        createElement () {
            return { style : {}, offsetWidth : 300 };
        }
    };
    const { default : CatalogPreview } = await import("../../../../../src/packages/Controls/CatalogPreview/CatalogPreview.js");
    const preview = new CatalogPreview({ catalog : { on () {}, un () {}, dispatchEvent () {} } });
    const panel = { getBoundingClientRect : () => ({ left : 64, right : 364 }) };
    const row = {
        closest : () => panel,
        getBoundingClientRect : () => ({ top : 253 })
    };

    preview._placeNextTo(row);

    assert.equal(preview.element.style.left, "364px");
    assert.equal(preview.element.style.top, "245px");
    assert.equal(preview.element.style.width, "269px");
});
