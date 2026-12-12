import { intersects } from "ol/extent.js";
import {
    equivalent,
    get as getProjection,
    getTransform,
    transformExtent
} from "ol/proj.js";

/**
 * Couvertures des couches du catalogue et emprise de la vue, dans le référentiel
 * commun EPSG:4326, pour le filtre par emprise ({@link CatalogExtentFilter}).
 *
 * Les noms, les formats ({left, bottom, right, top}) et les conventions de validation
 * reprennent ceux de `computePreviewView.js` (CatalogPreview), sans en importer les helpers :
 * une mutualisation dans `Utils` est prévue après fusion des deux contrôles.
 *
 * Différences assumées avec l'aperçu :
 * - le CRS par défaut `EPSG:4326` ne vaut que pour les services autres que TMS ;
 *   une couche TMS doit déclarer `EPSG:3857` ;
 * - une emprise qui traverse l'antiméridien (`left > right`) est découpée avant validation ;
 * - les transformations échantillonnent les bords de l'emprise ;
 * - une couverture absente ou invalide est « inconnue » : la couche reste proposée.
 *
 * Contrat des configurations du catalogue :
 * - TMS : `globalConstraint.bbox` en EPSG:3857, CRS renseigné dans `globalConstraint.crs` ;
 * - autres services : bbox géographique en EPSG:4326, CRS généralement absent.
 *
 * Le CRS n'est jamais déduit de `defaultProjection` ni de l'amplitude des coordonnées.
 */

/** Référentiel commun des comparaisons. */
const GEOGRAPHIC_CRS = "EPSG:4326";

/** CRS attendu des emprises des couches TMS. */
const TMS_CRS = "EPSG:3857";

/** Nombre de points intermédiaires échantillonnés par bord lors d'une transformation d'emprise. */
const EDGE_STOPS = 8;

/** Tolérance d'arrondi des bornes géographiques après transformation. */
const EPSILON = 1e-9;

/**
 * Vérifie si une valeur est un nombre fini.
 */
const isNum = Number.isFinite;

/**
 * Erreur attendue de métadonnée ou de transformation : elle rend une couverture
 * inconnue (avec avertissement) ou une vue inexploitable, sans être une exception inattendue.
 */
class CoverageError extends Error {

    /**
     * @param {String} code - cause : "invalid-bbox", "missing-crs", "incompatible-crs",
     *   "out-of-bounds", "transform-unavailable", "invalid-view"
     * @param {String} message - détail
     */
    constructor (code, message) {
        super(message);
        this.name = "CoverageError";
        this.code = code;
    }

}

/**
 * Vérifie si l'emprise géographique est valide (même convention que CatalogPreview).
 *
 * @param {Object} b - emprise {left,bottom,right,top} en degrés
 * @returns {Object|null} l'emprise si valide
 */
const validBbox = (b) => {
    if (!b) {
        return null;
    }
    const { left, bottom, right, top } = b;
    if (![left, bottom, right, top].every(isNum)) {
        return null;
    }
    if (left >= right || bottom >= top) {
        return null;
    }
    if (left < -180 || right > 180 || bottom < -90 || top > 90) {
        return null;
    }
    return b;
};

/**
 * Convertit une emprise {left,bottom,right,top} en emprise OpenLayers.
 *
 * @param {Object} b - emprise
 * @returns {Array<Number>} [left, bottom, right, top]
 */
const toExtent = (b) => [b.left, b.bottom, b.right, b.top];

/**
 * Convertit une emprise OpenLayers en emprise {left,bottom,right,top}.
 *
 * @param {Array<Number>} extent - [left, bottom, right, top]
 * @returns {Object} emprise
 */
const fromExtent = ([left, bottom, right, top]) => ({ left, bottom, right, top });

/**
 * Ramène sur la borne une valeur qui la dépasse d'une erreur d'arrondi.
 *
 * @param {Number} value - valeur
 * @param {Number} limit - borne positive (180 ou 90)
 * @returns {Number} valeur arrondie
 */
const snap = (value, limit) => {
    if (Math.abs(value - limit) < EPSILON) {
        return limit;
    }
    if (Math.abs(value + limit) < EPSILON) {
        return -limit;
    }
    return value;
};

/**
 * @param {Object} b - emprise géographique
 * @returns {Object} emprise dont les bornes sont arrondies aux limites du monde
 */
const snapBbox = (b) => ({
    left : snap(b.left, 180),
    bottom : snap(b.bottom, 90),
    right : snap(b.right, 180),
    top : snap(b.top, 90)
});

/**
 * Normalise l'écriture d'un CRS pour comparaison.
 *
 * @param {*} crs - CRS déclaré
 * @returns {String} CRS normalisé
 */
const normalizeCrs = (crs) => String(crs).trim().toUpperCase();

/**
 * Lit la bbox source d'une contrainte et vérifie ses coordonnées numériques.
 *
 * @param {*} bbox - bbox déclarée
 * @returns {Object} emprise {left,bottom,right,top}
 * @throws {CoverageError} bbox inexploitable
 */
const readSourceBbox = (bbox) => {
    if (!bbox || typeof bbox !== "object" || Array.isArray(bbox)) {
        throw new CoverageError("invalid-bbox", "bbox attendue au format {left, bottom, right, top}");
    }
    const { left, bottom, right, top } = bbox;
    if (![left, bottom, right, top].every(isNum)) {
        throw new CoverageError("invalid-bbox", "coordonnées de bbox non numériques");
    }
    if (bottom >= top || left === right) {
        throw new CoverageError("invalid-bbox", "bbox vide ou inversée verticalement");
    }
    return { left, bottom, right, top };
};

/**
 * Détermine le CRS source de la bbox selon le contrat des configurations du catalogue.
 *
 * @param {String} service - service de la couche (WMTS, WMS, TMS, WFS)
 * @param {*} crs - CRS déclaré dans globalConstraint.crs
 * @returns {String} CRS source
 * @throws {CoverageError} CRS absent alors que requis, ou incompatible avec le contrat
 */
const resolveSourceCrs = (service, crs) => {
    const declared = crs === undefined || crs === null || crs === "" ? null : normalizeCrs(crs);
    if (service === "TMS") {
        if (!declared) {
            throw new CoverageError("missing-crs", `CRS absent pour une couche TMS (attendu : ${TMS_CRS})`);
        }
        if (declared !== TMS_CRS) {
            throw new CoverageError("incompatible-crs", `CRS ${crs} incompatible pour une couche TMS (attendu : ${TMS_CRS})`);
        }
        return TMS_CRS;
    }
    if (declared && declared !== GEOGRAPHIC_CRS) {
        throw new CoverageError("incompatible-crs", `CRS ${crs} incompatible (attendu : ${GEOGRAPHIC_CRS})`);
    }
    return GEOGRAPHIC_CRS;
};

/**
 * Découpe une emprise qui traverse la limite du monde (`left > right`).
 *
 * @param {Object} b - emprise {left,bottom,right,top}
 * @param {Number} minX - abscisse minimale du monde
 * @param {Number} maxX - abscisse maximale du monde
 * @returns {Array<Object>} une ou deux emprises ordinaires
 */
const splitAtWorldLimit = (b, minX, maxX) => {
    if (b.left <= b.right) {
        return [b];
    }
    return [
        { left : b.left, bottom : b.bottom, right : maxX, top : b.top },
        { left : minX, bottom : b.bottom, right : b.right, top : b.top }
    ].filter((piece) => piece.left < piece.right);
};

/**
 * Normalise la couverture déclarée d'une couche du catalogue en emprises EPSG:4326.
 *
 * - couverture absente : `{ status : "unknown", reason : "absent" }` ;
 * - couverture exploitable : `{ status : "known", extents : [[left, bottom, right, top], ...] }`.
 *
 * @param {Object} layer - configuration de la couche (globalConstraint, service)
 * @returns {Object} couverture normalisée
 * @throws {CoverageError} métadonnée invalide ou transformation indisponible
 */
const normalizeCoverage = (layer) => {
    const constraint = layer && layer.globalConstraint;
    if (!constraint || constraint.bbox === undefined || constraint.bbox === null) {
        return { status : "unknown", reason : "absent" };
    }
    const source = readSourceBbox(constraint.bbox);
    const crs = resolveSourceCrs(layer.service, constraint.crs);

    let pieces;
    if (crs === GEOGRAPHIC_CRS) {
        pieces = splitAtWorldLimit(source, -180, 180);
    } else {
        // on souhaite une emprise géographique en EPSG:4326
        const projection = getProjection(crs);
        const worldExtent = projection && projection.getExtent();
        if (!worldExtent || !getTransform(projection, GEOGRAPHIC_CRS)) {
            throw new CoverageError("transform-unavailable", `Impossible de convertir l'emprise de ${crs} vers ${GEOGRAPHIC_CRS}`);
        }
        pieces = splitAtWorldLimit(source, worldExtent[0], worldExtent[2])
            .map((piece) => fromExtent(transformExtent(toExtent(piece), projection, GEOGRAPHIC_CRS, EDGE_STOPS)));
    }

    const extents = pieces.map((piece) => {
        const bbox = validBbox(snapBbox(piece));
        if (!bbox) {
            throw new CoverageError("out-of-bounds", "bbox hors des bornes géographiques après normalisation");
        }
        return toExtent(bbox);
    });
    if (!extents.length) {
        throw new CoverageError("invalid-bbox", "bbox vide après découpage");
    }
    return { status : "known", extents };
};

/**
 * Prépare l'index des couvertures de toutes les couches du catalogue.
 * Une métadonnée invalide rend la couverture inconnue et est signalée par `onInvalid` ;
 * une exception inattendue est propagée.
 *
 * @param {Array<Object>} catalogLayers - entrées { id, layer }
 * @param {Function} [onInvalid] - (id, code, message) appelée pour chaque couverture invalide
 * @returns {Map<String, Object>} couverture normalisée par identifiant de couche
 */
const prepareCoverages = (catalogLayers, onInvalid) => {
    const coveragesByLayerId = new Map();
    for (const { id, layer } of catalogLayers) {
        try {
            coveragesByLayerId.set(id, normalizeCoverage(layer));
        } catch (error) {
            if (!(error instanceof CoverageError)) {
                throw error;
            }
            coveragesByLayerId.set(id, { status : "unknown", reason : error.code });
            if (typeof onInvalid === "function") {
                onInvalid(id, error.code, error.message);
            }
        }
    }
    return coveragesByLayerId;
};

/**
 * Ramène une emprise dans le monde de référence d'une projection qui boucle horizontalement,
 * en la découpant si elle franchit la limite du monde.
 *
 * @param {Array<Number>} extent - emprise dans la projection
 * @param {Number} minX - abscisse minimale du monde
 * @param {Number} maxX - abscisse maximale du monde
 * @returns {Array<Array<Number>>} une ou deux emprises dans le monde de référence
 */
const wrapExtentX = (extent, minX, maxX) => {
    const [left, bottom, right, top] = extent;
    const width = maxX - minX;
    if (right - left >= width) {
        return [[minX, bottom, maxX, top]];
    }
    const shift = Math.floor((left - minX) / width) * width;
    const wrappedLeft = left - shift;
    const wrappedRight = right - shift;
    if (wrappedRight <= maxX) {
        return [[wrappedLeft, bottom, wrappedRight, top]];
    }
    return [
        [wrappedLeft, bottom, maxX, top],
        [minX, bottom, wrappedRight - width, top]
    ];
};

/**
 * Normalise l'emprise de la vue (rectangle englobant, y compris carte tournée)
 * en une ou plusieurs emprises EPSG:4326 comprises dans [-180, -90, 180, 90].
 * Les mondes répétés et le passage de l'antiméridien sont découpés ou translatés.
 *
 * @param {Array<Number>} extent - emprise de la vue dans sa projection
 * @param {Object|String} projection - projection de la vue
 * @returns {Array<Array<Number>>} emprises géographiques de la vue
 * @throws {CoverageError} emprise ou projection inexploitable
 */
const normalizeViewExtent = (extent, projection) => {
    if (!Array.isArray(extent) || extent.length !== 4 || !extent.every(isNum)
        || extent[0] > extent[2] || extent[1] > extent[3]) {
        throw new CoverageError("invalid-view", "emprise de vue invalide");
    }
    const viewProjection = getProjection(projection);
    if (!viewProjection) {
        throw new CoverageError("transform-unavailable", "projection de la vue inconnue");
    }
    const geographic = getProjection(GEOGRAPHIC_CRS);
    const worldExtent = viewProjection.getExtent();
    const pieces = viewProjection.canWrapX() && worldExtent
        ? wrapExtentX(extent, worldExtent[0], worldExtent[2])
        : [extent];

    let toGeographic = (piece) => piece;
    if (!equivalent(viewProjection, geographic)) {
        if (!getTransform(viewProjection, geographic)) {
            throw new CoverageError("transform-unavailable",
                `Impossible de convertir l'emprise de ${viewProjection.getCode()} vers ${GEOGRAPHIC_CRS}`);
        }
        toGeographic = (piece) => transformExtent(piece, viewProjection, geographic, EDGE_STOPS);
    }

    const extents = [];
    for (const piece of pieces) {
        const [left, bottom, right, top] = toGeographic(piece);
        const clamped = [
            Math.max(-180, snap(left, 180)),
            Math.max(-90, snap(bottom, 90)),
            Math.min(180, snap(right, 180)),
            Math.min(90, snap(top, 90))
        ];
        if (!clamped.every(isNum)) {
            throw new CoverageError("invalid-view", "emprise de vue non transformable");
        }
        if (clamped[0] <= clamped[2] && clamped[1] <= clamped[3]) {
            extents.push(clamped);
        }
    }
    if (!extents.length) {
        throw new CoverageError("invalid-view", "emprise de vue hors des bornes géographiques");
    }
    return extents;
};

/**
 * Teste si une couverture connue intersecte l'une des emprises de la vue
 * (intersection partielle et contact de bordure inclus).
 *
 * @param {Array<Array<Number>>} currentViewExtents - emprises de la vue
 * @param {Object} coverage - couverture connue { extents }
 * @returns {Boolean} intersection
 */
const intersectsView = (currentViewExtents, coverage) => {
    return currentViewExtents.some((viewExtent) => {
        return coverage.extents.some((coverageExtent) => intersects(viewExtent, coverageExtent));
    });
};

/**
 * Retourne la couverture préparée d'une couche.
 *
 * @param {Map<String, Object>} coveragesByLayerId - index des couvertures
 * @param {String} id - identifiant de couche
 * @returns {Object} couverture
 * @throws {Error} couverture non préparée
 */
const coverageOf = (coveragesByLayerId, id) => {
    const layerCoverage = coveragesByLayerId.get(id);
    if (!layerCoverage) {
        throw new Error("Couverture non préparée pour la couche : " + id);
    }
    return layerCoverage;
};

/**
 * Identifiants des couches autorisées par le filtre géographique : couches intersectant
 * la vue, couches à couverture inconnue et couches sélectionnées.
 *
 * @param {Array<Object>} catalogLayers - entrées { id, layer }
 * @param {Array<Array<Number>>} currentViewExtents - emprises de la vue (EPSG:4326)
 * @param {Map<String, Object>} coveragesByLayerId - couvertures normalisées
 * @param {Set<String>} selectedLayersId - couches du catalogue présentes sur la carte
 * @returns {Set<String>} identifiants autorisés
 */
const collectAllowedLayersId = (catalogLayers, currentViewExtents, coveragesByLayerId, selectedLayersId) => {
    const allowedLayersId = new Set();
    for (const { id } of catalogLayers) {
        const layerCoverage = coverageOf(coveragesByLayerId, id);
        if (selectedLayersId.has(id) || layerCoverage.status === "unknown") {
            allowedLayersId.add(id);
            continue;
        }
        if (intersectsView(currentViewExtents, layerCoverage)) {
            allowedLayersId.add(id);
        }
    }
    return allowedLayersId;
};

/**
 * Identifiants des couches sélectionnées dont la couverture connue n'intersecte pas la vue.
 * Une couverture inconnue n'est jamais présentée comme hors emprise.
 *
 * @param {Array<Object>} catalogLayers - entrées { id, layer }
 * @param {Array<Array<Number>>} currentViewExtents - emprises de la vue (EPSG:4326)
 * @param {Map<String, Object>} coveragesByLayerId - couvertures normalisées
 * @param {Set<String>} selectedLayersId - couches du catalogue présentes sur la carte
 * @returns {Set<String>} identifiants à griser
 */
const collectSelectedOutsideExtentLayersId = (catalogLayers, currentViewExtents, coveragesByLayerId, selectedLayersId) => {
    const outsideLayersId = new Set();
    for (const { id } of catalogLayers) {
        if (!selectedLayersId.has(id)) {
            continue;
        }
        const layerCoverage = coverageOf(coveragesByLayerId, id);
        if (layerCoverage.status === "known" && !intersectsView(currentViewExtents, layerCoverage)) {
            outsideLayersId.add(id);
        }
    }
    return outsideLayersId;
};

/**
 * Égalité de deux ensembles (taille puis appartenance de chaque élément).
 *
 * @param {Set|null} a - ensemble
 * @param {Set|null} b - ensemble
 * @returns {Boolean} ensembles égaux
 */
const sameSet = (a, b) => {
    if (!a || !b || a.size !== b.size) {
        return false;
    }
    for (const value of a) {
        if (!b.has(value)) {
            return false;
        }
    }
    return true;
};

export {
    CoverageError,
    isNum,
    validBbox,
    toExtent,
    normalizeCoverage,
    prepareCoverages,
    wrapExtentX,
    normalizeViewExtent,
    intersectsView,
    collectAllowedLayersId,
    collectSelectedOutsideExtentLayersId,
    sameSet
};
