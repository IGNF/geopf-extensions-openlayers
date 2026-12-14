import BaseObject from "ol/Object.js";
import Collection from "ol/Collection.js";
import View from "ol/View.js";
import { fromLonLat } from "ol/proj.js";

/** Carte minimale : propriétés, collections et événements réels d'OpenLayers. */
export class FakeMap extends BaseObject {

    constructor ({ center = [2.35, 48.85], zoom = 10, size = [800, 600] } = {}) {
        super();
        this.layers = new Collection();
        this.controls = new Collection();
        this.overlay = document.createElement("div");
        this.layerEvents = [];
        this.layers.on("add", (e) => this.layerEvents.push(["add", e.element]));
        this.layers.on("remove", (e) => this.layerEvents.push(["remove", e.element]));
        this.controls.on("add", (e) => e.element.setMap(this));
        this.controls.on("remove", (e) => e.element.setMap(null));
        this.set("size", size);
        this.set("view", new View({ center : fromLonLat(center), zoom }));
    }

    getSize () { return this.get("size"); }

    setSize (size) { this.set("size", size); }

    getView () { return this.get("view"); }

    setView (view) { this.set("view", view); }

    getLayers () { return this.layers; }

    getControls () { return this.controls; }

    addControl (control) { this.controls.push(control); }

    removeControl (control) { this.controls.remove(control); }

    getOverlayContainerStopEvent () { return this.overlay; }

    render () {}

    goTo (center) {
        this.getView().setCenter(fromLonLat(center));
        this.dispatchEvent("moveend");
    }

}

/** Couche de carte telle que créée par le catalogue (name/service). */
export const mapLayer = (name, service) => Object.assign(new BaseObject(), { name, service });

/** Ligne de couche du catalogue, structure de CatalogDOM. */
export function createRow (categoryId, index, name, service) {
    const row = document.createElement("div");
    row.setAttribute("data-layeritem", "");
    row.setAttribute("data-index", String(index));
    row.className = "fr-fieldset__element";
    row.id = `fieldset-${categoryId}_${name}-${service}`;
    const group = document.createElement("div");
    group.className = "fr-checkbox-group";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.setAttribute("data-layer", `${name}:${service}`);
    input.id = `checkboxes-${categoryId}-${index}_${name}-${service}`;
    group.appendChild(input);
    const title = document.createElement("div");
    title.className = "catalog-layer-title-producer";
    const label = document.createElement("label");
    label.className = "catalog-layer-title";
    label.textContent = name;
    title.appendChild(label);
    group.appendChild(title);
    row.appendChild(group);
    return row;
}

/** Section de sous-catégorie, structure de CatalogDOM. */
export function createSection (categoryId, id, rows) {
    const section = document.createElement("section");
    section.id = `section-${categoryId}-${id}`;
    section.setAttribute("data-category", categoryId);
    section.setAttribute("data-id", id);
    section.className = "fr-accordion";
    const count = document.createElement("span");
    count.className = "catalog-section-count";
    count.id = `section-count-${categoryId}-${id}`;
    count.textContent = String(rows.length);
    section.appendChild(count);
    const collapse = document.createElement("div");
    collapse.className = "fr-collapse";
    collapse.id = `section-accordion-${categoryId}-${id}`;
    rows.forEach((row) => collapse.appendChild(row));
    section.appendChild(collapse);
    return section;
}

/** Couches de test : bbox géographiques (WMTS) et TMS en EPSG:3857. */
export function sampleLayers () {
    return {
        "LOCAL$GEOPORTAIL:OGC:WMTS" : { key : "LOCAL$GEOPORTAIL:OGC:WMTS", name : "LOCAL", service : "WMTS", title : "Locale", globalConstraint : { bbox : { left : 2.2, bottom : 48.8, right : 2.5, top : 48.9 } } },
        "NATIONAL$GEOPORTAIL:OGC:WMTS" : { key : "NATIONAL$GEOPORTAIL:OGC:WMTS", name : "NATIONAL", service : "WMTS", title : "Nationale", globalConstraint : { bbox : { left : -5, bottom : 41, right : 10, top : 51 } } },
        "REUNION$GEOPORTAIL:OGC:WMTS" : { key : "REUNION$GEOPORTAIL:OGC:WMTS", name : "REUNION", service : "WMTS", title : "Réunion", globalConstraint : { bbox : { left : 55, bottom : -22, right : 56, top : -20 } } },
        "NOBBOX$GEOPORTAIL:OGC:WMS" : { key : "NOBBOX$GEOPORTAIL:OGC:WMS", name : "NOBBOX", service : "WMS", title : "Sans emprise" },
        "ACTIVE$GEOPORTAIL:OGC:WMTS" : { key : "ACTIVE$GEOPORTAIL:OGC:WMTS", name : "ACTIVE", service : "WMTS", title : "Active Réunion", globalConstraint : { bbox : { left : 55, bottom : -22, right : 56, top : -20 } } }
    };
}

/**
 * Catalogue minimal reproduisant les structures internes utilisées par le contrôle :
 * layersList, configData, contentCatalogContainer, waitingContainer, dataOnDemand,
 * et les méthodes de recherche du catalogue.
 */
export class FakeCatalog extends BaseObject {

    constructor ({ optimisation = "none", layers = sampleLayers() } = {}) {
        super();
        this.options = { optimisation };
        this.layersList = {};
        this.configData = {};
        this.dataOnDemand = {};
        this.pendingLayers = layers;
        this.map = null;
        this.calls = [];
        this.contentCatalogContainer = document.createElement("div");
        const title = document.createElement("div");
        title.className = "catalog-title";
        const search = document.createElement("div");
        search.className = "catalog-container-search-global";
        this.searchInput = document.createElement("input");
        this.searchInput.id = "catalog-input-search-global";
        this.searchInput.value = "";
        search.appendChild(this.searchInput);
        this.waitingContainer = document.createElement("div");
        this.contentCatalogContainer.appendChild(title);
        this.contentCatalogContainer.appendChild(search);
        this.contentCatalogContainer.appendChild(this.waitingContainer);
    }

    setMap (map) { this.map = map; }

    getMap () { return this.map; }

    getContentContainer () { return this.contentCatalogContainer; }

    /** chargement des données puis événement catalog:loaded (avant construction des lignes) */
    load () {
        this.layersList = this.pendingLayers;
        this.configData = { layers : this.layersList };
        this.dispatchEvent({ type : "catalog:loaded", data : this.configData });
    }

    /** construction de l'onglet : liste simple ou sections */
    buildTab (categoryId, sections) {
        const tabs = document.createElement("div");
        tabs.className = "catalog-container-tabs";
        const content = document.createElement("div");
        content.id = `checkboxes-${categoryId}`;
        tabs.appendChild(content);
        if (sections) {
            for (const [id, names] of Object.entries(sections)) {
                content.appendChild(createSection(categoryId, id, names.map((name, i) => this.rowFor(categoryId, i, name))));
            }
        } else {
            Object.values(this.layersList).forEach((layer, i) => content.appendChild(createRow(categoryId, i, layer.name, layer.service)));
        }
        this.contentCatalogContainer.appendChild(tabs);
        return content;
    }

    rowFor (categoryId, index, name) {
        const layer = Object.values(this.layersList).find((l) => l.name === name);
        return createRow(categoryId, index, layer.name, layer.service);
    }

    rows (key, root = this.contentCatalogContainer) {
        return root.querySelectorAll("[data-layeritem]").filter((row) => row.querySelector("input[data-layer]").getAttribute("data-layer") === key);
    }

    _indexSearchElements () {
        const elements = new Map();
        const roots = [this.contentCatalogContainer];
        for (const data of Object.values(this.dataOnDemand)) {
            roots.push(...(typeof data.querySelectorAll === "function" ? [data] : Object.values(data)));
        }
        for (const root of roots) {
            for (const row of root.querySelectorAll("[data-layeritem]")) {
                const key = row.querySelector("input[data-layer]").getAttribute("data-layer");
                if (!elements.has(key)) {
                    elements.set(key, []);
                }
                elements.get(key).push(row);
            }
        }
        return elements;
    }

    _searchLayers (value) {
        const scores = new Map();
        for (const layer of Object.values(this.layersList)) {
            if (layer.title.toLowerCase().includes(value.toLowerCase())) {
                scores.set(layer.key, layer.title.length);
            }
        }
        return scores;
    }

    /** tri par score décroissant puis ordre initial (data-index), comme le catalogue */
    _sortSearchElements (elements, scores) {
        this.calls.push(["sort", scores]);
        const score = new Map();
        const parents = new Set();
        for (const [key, rows] of elements) {
            for (const row of rows) {
                score.set(row, scores && scores.has(key) ? scores.get(key) : -1);
                if (row.parentNode) {
                    parents.add(row.parentNode);
                }
            }
        }
        const initial = (row) => Number(row.getAttribute("data-index")) || 0;
        for (const parent of parents) {
            const rows = parent.children.filter((child) => score.has(child));
            rows.sort((a, b) => (score.get(b) - score.get(a)) || (initial(a) - initial(b)));
            rows.forEach((row) => parent.appendChild(row));
        }
    }

    updateVisibilityFilteredLayers (name, service, hidden, elements) {
        this.calls.push(["updateVisibilityFilteredLayers", `${name}:${service}`, hidden]);
        for (const row of (elements || this._indexSearchElements()).get(`${name}:${service}`) || []) {
            row.classList.toggle("gpf-hidden", hidden);
            row.classList.toggle("GPelementHidden", hidden);
        }
    }

    setFilteredLayersList (value) {
        const matches = value ? this._searchLayers(value) : null;
        const elements = this._indexSearchElements();
        const scores = matches ? new Map() : null;
        for (const layer of Object.values(this.layersList)) {
            layer.hidden = !!matches && !matches.has(layer.key);
            if (!layer.hidden && scores) {
                scores.set(`${layer.name}:${layer.service}`, matches.get(layer.key));
            }
            this.updateVisibilityFilteredLayers(layer.name, layer.service, layer.hidden, elements);
        }
        // comme le catalogue : ordre de pertinence, ou ordre initial si la saisie est vide
        this._sortSearchElements(elements, scores);
    }

}
