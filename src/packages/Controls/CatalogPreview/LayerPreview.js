import LruCache from "./LruCache.js";
import computePreviewView from "./computePreviewView.js";
import createPreviewDom, { LABELS } from "./PreviewDom.js";
import MapPreview from "./MapPreview.js";

/** Échelle de référence des zones (annexe A.1). */
const REF_SCALE = 50000;
const ADD_ATTRIBUTION_WINDOW = 10000;

/** 
 * Zones de référence,
 * par ordre de priorité (annexe A.1).
 */
const DEFAULTS_ZONES = [
    { id : "paris", name : "Paris", center : [2.3522, 48.8566] },
    { id : "lyon", name : "Lyon", center : [4.8357, 45.764] },
    { id : "marseille", name : "Marseille", center : [5.3698, 43.2965] },
    { id : "bordeaux", name : "Bordeaux", center : [-0.5792, 44.8378] },
    { id : "strasbourg", name : "Strasbourg", center : [7.7521, 48.5734] },
    { id : "brest", name : "Brest", center : [-4.4861, 48.3904] },
    { id : "grenoble", name : "Grenoble", center : [5.7245, 45.1885] },
    { id : "fort-de-france", name : "Fort-de-France", center : [-61.0588, 14.6161] },
    { id : "pointe-a-pitre", name : "Pointe-à-Pitre", center : [-61.551, 16.241] },
    { id : "cayenne", name : "Cayenne", center : [-52.3135, 4.9224] },
    { id : "saint-denis", name : "Saint-Denis (La Réunion)", center : [55.4504, -20.8789] },
    { id : "mamoudzou", name : "Mamoudzou", center : [45.2279, -12.7871] }
];

/** 
 * Valeurs par défaut des options 
 * (PRV-FUN-010, PRV-PERF-021, PRV-PERF-030).
 */
export const DEFAULTS_OPTIONS = {
    intentDelay : 350,
    closeDelay : 150,
    loadTimeout : 6000,
    cacheSize : 8,
    respectSaveData : true,
    zones : DEFAULTS_ZONES
};

/**
 * Erreur typée codes : 
 * - unknown-layer
 * - no-view
 * - no-host
 * - layer-factory
 * @private
 */
class PreviewError extends Error {

    /**
     * @param {String} code - code d'erreur
     * @param {Error} [cause] - cause
     */
    constructor (code, cause) {
        super(code);
        this.code = code;
        this.cause = cause;
    }

}

/**
 * @typedef {Object} LayerPreviewOptions
 * @property {HTMLElement} target - conteneur fourni par l'hôte (bulle) ; la classe n'écrit que dedans
 * @property {Function} createLayer - fabrique (entry) → NOUVELLE couche, sans effet de bord
 * @property {Function} createBasemap - fabrique () → couche de fond neutre
 * @property {Function} resolveLayer - (layerId) → entrée du catalogue
 * @property {Function} [getCurrentView] - () → {center:[lon,lat], scaleDenominator}|null
 * @property {Function} [onEvent] - ({type:"open"|"ready"|"warning"|"error", layerId, trigger, ...}) → void
 * @property {Number} [intentDelay=350] - délai d'intention au survol (ms)
 * @property {Number} [closeDelay=150] - délai de fermeture au survol (ms)
 * @property {Number} [loadTimeout=6000] - délai de chargement maximal (ms)
 * @property {Number} [cacheSize=8] - taille du cache de couches
 * @property {Boolean} [respectSaveData=true] - pas d'aperçu au survol si `saveData`
 * @property {Array} [zones] - zones de référence
 */

/**
 * Aperçu d'une couche du catalogue dans une mini-carte 
 * (SPEC-CAT-PRV-001 §7.3 à 7.5).
 *
 * Une instance gère une mini-carte ({@link MapPreview}) 
 * et un seul aperçu actif à la fois (PRV-FUN-051). 
 * La carte est créée à la première ouverture et réutilisée ensuite.
 *
 * @example
 * var preview = new LayerPreview({ target, createLayer, createBasemap, resolveLayer });
 * preview.open("PLAN.IGN:TMS", { trigger : "pointer" });
 * preview.close({ trigger : "pointer" });
 * preview.dispose();
 */
class LayerPreview {

    /**
     * @param {LayerPreviewOptions} options - options
     */
    constructor (options) {
        ["target", "createLayer", "createBasemap", "resolveLayer"].forEach((k) => {
            if (!options || !options[k]) {
                throw new TypeError(`LayerPreview: option "${k}" requise`);
            }
        });
        this.options = Object.assign({}, DEFAULTS_OPTIONS, options);
        Object.keys(DEFAULTS_OPTIONS).forEach((key) => {
            if (this.options[key] === undefined) {
                this.options[key] = DEFAULTS_OPTIONS[key];
            }
        });

        this._dom = createPreviewDom();
        this._host = this.options.target;
        this._host.appendChild(this._dom.root);

        this._cache = new LruCache(this.options.cacheSize, MapPreview.disposeLayer);
        this._mapPreview = null;
        this._activeId = null; // id de l'aperçu demandé/ouvert
        this._lastTrigger = null;
        this._openedAt = null;
        this._token = 0; // invalide les chargements obsolètes (PRV-FUN-054)
        this._intentTimer = null;
        this._closeTimer = null;
        this._intentPending = false;
        this._disposed = false;

        // Survol de la bulle : on la garde ouverte tant que le pointeur y est (PRV-FUN-052, WCAG 1.4.13)
        this._onRootEnter = () => {
            if (this._lastTrigger === "pointer") {
                clearTimeout(this._closeTimer);
            }
        };
        this._onRootLeave = () => {
            if (this._lastTrigger === "pointer") {
                this._scheduleClose();
            }
        };
        // Échap ferme l'aperçu (PRV-FUN-050)
        this._onKeyDown = (e) => {
            if (e.key === "Escape") {
                this._doClose();
            }
        };
        this._dom.root.addEventListener("pointerenter", this._onRootEnter);
        this._dom.root.addEventListener("pointerleave", this._onRootLeave);
        this._dom.onRetry(() => {
            const id = this._activeId;
            const trigger = this._lastTrigger === "inline" ? "inline" : "focus";
            this._activeId = null;
            if (id) {
                this.open(id, { trigger });
            }
        });
    }

    /**
     * Ouvre l'aperçu de `layerId`. Remplace l'aperçu en cours le cas échéant.
     * Avec le déclencheur "pointer", rien n'est fait avant `intentDelay` (PRV-FUN-014).
     * Une couche dont `preview.disabled` vaut true ne peut pas être prévisualisée.
     *
     * @param {String} layerId - identifiant de la couche
     * @param {Object} [opts] - options
     * @param {String} [opts.trigger="pointer"] - "pointer" | "focus" | "inline"
     * @param {HTMLElement} [opts.target] - conteneur du moment (bulle ou détail de ligne)
     */
    open (layerId, { trigger = "pointer", target } = {}) {
        if (this._disposed) {
            return;
        }
        if (this.options.resolveLayer(layerId)?.preview?.disabled === true) {
            this._doClose();
            return;
        }
        clearTimeout(this._closeTimer);
        if (layerId === this._activeId && (!target || target === this._host)) {
            return; // déjà ouvert ou en cours
        }

        clearTimeout(this._intentTimer);
        const myToken = ++this._token;
        this._activeId = layerId;
        this._lastTrigger = trigger;
        this._openedAt = null;

        // Conteneur du moment : on déplace le DOM de l'aperçu, la carte suit.
        if (target && target !== this._host) {
            this._host = target;
            this._host.appendChild(this._dom.root);
        }

        const saveData = typeof navigator !== "undefined" && navigator.connection && navigator.connection.saveData;
        if (trigger === "pointer" && this.options.respectSaveData && saveData) {
            this._activeId = null; // PRV-FUN-013
            this._lastTrigger = null;
            return;
        }
        document.addEventListener("keydown", this._onKeyDown);

        // PRV-FUN-010/014 : intention avant tout travail ; sinon on sort du gestionnaire (PRV-PERF-032).
        this._intentPending = true;
        this._intentTimer = setTimeout(() => {
            this._intentPending = false;
            this._run(layerId, trigger, myToken);
        }, trigger === "pointer" ? this.options.intentDelay : 0);
    }

    /**
     * Ferme l'aperçu. Avec `trigger: "pointer"`, la fermeture est différée de `closeDelay`
     * (annulée si le pointeur entre dans la bulle ou si un nouvel `open` survient).
     *
     * @param {Object} [opts] - options
     * @param {String} [opts.trigger] - "pointer" pour une fermeture différée
     */
    close ({ trigger } = {}) {
        if (this._disposed) {
            return;
        }
        if (trigger === "pointer" && this._activeId !== null && !this._intentPending) {
            this._scheduleClose();
            return;
        }
        this._doClose(); // rien d'affiché si l'intention n'est pas écoulée : on annule tout de suite
    }

    /**
     * Consigne l'ajout de la couche prévisualisée au Catalogue, s'il est encore actif.
     * @param {Object} event - événement `catalog:layer:add`
     */
    recordLayerAdd (event) {
        if (this._disposed || this._activeId === null || this._openedAt === null) {
            return;
        }
        const entry = this.options.resolveLayer(this._activeId);
        if (!entry || entry.name !== event.name || entry.service !== event.service) {
            return;
        }
        const duration = performance.now() - this._openedAt;
        if (duration < 0 || duration > ADD_ATTRIBUTION_WINDOW) {
            return;
        }
        this._emit("add", {
            layerId : this._activeId,
            trigger : this._lastTrigger,
            value : Math.round(duration)
        });
    }

    /**
     * Libère la mini-carte, le cache de couches, les écouteurs et le DOM.
     * À appeler une seule fois, à la destruction du widget ou du panneau.
     */
    dispose () {
        if (this._disposed) {
            return;
        }
        this._disposed = true;
        clearTimeout(this._intentTimer);
        clearTimeout(this._closeTimer);
        this._token++;
        document.removeEventListener("keydown", this._onKeyDown);
        this._dom.root.removeEventListener("pointerenter", this._onRootEnter);
        this._dom.root.removeEventListener("pointerleave", this._onRootLeave);
        if (this._mapPreview) {
            this._mapPreview.dispose(); // retire les couches de la carte avant de les libérer
        }
        this._mapPreview = null;
        this._cache.clear(); // dispose chaque couche (PRV-PERF-060)
        this._dom.destroy();
    }

    // ################################################################### //
    // ######################## private methods ########################## //
    // ################################################################### //

    /**
     * @param {String} type - type d'événement
     * @param {Object} data - données
     * @private
     */
    _emit (type, data) {
        try {
            if (this.options.onEvent) {
                this.options.onEvent(Object.assign({ type }, data));
            }
        } catch (e) {
            // un callback hôte ne doit jamais casser l'aperçu
        }
    }

    /** @private */
    _scheduleClose () {
        clearTimeout(this._closeTimer);
        this._closeTimer = setTimeout(() => this._doClose(), this.options.closeDelay);
    }

    /** @private */
    _doClose () {
        clearTimeout(this._intentTimer);
        clearTimeout(this._closeTimer);
        this._intentPending = false;
        if (this._activeId === null) {
            return;
        }
        this._token++;
        this._activeId = null;
        this._lastTrigger = null;
        this._openedAt = null;
        document.removeEventListener("keydown", this._onKeyDown);
        if (this._mapPreview) {
            this._mapPreview.clearLayer(); // la couche reste en cache
        }
        this._dom.hide();
    }

    /**
     * @param {String} layerId - identifiant de la couche
     * @param {String} trigger - déclencheur
     * @param {Number} myToken - jeton de la demande
     * @private
     */
    async _run (layerId, trigger, myToken) {
        const stale = () => this._disposed || myToken !== this._token;
        const t0 = performance.now();
        this._openedAt = t0;
        if (performance.mark) {
            performance.mark("prv:open");
        }
        this._emit("open", { layerId, trigger });

        this._dom.show();
        this._dom.setLoading(); // squelette < 100 ms (PRV-PERF-031)

        let current = null;
        let view = null;
        try {
            if (!this._mapPreview) {
                if (!this._dom.mapEl.isConnected) {
                    throw new PreviewError("no-host");
                }
                this._mapPreview = new MapPreview({
                    target : this._dom.mapEl,
                    basemap : this.options.createBasemap()
                });
            } else {
                this._mapPreview.updateSize();
            }

            current = this.options.getCurrentView ? this.options.getCurrentView() : null;
            const entry = this.options.resolveLayer(layerId);
            if (!entry) {
                throw new PreviewError("unknown-layer");
            }
            const title = entry.title || entry.name || layerId;
            this._dom.setTitle(title); // textContent : jamais de HTML

            view = computePreviewView({
                constraint : entry.globalConstraint,
                current : current,
                zoneOverride : entry.preview?.zone,
                zones : this.options.zones,
                referenceScale : REF_SCALE
            });
            if (!view) {
                throw new PreviewError("no-view");
            }
            if (entry.preview?.zone !== undefined && view.mode !== "editorial") {
                this._emit("warning", { layerId, trigger, code : "preview-outside-bbox" });
            }

            let layer = this._cache.get(layerId);
            if (!layer) {
                try {
                    layer = this.options.createLayer(entry);
                } catch (e) {
                    throw new PreviewError("layer-factory", e);
                }
                this._cache.set(layerId, layer);
            }

            this._mapPreview.show(layer, view);
            await this._mapPreview.whenReady(this.options.loadTimeout);
            if (stale()) {
                return;
            }

            const label = LABELS.zone[view.mode](view);
            this._dom.setReady({
                label : label,
                note : LABELS.note[view.mode],
                ariaLabel : `Aperçu cartographique de la couche ${title}. ${label}.`
            });
            if (performance.mark && performance.measure) {
                performance.mark("prv:ready");
                performance.measure("prv", "prv:open", "prv:ready");
            }
            this._emit("ready", { layerId, trigger, mode : view.mode, value : Math.round(performance.now() - t0) });
        } catch (e) {
            if (stale() || (e && e.code === "cancelled")) {
                return; // jamais d'effet d'un chargement obsolète
            }
            if (this._mapPreview) {
                this._mapPreview.clearLayer();
                const center = current && current.center;
                const validCurrent = Array.isArray(center) && center.length === 2
                    && center.every(Number.isFinite) && Math.abs(center[0]) <= 180 && Math.abs(center[1]) < 90
                    && Number.isFinite(current.scaleDenominator) && current.scaleDenominator > 0;
                this._mapPreview.setView(view || (validCurrent ? current : {
                    center : DEFAULTS_ZONES[0].center,
                    scaleDenominator : REF_SCALE
                }));
            }
            const code = e instanceof PreviewError ? e.code : ((e && e.code) || "load");
            this._dom.setError(/* { withRetry : trigger === "inline" } */);
            this._emit("error", { layerId, trigger, code, value : Math.round(performance.now() - t0) });
        }
    }

}

export default LayerPreview;
