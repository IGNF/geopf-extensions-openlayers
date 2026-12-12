export namespace LABELS {
    let loading: string;
    let error: string;
    let errorNote: string;
    let retry: string;
    let escHint: string;
    let zone: {
        current: () => string;
        "scale-clamped": () => string;
        editorial: () => string;
        "reference-zone": (view: any) => string;
        "bbox-center": () => string;
    };
    let note: {
        current: string;
        "scale-clamped": string;
        editorial: string;
        "reference-zone": string;
        "bbox-center": string;
    };
}
export default createPreviewDom;
/**
 * DOM interne de l'aperçu. Tout est créé DANS le conteneur fourni ;
 * rien n'est injecté en HTML (PRV-SEC-003).
 *
 * @param {Document} [doc] - document
 * @returns {Object} API du DOM de l'aperçu
 */
declare function createPreviewDom(doc?: Document): any;
//# sourceMappingURL=PreviewDom.d.ts.map