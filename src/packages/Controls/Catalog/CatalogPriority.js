/**
 * Ordre des couches du catalogue selon leur importance (propriété "priority"
 * ajoutée par geoportal-configuration).
 * - priority = 1 : la plus importante, puis 2, 3...
 * - priority = 0, absente ou invalide : pas importante, placée en dernier.
 *
 * Module sans DOM ni dépendance OpenLayers.
 * @module CatalogPriority
 */

/**
 * Rang d'importance d'une couche : la priority si c'est un entier ≥ 1, sinon Infinity.
 * @param {Object} layer - Couche du catalogue.
 * @returns {Number} Rang (plus petit = plus important).
 */
const getPriorityRank = (layer) => {
    const priority = layer ? layer.priority : undefined;
    return Number.isInteger(priority) && priority >= 1 ? priority : Infinity;
};

/**
 * Compare deux rangs, Infinity compris (Infinity - Infinity donne NaN).
 * @param {Number} a - Rang a.
 * @param {Number} b - Rang b.
 * @returns {Number} Négatif si a passe avant b.
 * @private
 */
const compareRanks = (a, b) => (a === b ? 0 : a - b);

/**
 * Compare deux couches par importance croissante.
 * @param {Object} a - Couche a.
 * @param {Object} b - Couche b.
 * @returns {Number} Négatif si a passe avant b.
 */
const compareByPriority = (a, b) => compareRanks(getPriorityRank(a), getPriorityRank(b));

/**
 * Trie les couches par importance. À importance égale, l'ordre d'entrée est conservé (tri stable).
 * @param {Array<Object>} layers - Couches.
 * @returns {Array<Object>} Nouvelle liste triée.
 */
const sortLayersByPriority = (layers) => [...layers].sort(compareByPriority);

/**
 * Coefficient appliqué à la pertinence d'une couche dans la recherche :
 * 1 + factor / priority, ou 1 si la couche n'a pas d'importance définie.
 * ex. factor = 0.5 : priority 1 → 1.5, 2 → 1.25, 3 → 1.17.
 * @param {Object} layer - Couche du catalogue.
 * @param {Number} [factor=0.5] - Poids de l'importance (0 désactive la pondération).
 * @returns {Number} Coefficient ≥ 1.
 */
const getPriorityBoost = (layer, factor = 0.5) => {
    const rank = getPriorityRank(layer);
    if (!(factor > 0) || rank === Infinity) {
        return 1;
    }
    return 1 + factor / rank;
};

/**
 * Compare deux résultats de recherche : pertinence décroissante,
 * puis importance croissante, puis ordre initial de la liste.
 * @param {{score: Number, rank: Number, index: Number}} a - Résultat a.
 * @param {{score: Number, rank: Number, index: Number}} b - Résultat b.
 * @returns {Number} Négatif si a passe avant b.
 */
const compareSearchResults = (a, b) => {
    return (b.score - a.score) || compareRanks(a.rank, b.rank) || (a.index - b.index);
};

export {
    getPriorityRank,
    compareByPriority,
    sortLayersByPriority,
    getPriorityBoost,
    compareSearchResults
};
