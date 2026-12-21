import CommuneSearchService from "../../Services/CommuneSearchService";
import Helper from "../../Utils/Helper";
import AbstractAdvancedSearch from "./AbstractAdvancedSearch";
import IGNSearchService from "../../Services/IGNSearchService";

/**
 * @classdesc
 * Contrôle de recherche parcellaire.
 *
 * @extends {AbstractAdvancedSearch}
 * @alias ol.control.ParcelAdvancedSearch
 * @module ParcelAdvancedSearch
 */
class ParcelAdvancedSearch extends AbstractAdvancedSearch {

    /**
     * Constructeur du contrôle de recherche avancée.
     * @param {AbstractAdvancedSearchOptions} options Options du constructeur
     * @param {String} [options.name="Parcelles"] Nom du contrôle
     * @extends {ol.control.AbstractAdvancedSearch}
     */
    constructor (options) {
        options = options || {};

        options.name = options.name || "Parcelles cadastrales";

        // call ol.control.Control constructor
        super(options);
		
        // prevent HTML5 validation
        this.element.setAttribute("novalidate", "");

        this.searchService = new IGNSearchService({
            index : "parcel",
            limit : 1,
            returnTrueGeometry : true,
            searchOptions : {
                serviceOptions : options.searchOptions || {}
            }
        });

        this.searchService.on("search", e => this.handleSearch(e));
        this.searchService.on("error", e => this.handleError(e));
    }

    /** An error occured during search
     * @param {Object} e Event
     */
    handleError (e) {
        console.log("error", e);
        this.dispatchEvent(e);
    }

    /** Search completed
     * @param {Object} e Event
     */
    handleSearch (e) {
        if (e.nbResults === 0) {
            this._showMessage("numero", "Aucune parcelle ne correspond à ce numéro.");
            return;
        }
        // Format result
        const attr = e.attr || this.searchService.getResult(0).placeAttributes;
        delete attr.truegeometry;
        attr.infoPopup = `<strong>${attr.id}</strong><br/>
            Parcelle n° ${attr.number.replace(/^0{1,4}/g,"")}<br/>
            Feuille ${attr.oldmunicipalitycode}-${attr.section}<br/>
            ${attr.city}
        `;
        // Set properties
        e.result?.setProperties(attr);
        e.extent?.setProperties(attr);

        this.dispatchEvent(e);
    }


    /** Change the section
     * @param {Obj} options serviceOptions for WFS call
     * @private
     */
    setSection (options) {
        const prefix = this.prefixInput.value;
        const section = this.sectionInput.value;
        this.numberList.innerHTML = "";
        this._showMessage("section", "chargement en cours", "info");
        this._fetchCadastre({code : this.communeId, arrond : this.arrondId, prefix : prefix, section : section, serviceOptions : options}).then(data => {
            this._showMessage("section", "");
            const section = this.sectionInput.value;
            if (data && data.features && data.features[0].properties.section === section) {
                this.numberInput.focus();
                const numbers = [];
                data.features.forEach(numero => numbers.push(numero.properties.numero));
                // Sort numbers
                numbers.sort().forEach(numero => {
                    const option = document.createElement("li");
                    option.value = option.textContent = numero.replace(/^0{1,4}/g,"");
                    option.id = Helper.getUid("GPautoCompleteOption-");
                    option.addEventListener("click", () => {
                        this.numberInput.value = option.value;
                        this._onSearch();
                        this.numberInput.blur();
                        this.numberInput.ariaExpanded = "false";
                        this.numberInput.setAttribute("aria-activedescendant", "");
                    });
                    this.numberList.appendChild(option);
                });
                this.filterListNumber();
            }
        });
    }

    /**
     * Show sections for a given prefix 
     * @param {String} prefix Prefix code
     */
    setFeuille (prefix) {
        const feuilles = this.feuilles[prefix];
        this.sectionInput.innerHTML = "";
        if (feuilles) {
            const section = document.createElement("option");
            section.value = "";
            section.textContent = "Sélectionner une section";
            this.sectionInput.appendChild(section);
            let previous = "";
            this.feuilles[prefix].sort().forEach(key => {
                if (key !== previous) {
                    const section = document.createElement("option");
                    section.value = section.textContent = key;
                    this.sectionInput.appendChild(section);
                    previous = key;
                }
            });
            this.sectionInput.removeAttribute("disabled");
            this.sectionInput.focus();
        } else {
            this.sectionInput.setAttribute("disabled", "disabled");
        }
        this.sectionInput.dispatchEvent(new Event("change"));
    }

    /** Set the commune
     * @param {Object} [commune] Commune
     * @param {String} [commune.id] Commune INSEE code
     * @param {String} [commune.arrond] Arrondissement code
     * @param {Object} [commune.serviceOptions] Service options
     */
    setCommune ({id="", arrond="", serviceOptions} = {}) {
        if (this.communeId !== id || this.arrondId !== arrond) {
            const prefixInput = this.prefixInput;

            this.communeId = id;
            this.arrondId = arrond;
            prefixInput.innerHTML = "";
            if (id) {
                this._showMessage("commCode", "chargement en cours", "info");
                // Fetch prefixes and sections for the selected commune
                this._fetchCadastre({code : id, arrond : arrond, serviceOptions : serviceOptions}).then(data => {
                    this._showMessage("commCode", "");
                    this.feuilles = {};

                    data.features.forEach(feuille => {
                        if (!this.feuilles[feuille.properties.com_abs]) {
                            this.feuilles[feuille.properties.com_abs] = [];
                        }
                        this.feuilles[feuille.properties.com_abs].push(feuille.properties.section);
                    });
                    let previous = "";
                    Object.keys(this.feuilles).sort().forEach(key => {
                        if (key !== previous) {
                            const prefix = document.createElement("option");
                            prefix.value = prefix.textContent = key;
                            prefixInput.appendChild(prefix);
                            previous = key;
                        }
                    });
                    this.setFeuille(prefixInput.value);
                });
                prefixInput.removeAttribute("disabled");
            } else {
                prefixInput.setAttribute("disabled", "disabled");
                this.setFeuille();
            }
        }
    };

    /**
     * @override
     * @protected
     * @param {AbstractAdvancedSearchOptions} options Options du constructeur
     */
    _initEvents (options) {
        super._initEvents(options);

        // Focus commune input on expand
        this.on("expand", e => {
            if (e.expanded) {
                setTimeout(() => comCodeInput.focus(), 300);
            }
        });

        // Inputs
        const comCodeInput = this.comCodeInput;
        const autocompleteList = this.autocompleteList;
        const prefixInput = this.prefixInput;
        const sectionInput = this.sectionInput;

        // Options used to fetch the cadastre
        this._options = options;
        // Current selected commune
        this.communeId = "";
        this.arrondId = "";
        this._resetCommuneState();
        let parcelIndex = -1;

        // Commune search results
        this.communeService.on("autocomplete", e => this._onCommuneResults(e));
        this.communeService.on("error", e => this._onCommuneError(e));

        // User input: reset the commune and look for communes
        comCodeInput.addEventListener("input", () => {
            const value = comCodeInput.value;
            if (value !== this._communeLabel) {
                this._communeLabel = "";
                this.setCommune({serviceOptions : options});
            }
            this._communePendingQuery = null;
            this._showMessage("commCode", "");
            clearTimeout(this._communeTimeout);
            if (!value.trim()) {
                this.communeService.cancel();
                this._communeSuggestions = { query : null, communes : [] };
                this._fillCommuneList([]);
                return;
            }
            this._communeTimeout = setTimeout(() => this.communeService.autocomplete(value), 300);
        });

        // Keyboard navigation on autocomplete list
        comCodeInput.addEventListener("keydown", e => {
            const autoOptions = autocompleteList.children;
            const expanded = comCodeInput.getAttribute("aria-expanded") === "true";
            switch (e.key) {
                case "ArrowDown":
                case "ArrowUp": {
                    if (!autoOptions.length) {
                        break;
                    }
                    e.preventDefault();
                    if (!expanded) {
                        this._setCommuneListExpanded(true);
                    }
                    let index = this._communeActiveIndex + (e.key === "ArrowDown" ? 1 : -1);
                    if (index >= autoOptions.length) {
                        index = -1;
                    } else if (index < -1) {
                        index = autoOptions.length - 1;
                    }
                    this._setActiveCommuneOption(index);
                    break;
                }
                case "Escape": {
                    if (expanded) {
                        e.preventDefault();
                        this._setCommuneListExpanded(false);
                    }
                    break;
                }
                case "Enter": {
                    // Do not submit the form: select the active option or resolve the input
                    e.preventDefault();
                    const option = expanded ? autoOptions[this._communeActiveIndex] : null;
                    if (option) {
                        option.click();
                    } else {
                        this._resolveCommune();
                    }
                    break;
                }
                case "Tab": {
                    // Keep the focus until the commune is resolved (the next fields are disabled),
                    // unless the input has already been searched without result
                    const value = comCodeInput.value.trim();
                    if (!e.shiftKey
                        && value
                        && comCodeInput.value !== this._communeLabel
                        && value !== this._communeFailedQuery
                    ) {
                        e.preventDefault();
                        this._resolveCommune();
                    }
                    break;
                }
                default: {
                    break;
                }
            }
        });

        // Show / hide the autocomplete list
        comCodeInput.addEventListener("focus", () => {
            this._setCommuneListExpanded(true);
        });
        comCodeInput.addEventListener("blur", (e) => {
            // Click on an option: handled by the option
            if (e.relatedTarget === autocompleteList) {
                return;
            }
            this._setCommuneListExpanded(false);
            this._resolveCommune();
        });

        // Fetch sections
        prefixInput.addEventListener("change", () => {
            this.setFeuille(prefixInput.value);
        });

        // Fetch parcelles number
        let selectTout = null;
        let hascliked = false;
        // Handle click and change separately to manage click on the list
        sectionInput.addEventListener("click", () => {
            hascliked = true;
        });
        sectionInput.addEventListener("change", e => {
            // Wait for click event to be handled first
            setTimeout(() => {
                clearTimeout(selectTout);
                // If clicked, do it immediately, else wait a bit (use key to navigate the list)
                selectTout = setTimeout(() => {
                    if (sectionInput.value) {
                        this.numberInput.removeAttribute("disabled");
                        this.setSection(options);
                    } else {
                        this.numberInput.setAttribute("disabled", "disabled");
                    }
                }, hascliked ? 0 : 500);
            });
            hascliked = false;
        });

        // Handle listbox for number input
        this.numberInput.addEventListener("focus", () => {
            this.numberInput.ariaExpanded = "true";
        });
        this.numberInput.addEventListener("blur", (e) => {
            if (e.relatedTarget !== this.numberList) {
                this.numberInput.ariaExpanded = "false";
            }
        });

        // Filter number list on keyup
        this.numberInput.addEventListener("keydown", (e) => {
            if (["ArrowUp", "ArrowDown", "Enter", "Escape"].includes(e.key)) {
                e.preventDefault();
                return;
            }
        });
        this.numberInput.addEventListener("keyup", (e) => {
            this.filterListNumber();
            let index = parcelIndex;
            switch (e.key) {
                case "ArrowDown": {
                    // Next non hidden option
                    for (let i=parcelIndex +1; i < this.numberList.children.length; i++) {
                        if (this.numberList.children[i].style.display !== "none") {
                            index = i;
                            break;
                        }
                    }
                    if (index >= this.numberList.children.length) {
                        index = -1;
                    }
                    e.preventDefault();
                    break;
                }
                case "ArrowUp": {
                    // Previous non hidden option
                    for (let i=parcelIndex -1; i >= -1; i--) {
                        if (i === -1 || this.numberList.children[i].style.display !== "none") {
                            index = i;
                            break;
                        }
                    }
                    if (index < -1) {
                        index += this.numberList.children.length +1;
                    }
                    e.preventDefault();
                    break; 
                }
                case "Escape": {
                    index = -1;
                    this.numberInput.ariaExpanded = "false";
                    break;
                }
                case "Enter": {
                    //this.numberList.children[index]?.click();
                    const value = this.numberList.children[index]?.value || "";
                    if (value) {
                        this.numberInput.value = value;
                        this._onSearch();
                        this.filterListNumber();
                        index = -1;
                        setTimeout(() => this.numberInput.ariaExpanded = "false");
                    }
                    break;
                }
                default: {
                    // reset selection
                    index = -1;
                    break;
                }
            }
            if (parcelIndex !== index) {
                // Update selected option
                this.numberList.children[parcelIndex]?.classList.remove("active");
                parcelIndex = index;
                this.numberList.children[parcelIndex]?.classList.add("active");
                this.numberInput.setAttribute("aria-activedescendant", this.numberList.children[parcelIndex]?.id || "");
                // Scroll to selected option
                this.numberInput.ariaExpanded = "true";
                this.numberInput.setAttribute("aria-activedescendant", this.numberList.children[parcelIndex]?.id || "");
                this.numberList.children[parcelIndex]?.scrollIntoView({ block : "nearest" });
            }
        });
    }


    /**
     * Réinitialise l'état de la recherche de commune (liste, propositions, requêtes en attente).
     * @private
     */
    _resetCommuneState () {
        clearTimeout(this._communeTimeout);
        this._communeLabel = "";
        this._communeSuggestions = { query : null, communes : [] };
        this._communePendingQuery = null;
        this._communeFailedQuery = null;
        this._communeActiveIndex = -1;
        this._fillCommuneList([]);
    }

    /**
     * Remplit la liste des propositions de communes.
     * @private
     * @param {Array<CommuneResult>} communes Communes proposées
     */
    _fillCommuneList (communes) {
        const autocompleteList = this.autocompleteList;
        autocompleteList.innerHTML = "";
        this._communeActiveIndex = -1;
        this.comCodeInput.setAttribute("aria-activedescendant", "");
        communes.forEach(commune => {
            const option = document.createElement("li");
            option.className = "GPautoCompleteOption";
            option.setAttribute("role", "option");
            option.setAttribute("aria-selected", "false");
            option.id = Helper.getUid("GPautoCompleteOption-");
            option.title = option.textContent = this.communeService.getItemTitle(commune);
            option.addEventListener("click", () => {
                this._selectCommune(commune);
            });
            autocompleteList.appendChild(option);
        });
        if (!communes.length) {
            this._setCommuneListExpanded(false);
        }
    }

    /**
     * Affiche ou masque la liste des propositions de communes.
     * La liste n'est affichée que si elle contient des propositions et que le champ a le focus.
     * @private
     * @param {Boolean} expanded Afficher la liste
     */
    _setCommuneListExpanded (expanded) {
        const input = this.comCodeInput;
        if (expanded && this.autocompleteList.children.length && document.activeElement === input) {
            input.setAttribute("aria-expanded", "true");
        } else {
            input.setAttribute("aria-expanded", "false");
            this._setActiveCommuneOption(-1);
        }
    }

    /**
     * Met en évidence une proposition de commune (navigation au clavier).
     * @private
     * @param {Number} index Index de la proposition (-1 : aucune)
     */
    _setActiveCommuneOption (index) {
        const options = this.autocompleteList.children;
        const previous = options[this._communeActiveIndex];
        if (previous) {
            previous.classList.remove("active");
            previous.setAttribute("aria-selected", "false");
        }
        this._communeActiveIndex = index;
        const current = options[index];
        if (current) {
            current.classList.add("active");
            current.setAttribute("aria-selected", "true");
            current.scrollIntoView({ block : "nearest" });
        }
        this.comCodeInput.setAttribute("aria-activedescendant", current ? current.id : "");
    }

    /**
     * Résultat de la recherche de communes.
     * @private
     * @param {Object} e Événement "autocomplete" du service de recherche de communes
     */
    _onCommuneResults (e) {
        // Ignore results of a previous input
        if (e.query !== this.comCodeInput.value.trim()) {
            return;
        }
        this._communeSuggestions = { query : e.query, communes : e.result };
        if (this._communePendingQuery === e.query) {
            this._resolveCommuneWith(e.query, e.result);
            return;
        }
        this._fillCommuneList(e.result);
        this._setCommuneListExpanded(true);
    }

    /**
     * Erreur du service de recherche de communes.
     * @private
     * @param {Object} e Événement "error" du service de recherche de communes
     */
    _onCommuneError (e) {
        if (e.query !== this.comCodeInput.value.trim()) {
            return;
        }
        this._communePendingQuery = null;
        this._communeSuggestions = { query : null, communes : [] };
        this._fillCommuneList([]);
        this._showMessage("commCode", "Une erreur est survenue lors de la récupération des données de la commune.");
    }

    /**
     * Sélectionne une commune : affiche « Nom (code INSEE) » et charge ses feuilles cadastrales.
     * @private
     * @param {CommuneResult} commune Commune sélectionnée
     */
    _selectCommune (commune) {
        clearTimeout(this._communeTimeout);
        this.communeService.cancel();
        this._communePendingQuery = null;
        this._communeFailedQuery = null;
        this._communeLabel = this.comCodeInput.value = this.communeService.getItemTitle(commune);
        this._showMessage("commCode", "");
        this._setCommuneListExpanded(false);
        this.setCommune({ id : commune.code, arrond : commune.arrond, serviceOptions : this._options });
    }

    /**
     * Résout la saisie (Entrée, sortie du champ) : sélectionne la première commune proposée,
     * ou affiche un message si aucune commune ne correspond.
     * @private
     */
    _resolveCommune () {
        const input = this.comCodeInput;
        const value = input.value.trim();
        if (!value || input.value === this._communeLabel) {
            return;
        }
        clearTimeout(this._communeTimeout);
        // Use the current suggestions if they match the input
        if (this._communeSuggestions.query === value) {
            this._resolveCommuneWith(value, this._communeSuggestions.communes);
            return;
        }
        if (this._communePendingQuery === value) {
            return;
        }
        this._communePendingQuery = value;
        this._showMessage("commCode", "chargement en cours", "info");
        this.communeService.autocomplete(value);
    }

    /**
     * Sélectionne la première commune trouvée pour une saisie, ou affiche un message d'erreur.
     * @private
     * @param {String} query Saisie résolue
     * @param {Array<CommuneResult>} communes Communes trouvées
     */
    _resolveCommuneWith (query, communes) {
        this._communePendingQuery = null;
        if (communes.length) {
            this._selectCommune(communes[0]);
        } else {
            this._communeFailedQuery = query;
            this._fillCommuneList([]);
            this.setCommune({ serviceOptions : this._options });
            this._showMessage("commCode", "Aucune commune ne correspond à cette recherche.");
        }
    }

    /** Filter listbox options on input value
     */ 
    filterListNumber () {
        const filter = this.numberInput.value.toUpperCase();
        if (this.currentFilter === filter) {
            return;
        }
        this.currentFilter = filter;
        const options = this.numberList.querySelectorAll("li");
        let hasNumber = false;
        options.forEach(option => {
            if (option.textContent.toUpperCase().indexOf(filter) > -1) {
                option.style.display = "";
                hasNumber = true;
            } else {
                option.style.display = "none";
            }
        });
        if (!hasNumber) {
            this._showMessage("numero", "Aucun numéro de parcelle ne correspond à cette saisie.");
        } else {
            this._showMessage("numero", "");
            this.numberInput.ariaExpanded = "true";
        }
    }

    /**
     * @override
     * @protected
     * @param {AbstractAdvancedSearchOptions} options Options du constructeur
     */
    initialize (options) {
        super.initialize(options);
        /**
         * Nom de la classe (heritage)
         * @private
         */
        this.CLASSNAME = "ParcelAdvancedSearch";

        /**
         * Service de recherche de la commune (nom, code postal ou code INSEE)
         * @type {CommuneSearchService}
         */
        this.communeService = new CommuneSearchService({
            searchOptions : options.searchOptions
        });
    }

    /**
     * Crée un conteneur label + input pour le formulaire.
     * @private
     * @param {String} text Texte du label
     * @param {String} type Classe CSS du conteneur
     * @param {HTMLElement} input Élément input à rattacher
     * @param {String} [hint] Texte d'aide optionnel
     * @returns {HTMLElement} Conteneur HTML
     */
    _getLabelContainer (text, type, input, hint = "") {
        const container = document.createElement("div");
        container.className = type;
        this.inputs.push(container);
        const label = document.createElement("label");
        label.className = "fr-label";
        let labelText = text;
        if (hint) {
            labelText = `${text} <span class="fr-hint-text">${hint}</span>`;
        }
        label.innerHTML = labelText;
        container.appendChild(label);
        if (input) {
            label.setAttribute("for", input.id);
            container.appendChild(input);
        }
        // Error message
        const errorDiv = document.createElement("div");
        errorDiv.className = "GPMessagesGroup fr-messages-group";
        errorDiv.id = Helper.getUid("GPMessagesGroup-");
        errorDiv.setAttribute("aria-live", "polite");
        if (input) {
            input.setAttribute("aria-describedby", errorDiv.id);
        }
        container.appendChild(errorDiv);

        // container
        return container;
    }

    /**
     * Récupère les feuilles cadastrales d'une commune via le WFS Geopf
     * @private
     * @param {String} code Code INSEE de la commune
     * @param {String} [arrond] Code de l'arrondissement (pour les communes avec arrondissements municipaux)
     * @param {String} [prefix] Préfixe de la parcelle
     * @param {String} [section] Section de la parcelle
     * @returns {Promise} Promesse avec les données GeoJSON (feuilles ou parcelles si section renseignée)
     */
    async _fetchCadastre ({code, arrond, prefix, section, serviceOptions}) {
        // const domtom = ["97","98"].includes(code.slice(0,2));
        // const dep = code.slice(0, domtom ? 3 : 2);
        // const com = code.slice(domtom ? 3 : 2, 5);
        // Pas de traitement différent pour les drom-com;
        const dep = code.slice(0, 2);
        const com = code.slice(2, 5);
        const url = (serviceOptions && serviceOptions.searchOptions && serviceOptions.searchOptions.wfsServerUrl) || "https://data.geopf.fr/wfs/ows?";
        const params = {
            service : "WFS",
            version : "2.0.0",
            request : "GetFeature",
            typename : "CADASTRALPARCELS.PARCELLAIRE_EXPRESS:" + (section ? "parcelle" : "feuille"),
            outputFormat : "application/json",
            srsName : "CRS:84",
            count : "5000",
            propertyName : section ? "com_abs,section,numero" : "com_abs,section,code_arr",
            cql_filter : `code_dep='${dep}' and code_com='${com}'` + (arrond ? `and code_arr='${arrond.slice(2)}'` : "") + (section ? ` and com_abs='${prefix}' and section='${section}'` : "")
        };
        const queryString = new URLSearchParams(params).toString();
        const fullUrl = url + queryString;
        // Abort previous request
        if (this.controller) {
            this.controller.abort();
        }
        // New request
        this.controller = new AbortController();
        const response = await fetch(fullUrl, {
            headers : {
                "Content-Type" : "application/json",     
            },
            signal : this.controller.signal
        }).catch(error => {
            return null;
        });
        this.controller = null;
        if (!response) {
            return {};
        }
        const data = await response.json();
        return data;
    }

    /** Add inputs on form
     * @override
     * @protected
     */
    addInputs () {
        super.addInputs();

        // Legend
        const legend = document.createElement("legend");
        legend.className = "fr-fieldset__legend fr-fieldset__legend--regular";
        legend.id = Helper.getUid("ParcelAdvancedSearch-legend-");
        const hint = document.createElement("span");
        hint.className = "fr-hint-text";
        hint.textContent = "* Champs obligatoires";
        legend.appendChild(hint);
        this.inputs.push(legend);

        // Commune : nom, code postal ou code INSEE
        const comCodeInput = this.comCodeInput = document.createElement("input");
        comCodeInput.className = "fr-input";
        comCodeInput.type = "text";
        comCodeInput.name = "commCode";
        comCodeInput.title = "Commune, code postal ou code INSEE de la commune";
        comCodeInput.id = Helper.getUid("ParcelAdvancedSearch-comCode-");
        const codeDiv = this._getLabelContainer("Renseigner un lieu*", "fr-input-group", comCodeInput, "Nom, code postal ou code INSEE");

        // Autocomplete list
        const autocompleteList = this.autocompleteList = document.createElement("ul");
        autocompleteList.className = "GPautoCompleteList";
        autocompleteList.id = Helper.getUid("GPautoCompleteList-");
        autocompleteList.setAttribute("role", "listbox");
        autocompleteList.setAttribute("tabindex", "-1");
        autocompleteList.setAttribute("aria-label", "Propositions");
        codeDiv.insertBefore(autocompleteList, comCodeInput.nextSibling);
        
        // Input controller for accessibility
        comCodeInput.setAttribute("role", "combobox");
        comCodeInput.setAttribute("aria-controls", autocompleteList.id);
        comCodeInput.setAttribute("aria-expanded", "false");
        comCodeInput.setAttribute("aria-autocomplete", "list");
        comCodeInput.setAttribute("aria-haspopup", "listbox");
        comCodeInput.setAttribute("autocomplete", "off");

        // Prefix
        const prefixInput = this.prefixInput = document.createElement("select");
        prefixInput.className = "fr-select";
        prefixInput.name = "prefix";
        prefixInput.title = "Choisir le préfixe de la parcelle";
        prefixInput.id = Helper.getUid("ParcelAdvancedSearch-prefix-");
        prefixInput.setAttribute("disabled", "disabled");
        this._getLabelContainer("Préfixe", "fr-select-group", prefixInput, "");

        // Section
        const sectionInput = this.sectionInput = document.createElement("select");
        sectionInput.className = "fr-select";
        sectionInput.name = "section";
        sectionInput.title = "Choisir la section de la parcelle";
        sectionInput.id = Helper.getUid("ParcelAdvancedSearch-section-");
        sectionInput.setAttribute("disabled", "disabled");
        this._getLabelContainer("Section*", "fr-select-group", sectionInput, "");

        // Numero
        const numberInput = this.numberInput = document.createElement("input");
        numberInput.className = "fr-input";
        numberInput.type = "text";
        numberInput.pattern = "\\d{1,4}";
        numberInput.maxLength = "4";
        numberInput.name = "numero";
        numberInput.title = "Numéro de la parcelle";
        numberInput.autocomplete = "off";
        numberInput.ariaExpanded = "false";
        numberInput.id = Helper.getUid("ParcelAdvancedSearch-number-");
        numberInput.setAttribute("disabled", "disabled");
        const numDiv = this._getLabelContainer("Numéro*", "fr-input-group", numberInput, "");

        const numberList = this.numberList = document.createElement("ul");
        numberList.className = "GPautoCompleteList";
        numberList.id = Helper.getUid("GPautoCompleteList-");
        numberList.setAttribute("role", "listbox");
        numberList.setAttribute("tabindex", "-1");
        numberList.setAttribute("aria-label", "Propositions");
        numDiv.insertBefore(numberList, numberInput.nextSibling);
    }

    /** Do search
     * @protected
     * @override
     * @param {PointerEvent} e Événement de soumission
     */
    _onSearch (e) {
        if (e) {
            super._onSearch(e);
        }
        // Nothing to do if no commune selected
        if (!this.communeId) {
            return;
        }

        // Check form validity
        this._clearMessages();

        const prefix = this.prefixInput.value;
        const section = this.sectionInput.value;
        const number = this.numberInput.value;
        if (!prefix) {
            // this._showMessage("prefix", "Le préfixe est obligatoire.");
            return;
        } else if (!section) {
            this._showMessage("section", "La section est obligatoire.");
            return;
        } else if (!this.numberInput.checkValidity()) {
            this._showMessage("numero", "Le numéro de parcelle doit être un nombre.");
            return;
        } else if (!number) {
            this._showMessage("numero", "Le numéro de parcelle est obligatoire.");
            return;
        }

        // Gestion des arrondissements municipaux
        const communeId = this.arrondId || this.communeId;
        // Search parcelle
        const parcelId = communeId 
            + "000".slice(prefix.length) + prefix 
            + section 
            + "0000".slice(number.length) + number;

        this.searchService.search({
            location : parcelId
        });
    }

    /**
     * Réinitialise les champs du formulaire.
     * @param {PointerEvent} e Événement d'effacement
     * @protected
     */
    _onErase (e) {
        super._onErase(e);
        this.communeService.cancel();
        this._resetCommuneState();
        this.setCommune({ serviceOptions : this._options });
        this.element.querySelectorAll(".GPMessagesGroup").forEach(div => {
            div.innerHTML = "";
        });
    }

}

export default ParcelAdvancedSearch;

// Expose ParcelAdvancedSearch as ol.control.ParcelAdvancedSearch (for a build bundle)
if (window.ol && window.ol.control) {
    window.ol.control.ParcelAdvancedSearch = ParcelAdvancedSearch;
}