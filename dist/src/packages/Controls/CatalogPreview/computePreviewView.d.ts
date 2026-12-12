export default computePreviewView;
/**
 * Choisit la vue de l'aperçu (fonction pure, annexe A.2).
 *
 * @param {Object} p - paramètres
 * @param {Object} p.constraint - globalConstraint de la couche {bbox, crs, minScaleDenominator, maxScaleDenominator}
 * @param {Object|null} [p.current] - vue courante {center:[lon,lat], scaleDenominator}
 * @param {Object} [p.zoneOverride] - zone imposée {center:[lon,lat], scaleDenominator}
 * @param {Array} p.zones - zones de référence
 * @param {Number} p.referenceScale - dénominateur d'échelle de repli si la plage est incomplète
 * @returns {Object|null} {mode, center, scaleDenominator, zone?} ou null (pas de vue possible)
 */
declare function computePreviewView({ constraint, current, zoneOverride, zones, referenceScale }: {
    constraint: any;
    current?: any | null;
    zoneOverride?: any;
    zones: any[];
    referenceScale: number;
}): any | null;
//# sourceMappingURL=computePreviewView.d.ts.map