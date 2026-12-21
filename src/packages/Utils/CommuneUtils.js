/**
 * @module CommuneUtils
 * @description
 * Fonctions utilitaires pour la recherche d'une commune (nom, code postal ou code INSEE).
 *
 * Module volontairement autonome (aucune dépendance OpenLayers ou DOM)
 * afin d'être testable et réutilisable indépendamment des contrôles.
 */

/**
 * Codes INSEE des communes découpées en arrondissements municipaux (Paris, Lyon, Marseille).
 * Leurs parcelles cadastrales sont identifiées par le code de l'arrondissement :
 * seuls les arrondissements sont proposés.
 * @type {Array<String>}
 */
const PLM_COMMUNES = ["75056", "69123", "13055"];

/**
 * Indique si la saisie est un code INSEE ou un code postal (5 caractères, chiffres ou 2A / 2B).
 * @param {String} text Saisie utilisateur
 * @returns {Boolean} true si la saisie est un code
 */
export function isCommuneCode (text) {
    return typeof text === "string" && /^(\d\d|2[AB])\d{3}$/i.test(text.trim());
}

/**
 * Libellé d'une commune : « Nom de la commune (code INSEE) ».
 * Pour un arrondissement municipal, le code affiché est celui de l'arrondissement.
 * @param {CommuneResult} commune Commune
 * @returns {String} Libellé
 */
export function formatCommuneLabel (commune) {
    if (!commune) {
        return "";
    }
    return `${commune.nom} (${commune.arrond || commune.code})`;
}

/**
 * Convertit les attributs d'un résultat du géocodage Géoplateforme (index "poi",
 * catégories "commune" ou "arrondissement municipal") en commune.
 * @param {Object} attr Attributs du résultat (placeAttributes)
 * @param {String} attr.toponym Nom
 * @param {Array<String>} attr.citycode Codes INSEE (arrondissement puis commune pour un arrondissement municipal)
 * @param {Array<String>} [attr.category] Catégories
 * @returns {CommuneResult|null} Commune, ou null si le résultat n'est pas exploitable
 * (commune découpée en arrondissements municipaux, code absent)
 */
export function communeFromPlaceAttributes (attr) {
    if (!attr || !attr.toponym) {
        return null;
    }
    const citycodes = [].concat(attr.citycode || []);
    if (!citycodes.length) {
        return null;
    }
    const categories = [].concat(attr.category || []);
    if (categories.includes("arrondissement municipal") && citycodes.length > 1) {
        return {
            nom : attr.toponym,
            code : citycodes[1],
            arrond : citycodes[0]
        };
    }
    if (PLM_COMMUNES.includes(citycodes[0])) {
        return null;
    }
    return {
        nom : attr.toponym,
        code : citycodes[0],
        arrond : ""
    };
}
