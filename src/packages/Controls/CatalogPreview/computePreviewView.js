import { getTransform, transformExtent } from "ol/proj.js";

/**
 * `computePreviewView` choisit où et à quelle échelle afficher l’aperçu, 
 * selon l’emprise et les échelles de la couche :
 * 
 * 1. Elle utilise la zone imposée si son centre est dans l'emprise.
 * 2. Sinon, elle conserve la vue courante si son centre est dans l’emprise et adapte son échelle si nécessaire.
 * 3. Sinon, elle choisit une zone de référence dans l’emprise, ou le centre de celle-ci.
 * 
 * Si l’emprise est invalide ou absente, elle renvoie `null` : 
 * l’aperçu affiche alors le fond seul.
 * 
 * La fonction choisit la vue ; elle ne charge pas la couche.
 */

/**
 * Vérifie si une valeur est un nombre fini.
 */
const isNum = Number.isFinite;

/**
 * Vérifie si l'emprise doit être convertie en EPSG:4326.
 *
 * @param {String} crs - CRS de l'emprise
 * @returns {Boolean} une transformation est nécessaire
 */
const isNeedToTransform = (crs) => crs !== "EPSG:4326";

/**
 * Vérifie si l'emprise des contraintes de la couche est valide.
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
 * Vérifie si un point est dans une emprise issue des contraintes.
 * 
 * @param {Array} point - [lon, lat]
 * @param {Object} b - emprise
 * @returns {Boolean} le point est dans l'emprise
 */
const inBbox = ([lon, lat], b) => {
    return lon >= b.left && lon <= b.right && lat >= b.bottom && lat <= b.top;
};

/**
 * Calcule la plage d'échelles valide à partir des contraintes globales.
 * 
 * @param {Object} c - contrainte globale
 * @returns {Object} plage d'échelles {min, max} (inversion tolérée)
 */
const scaleRange = (c) => {
    let min = isNum(c.minScaleDenominator) ? c.minScaleDenominator : -Infinity;
    let max = isNum(c.maxScaleDenominator) ? c.maxScaleDenominator : Infinity;
    if (min > max) {
        [min, max] = [max, min];
    }
    return { min, max };
};

/**
 * Contraint une échelle dans une plage donnée.
 * 
 * @param {Number} s - échelle à contraindre
 * @param {Object} param1 - plage d'échelles {min, max}
 * @returns {Number} échelle contrainte dans la plage
 */
const clamp = (s, { min, max }) => Math.min(Math.max(s, min), max);

/**
 * Choisit la vue de l'aperçu (fonction pure, annexe A.2).
 *
 * @param {Object} p - paramètres
 * @param {Object} p.constraint - globalConstraint de la couche {bbox, crs, minScaleDenominator, maxScaleDenominator}
 * @param {Object|null} [p.current] - vue courante {center:[lon,lat], scaleDenominator}
 * @param {Object} [p.zoneOverride] - zone imposée {center:[lon,lat], scaleDenominator}
 * @param {Array} p.zones - zones de référence
 * @param {Number} p.referenceScale - dénominateur d'échelle de référence
 * @returns {Object|null} {mode, center, scaleDenominator, zone?} ou null (pas de vue possible)
 */
const computePreviewView = ({ constraint, current = null, zoneOverride, zones, referenceScale }) => {
    const sourceBbox = constraint && constraint.bbox;
    if (!sourceBbox) {
        return null;
    }
    const { left, bottom, right, top } = sourceBbox;
    if (![left, bottom, right, top].every(isNum) || left >= right || bottom >= top) {
        return null;
    }
    let geographicBbox = sourceBbox;

    const crs = constraint.crs ?? "EPSG:4326";
    if (isNeedToTransform(crs)) {
        // on souhaite une emprise géographique en EPSG:4326
        if (!getTransform(crs, "EPSG:4326")) {
            throw new Error(`Impossible de convertir l'emprise de ${crs} vers EPSG:4326`);
        }
        const [west, south, east, north] = transformExtent([left, bottom, right, top], crs, "EPSG:4326");
        geographicBbox = { left : west, bottom : south, right : east, top : north };
    }

    const bbox = validBbox(geographicBbox);
    if (!bbox) {
        return null;
    }

    const range = scaleRange(constraint);

    if (zoneOverride !== undefined) {
        const center = zoneOverride && zoneOverride.center;
        const scale = zoneOverride && zoneOverride.scaleDenominator;
        if (!Array.isArray(center) || center.length !== 2 || !center.every(isNum)
            || Math.abs(center[0]) > 180 || Math.abs(center[1]) >= 90 || !isNum(scale) || scale <= 0) {
            const error = new TypeError("Zone de prévisualisation imposée invalide");
            error.code = "invalid-preview";
            throw error;
        }
        if (inBbox(center, bbox)) {
            return { mode : "editorial", center, scaleDenominator : clamp(scale, range) };
        }
    }

    const c = current && current.center;
    const s = current && current.scaleDenominator;
    if (Array.isArray(c) && c.length === 2 && c.every(isNum) && isNum(s) && s > 0 && inBbox(c, bbox)) {
        const clamped = clamp(s, range);
        return clamped === s
            ? { mode : "current", center : c, scaleDenominator : s }
            : { mode : "scale-clamped", center : c, scaleDenominator : clamped };
    }

    // FIXME
    // gérer le cas où aucune zone ne correspond.
    // comment calculer la meilleure échelle ?

    const refScale = clamp(referenceScale, range);
    const zone = zones.find((z) => inBbox(z.center, bbox));
    if (zone) {
        return {
            mode : "reference-zone",
            center : zone.center,
            scaleDenominator : refScale,
            zone : { id : zone.id, name : zone.name }
        };
    }
    return {
        mode : "bbox-center",
        center : [(bbox.left + bbox.right) / 2, (bbox.bottom + bbox.top) / 2],
        scaleDenominator : refScale
    };
};

export default computePreviewView;
