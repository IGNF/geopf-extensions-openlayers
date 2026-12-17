/**
 * Utilitaires pour les entrées du catalogue de couches.
 * Les entrées sont indexées par clé "NAME$SERVICE_ID",
 * ex. "ORTHOIMAGERY.ORTHOPHOTOS$GEOPORTAIL:OGC:WMTS" ou "PLAN.IGN$GEOPORTAIL:TMS".
 */
var CatalogUtils = {
    /**
     * Recherche la clé d'une couche du catalogue à partir de son nom et de son service.
     * Le nom doit être identique. Le service peut être le type seul ("WMTS")
     * ou l'identifiant de service complet ou partiel ("GEOPORTAIL:TMS", "OGC:WMTS").
     *
     * @param {Object<String, Object>} layers - Couches du catalogue, indexées par clé.
     * @param {String} name - Nom de la couche.
     * @param {String} service - Service de la couche.
     * @returns {String|null} Clé de la couche, ou null si elle est absente.
     * @example
     * getLayerKey(layers, "ORTHOIMAGERY.ORTHOPHOTOS", "WMTS"); // "ORTHOIMAGERY.ORTHOPHOTOS$GEOPORTAIL:OGC:WMTS"
     * getLayerKey(layers, "PLAN.IGN", "GEOPORTAIL:TMS"); // "PLAN.IGN$GEOPORTAIL:TMS"
     */
    getLayerKey : function (layers, name, service) {
        if (!layers || typeof layers !== "object" || !name || !service) {
            return null;
        }
        for (const key of Object.keys(layers)) {
            const index = key.lastIndexOf("$");
            if (index === -1 || key.slice(0, index) !== name) {
                continue;
            }
            const serviceId = key.slice(index + 1);
            if (serviceId === service || serviceId.endsWith(":" + service)) {
                return key;
            }
        }
        return null;
    }
};

export default CatalogUtils;
