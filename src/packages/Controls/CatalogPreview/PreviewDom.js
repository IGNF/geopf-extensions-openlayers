const NOTE_ZONE = "Aucune donnée dans la vue actuelle : l'aperçu se recentre sur une zone couverte.";

/** 
 * Libellés (PRV-UI-040, PRV-UI-041). 
 * Rendus en texte, jamais en HTML (PRV-SEC-003).
 */
export const LABELS = {
    loading : "Chargement de l'aperçu…",
    error : "Aperçu indisponible",
    errorNote : "Le service n'a pas répondu dans le délai prévu.",
    retry : "Réessayer",
    escHint : "Échap pour fermer",
    zone : {
        "current" : () => "Vue actuelle",
        "scale-clamped" : () => "Échelle adaptée à la couche",
        "editorial" : () => "Zone de prévisualisation définie pour la couche",
        "reference-zone" : (view) => `Zone de référence : ${view.zone.name}`,
        "bbox-center" : () => "Centre de l'emprise de la couche"
    },
    note : {
        "current" : "",
        "scale-clamped" : "L'aperçu conserve le centre de la carte et utilise une échelle adaptée à la plage d'affichage de la couche.",
        "editorial" : "",
        "reference-zone" : NOTE_ZONE,
        "bbox-center" : NOTE_ZONE
    }
};

/**
 * DOM interne de l'aperçu. Tout est créé DANS le conteneur fourni ;
 * rien n'est injecté en HTML (PRV-SEC-003).
 *
 * @param {Document} [doc] - document
 * @returns {Object} API du DOM de l'aperçu
 */
const createPreviewDom = (doc = document) => {
    const el = (tag, props = {}) => Object.assign(doc.createElement(tag), props);

    const root = el("div", { className : "gpf-layer-preview", hidden : true });
    const header = el("div", { className : "gpf-layer-preview__header" });
    const title = el("h3", { className : "gpf-layer-preview__title" });
    const hint = el("span", { className : "gpf-layer-preview__hint", textContent : LABELS.escHint });
    const mapEl = el("div", { className : "gpf-layer-preview__map" });
    mapEl.setAttribute("role", "img");
    const status = el("p", { 
        className : "gpf-layer-preview__status"
    });
    status.setAttribute("aria-live", "polite"); // PRV-ACC-006
    const note = el("p", { 
        className : "gpf-layer-preview__note"
    });
    const retry = el("button", {
        className : "gpf-layer-preview__retry fr-btn fr-btn--sm fr-btn--secondary",
        type : "button",
        textContent : LABELS.retry
    });

    header.append(title, hint);
    root.append(header, mapEl, status, note, retry);

    let retryHandler = null;
    retry.addEventListener("click", () => {
        if (retryHandler) {
            retryHandler();
        }
    });

    return {
        root,
        mapEl,
        onRetry (fn) {
            retryHandler = fn;
        },
        show () {
            root.hidden = false;
        },
        hide () {
            root.hidden = true;
        },
        setTitle (t) {
            title.textContent = t;
        },
        setLoading () {
            root.classList.add("gpf-layer-preview--loading");
            root.classList.remove("gpf-layer-preview--error");
            status.textContent = LABELS.loading;
            note.textContent = "";
            retry.hidden = true;
            mapEl.setAttribute("aria-label", LABELS.loading);
        },
        setReady ({ label, note : n, ariaLabel }) {
            root.classList.remove("gpf-layer-preview--loading", "gpf-layer-preview--error");
            status.textContent = label;
            note.textContent = n;
            retry.hidden = true;
            mapEl.setAttribute("aria-label", ariaLabel);
        },
        setError () {
            root.classList.remove("gpf-layer-preview--loading");
            root.classList.add("gpf-layer-preview--error");
            status.textContent = LABELS.error;
            note.textContent = LABELS.errorNote;
            retry.hidden = false; // « Réessayer » est disponible dans les deux modes (PRV-FUN-042)
            mapEl.setAttribute("aria-label", LABELS.error);
        },
        destroy () {
            root.remove();
        }
    };
};

export default createPreviewDom;
