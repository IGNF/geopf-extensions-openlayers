/**
 * @summary
 * Implémentation IoC du service d'envoi d'un signalement vers le service Anomaily.
 *
 * Le service Anomaily expose `POST /anomaly` : il reçoit en une seule requête
 * les métadonnées du signalement, le croquis KML et les couches du permalien,
 * puis envoie les e-mails (équipe IGN + accusé de réception au déclarant).
 *
 * Pour l'exemple, pas de GéoCaptcha : le service doit être lancé
 * avec GEOCAPTCHA_ENABLED=false.
 *
 * Adapté de l'implémentation de cartes.gouv.fr-entree-carto
 * (src/features/reportingActions/iocServiceAction.js).
 *
 * @example
 * var service = new MyServiceAction({
 *     url : "http://localhost:3000", // URL du service Anomaily
 *     map : map                      // carte, pour le zoom et les couches du permalien
 * });
 * reporting.setComponentService(service);
 */
class MyServiceAction {
    /**
     * @param {Object} [options] - options
     * @param {String} [options.url="https://cartes.gouv.fr/anomaily"] - URL du service Anomaily
     * @param {ol.Map} [options.map] - carte, utilisée pour le zoom et les couches du permalien
     */
    constructor (options) {
        console.info("MyServiceAction constructor");
        options = options || {};
        this.url = (options.url || "https://cartes.gouv.fr/anomaily").replace(/\/+$/, "");
        this.map = options.map || null;
    }
    // ######################################################## //
    // ########################## API ######################### //
    active () {
        console.info("MyServiceAction active");
    }
    disable () {
        console.info("MyServiceAction disable");
    }
    send (data) {
        console.info("MyServiceAction send");
        return this.#send(data);
    }
    clear () {
        console.info("MyServiceAction clear");
    }
    // ######################################################## //
    // ######################### privates ##################### //

    /**
     * Couches visibles de la carte, au format du permalien cartes.gouv.fr :
     * LAYERID(position;opacity;visible;grayscale)
     * ex. ORTHOIMAGERY.ORTHOPHOTOS$GEOPORTAIL:OGC:WMTS(1;0.5;1;0)
     * Seules les couches Géoplateforme (propriétés name et service) sont retenues.
     * @returns {Array<String>} couches
     */
    #getLayers () {
        if (!this.map) {
            return [];
        }
        var layers = [];
        this.map.getLayers().getArray().forEach((layer) => {
            if (!layer.getVisible()) {
                return;
            }
            var gp = layer.name ? layer : (layer.getSource && layer.getSource()) || {};
            if (!gp.name || !gp.service) {
                return;
            }
            var id = `${gp.name}$GEOPORTAIL:OGC:${gp.service}`;
            layers.push(`${id}(${layers.length + 1};${layer.getOpacity()};1;0)`);
        });
        return layers;
    }

    /**
     * KML par défaut si aucun croquis n'a été renseigné :
     * un point positionné sur la saisie initiale
     * @param {Array<Number>} location - coordonnées en EPSG:4326
     * @returns {String} KML
     */
    #getDefaultKml (location) {
        return `<kml xmlns="http://www.opengis.net/kml/2.2">
  <Placemark>
    <name>Signalement</name>
    <Point>
      <coordinates>${location[0]},${location[1]}</coordinates>
    </Point>
  </Placemark>
</kml>`;
    }

    async #send (data) {
        console.info("MyServiceAction #send", data);

        var location = data.location.features[0].geometry.coordinates;
        var crs = data.location.crs.properties.name;
        if (crs !== "EPSG:4326") {
            location = ol.proj.transform(location, crs, "EPSG:4326");
        }

        var name = data.name + " (Anomalie) (cartes.gouv.fr)";

        var body = {
            anomaly : {
                name : name,
                description : data.desc,
                theme : data.theme,
                mail : data.mail,
                center : location
            },
            drawing : {
                kml : data.drawing || this.#getDefaultKml(location),
                layername : name,
                name : name
            }
        };
        if (this.map) {
            body.anomaly.zoom = Math.round(this.map.getView().getZoom());
        }
        var layers = this.#getLayers();
        if (layers.length) {
            body.layers = layers;
        }

        const response = await fetch(this.url + "/anomaly", {
            method : "POST",
            headers : {
                "Content-Type" : "application/json"
            },
            mode : "cors",
            body : JSON.stringify(body)
        });

        if (!response.ok) {
            const error = await response.json().catch(() => null);
            const message = (error && error.message) || "Erreur inconnue";
            throw new Error(`Erreur du service (${response.status}) : ${message}`);
        }

        return response.json().catch(() => null);
    }

}
if (typeof window !== "undefined") {
    window.MyServiceAction = MyServiceAction;
}
// EOF
