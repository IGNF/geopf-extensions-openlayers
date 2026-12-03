import { test } from "node:test";
import assert from "node:assert/strict";
import createPreviewDom, { LABELS } from "../../src/packages/Controls/CatalogPreview/PreviewDom.js";

function createDocument () {
    return {
        createElement () {
            return {
                children : [],
                classList : { add () {}, remove () {} },
                append (...children) { this.children.push(...children); },
                setAttribute () {},
                addEventListener () {}
            };
        }
    };
}

test("le bouton réessayer est réservé aux erreurs en mode intégré", () => {
    const preview = createPreviewDom(createDocument());
    const retry = preview.root.children[4];

    preview.setError({ withRetry : true });
    assert.equal(retry.hidden, false);

    preview.setReady({ label : "Prêt", note : "", ariaLabel : "Prêt" });
    assert.equal(retry.hidden, true);

    preview.setError({ withRetry : true });
    preview.setLoading();
    assert.equal(retry.hidden, true);

    preview.setError({ withRetry : false });
    assert.equal(retry.hidden, true);
});

test("les états remplacent les messages précédents", () => {
    const preview = createPreviewDom(createDocument());
    const status = preview.root.children[2];
    const note = preview.root.children[3];

    preview.setError({ withRetry : true });
    assert.equal(status.textContent, LABELS.error);
    assert.equal(note.textContent, LABELS.errorNote);

    preview.setLoading();
    assert.equal(status.textContent, LABELS.loading);
    assert.equal(note.textContent, "");

    const label = LABELS.zone.current();
    preview.setReady({ label, note : LABELS.note.current, ariaLabel : label });
    assert.equal(status.textContent, "Vue actuelle");
    assert.equal(note.textContent, "");
});
