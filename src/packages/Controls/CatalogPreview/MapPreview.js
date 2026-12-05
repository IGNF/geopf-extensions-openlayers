import Map from "ol/Map.js";
import View from "ol/View.js";
import { fromLonLat, getPointResolution } from "ol/proj.js";
import LayerUtils from "../../Utils/LayerUtils.js";

const OK_EVENTS = ["tileloadend", "imageloadend"];
const KO_EVENTS = ["tileloaderror", "imageloaderror"];

/**
 * Mini-carte OpenLayers isolée : 
 * UNE instance de ol/Map réutilisée pour tous les aperçus (PRV-PERF-011).
 * On échange la couche et la vue ; on ne recrée jamais la carte.
 */
class MapPreview {

    /**
     * Libère une couche et sa source.
     * @param {Object} layer - couche OpenLayers
     */
    static disposeLayer (layer) {
        if (!layer) {
            return;
        }
        const source = layer.getSource && layer.getSource();
        if (source && source.dispose) {
            source.dispose();
        }
        if (layer.dispose) {
            layer.dispose();
        }
    }

    /**
     * @param {Object} o - options
     * @param {HTMLElement} o.target - conteneur de la carte
     * @param {Object} o.basemap - couche de fond
     */
    constructor ({ target, basemap }) {
        this.basemap = basemap;
        this.layer = null;
        this._cancelWait = null;
        this.view = new View({ center : [0, 0], resolution : 1000 });
        this.map = new Map({
            target : target,
            layers : basemap ? [basemap] : [],
            view : this.view,
            controls : [], // non interactive (PRV-FUN-024)
            interactions : []
        });
    }

    /** Recalcule la taille (conteneur affiché ou déplacé). */
    updateSize () {
        this.map.updateSize();
    }

    /**
     * Remplace la couche d'aperçu (la précédente reste en cache, elle n'est pas
     * détruite) et applique la vue.
     * @param {Object} layer - couche
     * @param {Object} view - {center:[lon,lat], scaleDenominator}
     */
    show (layer, { center, scaleDenominator }) {
        if (this._cancelWait) {
            this._cancelWait();
        }
        this.map.updateSize();
        if (this.layer && this.layer !== layer) {
            this.map.removeLayer(this.layer);
        }
        if (this.layer !== layer) {
            this.map.addLayer(layer);
        }
        this.layer = layer;
        this.setView({ center, scaleDenominator });
    }

    /**
     * Applique la vue sans modifier les couches.
     * @param {Object} view - {center:[lon,lat], scaleDenominator}
     */
    setView ({ center, scaleDenominator }) {
        const projectedCenter = fromLonLat(center);
        const factor = getPointResolution(this.view.getProjection(), 1, projectedCenter, "m");
        this.view.setCenter(projectedCenter);
        this.view.setResolution(LayerUtils.getGroundResolutionFromScaleDenominator(scaleDenominator) / factor);
    }

    /** Retire la couche courante sans la détruire. */
    clearLayer () {
        if (this._cancelWait) {
            this._cancelWait();
        }
        if (this.layer) {
            this.map.removeLayer(this.layer);
        }
        this.layer = null;
    }

    /**
     * Résout après le rendu d'une ressource de la couche ou quand le rendu
     * complet est terminé ; rejette `{code:"load"}` si toutes les requêtes
     * échouent ou après `timeoutMs`, `{code:"cancelled"}` si remplacé ou fermé.
     * @param {Number} timeoutMs - délai maximal
     * @returns {Promise} promesse
     */
    whenReady (timeoutMs) {
        if (this._cancelWait) {
            this._cancelWait();
        }
        const source = this.layer && this.layer.getSource ? this.layer.getSource() : null;
        return new Promise((resolve, reject) => {
            let loaded = 0;
            let failed = 0;
            let finished = false;
            let timer = null;
            const onOk = () => {
                loaded++;
            };
            const onKo = () => {
                failed++;
            };
            const finish = (fn, arg) => {
                if (finished) {
                    return;
                }
                finished = true;
                clearTimeout(timer);
                if (source && source.un) {
                    source.un(OK_EVENTS, onOk);
                    source.un(KO_EVENTS, onKo);
                }
                this.map.un("rendercomplete", onRender); // eslint-disable-line no-use-before-define
                this.map.un("postrender", onPostRender); // eslint-disable-line no-use-before-define
                this._cancelWait = null;
                fn(arg);
            };
            const onPostRender = () => {
                if (loaded > 0) {
                    finish(resolve);
                }
            };
            const onRender = () => {
                if (failed > 0 && loaded === 0) {
                    finish(reject, { code : "load" });
                } else {
                    finish(resolve);
                }
            };
            if (source && source.on) {
                source.on(OK_EVENTS, onOk);
                source.on(KO_EVENTS, onKo);
            }
            this.map.on("rendercomplete", onRender);
            this.map.on("postrender", onPostRender);
            timer = setTimeout(() => finish(reject, { code : "load", message : "timeout" }), timeoutMs);
            this._cancelWait = () => finish(reject, { code : "cancelled" });
        });
    }

    /** Libère la carte, le fond et les écouteurs. */
    dispose () {
        if (this._cancelWait) {
            this._cancelWait();
        }
        this.map.getLayers().clear();
        this.map.setTarget(null);
        this.map.dispose();
        MapPreview.disposeLayer(this.basemap);
        this.layer = null;
    }

}

export default MapPreview;
