import { test } from "node:test";
import assert from "node:assert/strict";
import {
    getPriorityRank,
    sortLayersByPriority,
    getPriorityBoost,
    compareSearchResults
} from "../../../../../src/packages/Controls/Catalog/CatalogPriority.js";

const names = (layers) => layers.map(layer => layer.name);

test("rang : entier ≥ 1, sinon Infinity", () => {
    assert.equal(getPriorityRank({ priority : 1 }), 1);
    assert.equal(getPriorityRank({ priority : 3 }), 3);
    assert.equal(getPriorityRank({ priority : 0 }), Infinity);
    assert.equal(getPriorityRank({}), Infinity);
    assert.equal(getPriorityRank({ priority : -1 }), Infinity);
    assert.equal(getPriorityRank({ priority : 1.5 }), Infinity);
    assert.equal(getPriorityRank({ priority : "1" }), Infinity);
    assert.equal(getPriorityRank(undefined), Infinity);
});

test("tri : 1 < 2 < 3, puis 0, absente ou invalide en fin de liste", () => {
    const layers = [
        { name : "zero", priority : 0 },
        { name : "trois", priority : 3 },
        { name : "absente" },
        { name : "un", priority : 1 },
        { name : "invalide", priority : "x" },
        { name : "deux", priority : 2 }
    ];
    assert.deepEqual(names(sortLayersByPriority(layers)), ["un", "deux", "trois", "zero", "absente", "invalide"]);
});

test("tri stable : à priority égale, l'ordre d'entrée est conservé", () => {
    const layers = [
        { name : "a", priority : 2 },
        { name : "b", priority : 1 },
        { name : "c", priority : 2 },
        { name : "d", priority : 1 }
    ];
    assert.deepEqual(names(sortLayersByPriority(layers)), ["b", "d", "a", "c"]);
});

test("sans aucune priority, l'ordre est inchangé et la liste d'origine n'est pas modifiée", () => {
    const layers = [{ name : "c" }, { name : "a" }, { name : "b" }];
    const sorted = sortLayersByPriority(layers);
    assert.deepEqual(names(sorted), ["c", "a", "b"]);
    assert.notEqual(sorted, layers);
});

test("coefficient de recherche", () => {
    assert.equal(getPriorityBoost({ priority : 1 }), 1.5);
    assert.equal(getPriorityBoost({ priority : 2 }), 1.25);
    assert.equal(getPriorityBoost({ priority : 4 }, 1), 1.25);
    assert.equal(getPriorityBoost({ priority : 0 }), 1);
    assert.equal(getPriorityBoost({}), 1);
    assert.equal(getPriorityBoost({ priority : 1 }, 0), 1);
    assert.equal(getPriorityBoost({ priority : 1 }, undefined), 1.5);
});

test("résultats de recherche : pertinence, puis priority, puis ordre initial", () => {
    const results = [
        { id : "sansPriorite", score : 0, rank : Infinity, index : 0 },
        { id : "p2", score : 0, rank : 2, index : 1 },
        { id : "pertinent", score : 5, rank : Infinity, index : 2 },
        { id : "p1", score : 0, rank : 1, index : 3 },
        { id : "p1bis", score : 0, rank : 1, index : 4 },
        { id : "autreSansPriorite", score : 0, rank : Infinity, index : 5 }
    ];
    assert.deepEqual(
        results.sort(compareSearchResults).map(r => r.id),
        ["pertinent", "p1", "p1bis", "p2", "sansPriorite", "autreSansPriorite"]
    );
});
