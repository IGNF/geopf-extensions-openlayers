import Logger from "../Utils/LoggerByDefault";
import AbstractSearchService from "./AbstractSearchService";
import IGNSearchService from "./IGNSearchService";
import { isCommuneCode, formatCommuneLabel, communeFromPlaceAttributes } from "../Utils/CommuneUtils";
import { isException, getExceptionParams } from "../Controls/SearchEngine/SearchEngineException";

var logger = Logger.getLogger("searchengine");

/**
 * Catégories du géocodage Géoplateforme (index "poi") retenues pour les communes.
 * @type {Array<String>}
 */
const COMMUNE_CATEGORIES = ["commune", "arrondissement municipal"];

/**
 * @classdesc
 * Service de recherche de communes, par nom, code postal ou code INSEE.
 * - nom : géocodage Géoplateforme (index "poi", catégories commune et arrondissement municipal)
 *   via un IGNSearchService interne (bibliothèque d'accès) ;
 * - code INSEE ou code postal : API geo.api.gouv.fr (le géocodage ne résout pas les codes INSEE) ;
 * - noms de moins de 3 caractères (ex. "By") : table des exceptions, sans requête.
 *
 * Les résultats sont des {@link CommuneResult}, envoyés par l'événement "autocomplete".
 * Les communes découpées en arrondissements municipaux (Paris, Lyon, Marseille) sont remplacées
 * par leurs arrondissements, qui portent les parcelles cadastrales.
 *
 * @alias ol.service.CommuneSearchService
 * @module SearchService
 * @extends AbstractSearchService
 */
class CommuneSearchService extends AbstractSearchService {

    /**
     * Constructeur du service de recherche de communes.
     * @constructor
     * @param {AbstractSearchServiceOptions} options Options du service
     * @param {Object} [options.searchOptions] Options passées au géocodage (serverUrl, apiKey...)
     * @param {Number} [options.limit=10] Nombre maximal de communes proposées par le géocodage
     * @fires autocomplete
     * @fires error
     */
    constructor (options) {
        options = options || {};
        super(options);
        /**
         * Nom de la classe (heritage)
         * @private
         */
        this.CLASSNAME = "CommuneSearchService";

        /**
         * Version de la requête en cours : les réponses des requêtes plus anciennes sont ignorées.
         * @type {Number}
         * @private
         */
        this._version = 0;

        /**
         * Service IGN utilisé pour le géocodage des noms de communes.
         * @type {IGNSearchService}
         * @private
         */
        this.ignService = new IGNSearchService({
            autocomplete : false,
            index : "poi",
            limit : typeof options.limit === "number" ? options.limit : 10,
            returnTrueGeometry : false,
            searchOptions : {
                serviceOptions : options.searchOptions || {}
            }
        });
        this.ignService.on(this.SEARCH_EVENT, this._onGeocode.bind(this));
        this.ignService.on(this.ERROR_EVENT, this._onGeocodeError.bind(this));
    }

    /**
     * Recherche les communes correspondant à la saisie.
     * Le résultat est envoyé par l'événement "autocomplete" (`result` : liste de {@link CommuneResult},
     * `query` : saisie recherchée).
     * @override
     * @param {String} text Nom, code postal ou code INSEE
     */
    autocomplete (text) {
        this.cancel();
        const query = (text || "").trim();
        const version = this._version;
        this._query = query;

        if (isCommuneCode(query)) {
            this._requestGeoAPI(query.toUpperCase()).then(communes => {
                if (version === this._version) {
                    this._dispatchCommunes(communes, query);
                }
            }).catch(error => {
                if (version === this._version) {
                    this._dispatchError(error, query);
                }
            });
        } else if (isException(query)) {
            const params = getExceptionParams(query);
            this._dispatchCommunes([{ nom : params.nomCommune, code : params.codeCommune, arrond : "" }], query);
        } else if (query.length >= 3) {
            this.ignService.search({
                location : query,
                filters : {
                    category : COMMUNE_CATEGORIES
                }
            });
        } else {
            this._dispatchCommunes([], query);
        }
    }

    /**
     * Retourne le libellé d'une commune : « Nom de la commune (code INSEE) ».
     * @override
     * @param {CommuneResult} commune Commune
     * @returns {String} Libellé
     */
    getItemTitle (commune) {
        return formatCommuneLabel(commune);
    }

    /**
     * Ignore les réponses des requêtes en cours.
     * @override
     */
    cancel () {
        this._version += 1;
        this.ignService.cancel();
    }

    /**
     * Réponse du géocodage d'un nom de commune.
     * @private
     */
    _onGeocode () {
        const communes = (this.ignService.getResult() || [])
            .map(location => communeFromPlaceAttributes(location.placeAttributes))
            .filter(commune => commune);
        this._dispatchCommunes(communes, this._query);
    }

    /**
     * Erreur du géocodage d'un nom de commune.
     * @private
     * @param {Object} e Événement d'erreur du service IGN
     */
    _onGeocodeError (e) {
        this._dispatchError(e.error, this._query);
    }

    /**
     * Envoie la liste des communes trouvées.
     * @private
     * @param {Array<CommuneResult>} communes Communes
     * @param {String} query Saisie recherchée
     */
    _dispatchCommunes (communes, query) {
        this._autocompleteLocations = communes;
        this.dispatchEvent({
            type : this.AUTOCOMPLETE_EVENT,
            result : communes,
            query : query
        });
    }

    /**
     * Envoie une erreur de service.
     * @private
     * @param {Error|ErrorService} error Erreur
     * @param {String} query Saisie recherchée
     */
    _dispatchError (error, query) {
        logger.warn(error);
        this._autocompleteLocations = [];
        this.dispatchEvent({
            type : this.ERROR_EVENT,
            error : error,
            query : query
        });
    }

    /**
     * Récupère les communes d'un code INSEE ou d'un code postal via l'API geo.api.gouv.fr.
     * Les arrondissements municipaux (Paris, Lyon, Marseille) sont renvoyés avec le code
     * de leur commune (`code`) et celui de l'arrondissement (`arrond`).
     * @see {@link https://geo.api.gouv.fr/}
     * @private
     * @param {String} code Code INSEE ou code postal
     * @returns {Promise<Array<CommuneResult>>} Communes trouvées (rejetée en cas d'erreur réseau ou après 10 s)
     */
    async _requestGeoAPI (code) {
        const baseURL = "https://geo.api.gouv.fr/communes";
        const url1 = `${baseURL}?code=${code}&format=json&fields=nom,code`;
        const url2 = `${baseURL}?codePostal=${code}&format=json&fields=nom,codesPostaux`;
        // Requêtes simples (sans en-tête Content-Type) : pas de requête CORS préalable (OPTIONS),
        // parfois très lente sur geo.api.gouv.fr. Abandon au bout de 10 s.
        const param = {
            signal : AbortSignal.timeout(10000)
        };
        // Fetch both insee code and postal code
        const fetchtable = [
            fetch(url1, param),
            fetch(url2, param),
        ];
        // For municipal arrondissements, fetch them too
        if (/^75|^6900|^6938|^1300|^1301|^1320|^1321/.test(code)) {
            fetchtable.push(
                fetch(url1 + "&type=arrondissement-municipal", param),
            );
            fetchtable.push(
                fetch(url2 + "&type=arrondissement-municipal", param),
            );
        }
        // Process responses
        const responses = await Promise.all(fetchtable);
        const json = await Promise.all(responses.map(res => res.json()));
        // Handle insee code
        if (json[2] && json[2].length) {
            json[2].forEach(com => {
                com.arrond = com.code;
                switch (com.code.slice(0,2)) {
                    // Paris
                    case "75": {
                        com.code = "75056";
                        break;
                    }
                    // Lyon
                    case "69": {
                        com.code = "69123";
                        break;
                    }
                    // Marseille
                    case "13": {
                        com.code = "13055";
                        break;
                    }
                    default: {
                        break;
                    }
                }
            });
        }
        // Handle arrondissements municipaux
        if (json[3] && json[3].length) {
            const arrond = json[3][0];
            const cpost = arrond.codesPostaux[0];
            if (json[1].length) {
                // Filter out duplicates with same postal code
                const filter = json[1].filter(com => com.codesPostaux.includes(cpost) >= 0);
                json[1] = json[1].filter(com => com.codesPostaux.includes(cpost) < 0);
                const com = filter.find(com => com.code !== arrond.code);
                if (com) {
                    arrond.arrond = arrond.code;
                    arrond.code = com.code;
                }
            }
        }
        return json[0].concat(json[1]).concat(json[2] || []).concat(json[3] || []).map(com => {
            return {
                nom : com.nom,
                code : com.code,
                arrond : com.arrond || ""
            };
        });
    }

}

export default CommuneSearchService;

// Expose CommuneSearchService as ol.service.CommuneSearchService (for a build bundle)
if (window.ol) {
    if (!window.ol.service) {
        window.ol.service = {};
    }
    window.ol.service.CommuneSearchService = CommuneSearchService;
}
