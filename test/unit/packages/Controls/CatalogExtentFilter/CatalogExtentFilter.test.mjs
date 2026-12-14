import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { installFakeDom } from "./fixtures/fake-dom.mjs";

register(new URL("../../../module-loader.mjs", import.meta.url));
register("./fixtures/extentfilter-loader.mjs", import.meta.url);
installFakeDom();

const { FakeCatalog, FakeMap, mapLayer, createRow } = await import("./fixtures/catalog-fixture.mjs");
const { default : CatalogExtentFilter } = await import("../../../../../src/packages/Controls/CatalogExtentFilter/CatalogExtentFilter.js");

const HIDDEN = "gpf-extentfilter-hidden";
const OUTSIDE = "gpf-extentfilter-outside";
const SYNC = "gpf-extentfilter-search-sync";
const OUTSIDE_TEXT = "Hors de la zone affichée — couche active";
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** carte + catalogue chargé et construit + contrôle ajouté */
function setup ({ optimisation = "none", active = false, sections = null, onEvent, load = true, add = true, sortByExtent } = {}) {
    const map = new FakeMap();
    const catalog = new FakeCatalog({ optimisation });
    map.addControl(catalog);
    if (load) {
        catalog.load();
        catalog.buildTab("data", sections);
    }
    const filter = new CatalogExtentFilter({ catalog, active, onEvent, sortByExtent });
    const ready = [];
    filter.on("catalog:extentfilter:ready", (e) => ready.push(e));
    if (add) {
        map.addControl(filter);
    }
    return { map, catalog, filter, ready };
}

const row = (catalog, name, service = "WMTS") => catalog.rows(`${name}:${service}`)[0];
const message = (filter) => filter.element.querySelector(".gpf-catalog-extent-filter__message").textContent;
const input = (filter) => filter.element.querySelector("input");

test("l'option catalog est obligatoire", () => {
    assert.throws(() => new CatalogExtentFilter({}), TypeError);
    assert.throws(() => new CatalogExtentFilter(), TypeError);
});

test("toggle DSFR : input natif, label associé, zone de statut référencée, identifiants uniques", () => {
    const catalog = new FakeCatalog();
    const a = new CatalogExtentFilter({ catalog });
    const b = new CatalogExtentFilter({ catalog, label : "Mon libellé" });
    const container = a.element;
    assert.ok(container.classList.contains("fr-toggle"));
    assert.ok(container.classList.contains("fr-m-2v"));
    const checkbox = container.querySelector("input");
    assert.equal(checkbox.type, "checkbox");
    assert.ok(checkbox.classList.contains("fr-toggle__input"));
    const label = container.querySelector("label");
    assert.ok(label.classList.contains("fr-toggle__label"));
    assert.equal(label.getAttribute("for"), checkbox.id);
    assert.equal(label.textContent, "Limiter aux couches de la zone affichée");
    const status = container.querySelector(".fr-messages-group");
    assert.equal(status.getAttribute("role"), "status");
    assert.equal(checkbox.getAttribute("aria-describedby"), status.id);
    assert.notEqual(a.element.id, b.element.id);
    assert.notEqual(checkbox.id, b.element.querySelector("input").id);
    assert.equal(b.element.querySelector("label").textContent, "Mon libellé");
    assert.equal(a.getActive(), false);
    assert.equal(checkbox.checked, false);
});

test("interface insérée après la recherche globale, retirée seule au détachement", () => {
    const { map, catalog, filter } = setup();
    const children = catalog.contentCatalogContainer.children;
    const index = children.indexOf(filter.element);
    assert.ok(children[index - 1].classList.contains("catalog-container-search-global"));
    assert.equal(children[index + 1], catalog.waitingContainer);
    map.removeControl(filter);
    assert.equal(catalog.contentCatalogContainer.children.includes(filter.element), false);
    assert.equal(catalog.contentCatalogContainer.children.length, 4);
});

test("P1 : activation — locale, nationale, inconnue et sélectionnée conservées ; extérieure masquée", () => {
    const { map, catalog, filter, ready } = setup();
    const active = mapLayer("ACTIVE", "WMTS");
    map.getLayers().push(active);
    map.layerEvents.length = 0;
    assert.equal(ready.length, 1);
    assert.equal(ready[0].applied, false);

    filter.setActive(true);
    assert.ok(!row(catalog, "LOCAL").classList.contains(HIDDEN));
    assert.ok(!row(catalog, "NATIONAL").classList.contains(HIDDEN));
    assert.ok(!row(catalog, "NOBBOX", "WMS").classList.contains(HIDDEN));
    assert.ok(row(catalog, "REUNION").classList.contains(HIDDEN));
    // couche sélectionnée hors emprise : grisée, signalée, case utilisable
    const activeRow = row(catalog, "ACTIVE");
    assert.ok(!activeRow.classList.contains(HIDDEN));
    assert.ok(activeRow.classList.contains(OUTSIDE));
    const note = activeRow.querySelector(".gpf-extentfilter-outside-message");
    assert.equal(note.textContent, OUTSIDE_TEXT);
    const checkbox = activeRow.querySelector("input");
    assert.ok(checkbox.getAttribute("aria-describedby").split(" ").includes(note.id));
    assert.equal(checkbox.disabled, undefined);
    assert.equal(checkbox.hasAttribute("aria-disabled"), false);
    // aucune modification de la carte ni de la recherche
    assert.deepEqual(map.layerEvents, []);
    assert.ok(Object.values(catalog.layersList).every((layer) => layer.hidden === undefined));
    assert.match(message(filter), /^4 couches proposées pour la zone affichée\. Dont 1 couche sans emprise connue\. 1 couche active est hors de la zone affichée\.$/);
    assert.equal(input(filter).checked, true);
});

test("P1 : la navigation actualise le filtre, sans rafraîchir un résultat inchangé", () => {
    const { map, catalog, filter } = setup({ active : true });
    assert.ok(row(catalog, "REUNION").classList.contains(HIDDEN));
    map.goTo([55.5, -21.1]);
    assert.ok(row(catalog, "LOCAL").classList.contains(HIDDEN));
    assert.ok(!row(catalog, "REUNION").classList.contains(HIDDEN));

    let renders = 0;
    const render = filter._render.bind(filter);
    filter._render = (...args) => { renders++; return render(...args); };
    map.goTo([55.6, -21.2]);
    assert.equal(renders, 0);
    map.goTo([2.35, 48.85]);
    assert.equal(renders, 1);
    // zoom programmatique
    map.getView().setZoom(2);
    map.dispatchEvent("moveend");
    assert.ok(!row(catalog, "REUNION").classList.contains(HIDDEN));
});

test("P1 : couche sélectionnée hors emprise désélectionnée puis masquée ; retour dans l'emprise", async () => {
    const { map, catalog, filter } = setup({ active : true });
    const active = mapLayer("ACTIVE", "WMTS");
    map.getLayers().push(active);
    await flush();
    assert.ok(row(catalog, "ACTIVE").classList.contains(OUTSIDE));
    map.goTo([55.5, -21.1]);
    assert.ok(!row(catalog, "ACTIVE").classList.contains(OUTSIDE));
    assert.equal(row(catalog, "ACTIVE").querySelector(".gpf-extentfilter-outside-message"), null);
    assert.equal(row(catalog, "ACTIVE").querySelector("input").hasAttribute("aria-describedby"), false);
    map.goTo([2.35, 48.85]);
    map.getLayers().remove(active);
    assert.ok(!row(catalog, "ACTIVE").classList.contains(HIDDEN), "actualisation différée après le catalogue");
    await flush();
    assert.ok(row(catalog, "ACTIVE").classList.contains(HIDDEN));
    assert.ok(!row(catalog, "ACTIVE").classList.contains(OUTSIDE));
    filter.setActive(false);
});

test("P1 : composition avec la recherche, désactivation sans perte de la recherche", async () => {
    const { catalog, filter } = setup({ active : true });
    catalog.setFilteredLayersList("nationale");
    await flush();
    assert.ok(row(catalog, "LOCAL").classList.contains("gpf-hidden"));
    assert.ok(row(catalog, "REUNION").classList.contains(HIDDEN));
    assert.match(message(filter), /^1 couche proposée pour la zone affichée et la recherche\.$/);
    catalog.setFilteredLayersList("réunion");
    await flush();
    assert.match(message(filter), /^Aucune couche ne correspond à la zone affichée et à la recherche\./);
    // effacer la recherche ne désactive pas le filtre géographique
    catalog.setFilteredLayersList("");
    await flush();
    assert.ok(row(catalog, "REUNION").classList.contains(HIDDEN));
    // désactiver le filtre conserve la recherche
    catalog.setFilteredLayersList("nationale");
    filter.setActive(false);
    assert.ok(!row(catalog, "REUNION").classList.contains(HIDDEN));
    assert.ok(row(catalog, "REUNION").classList.contains("gpf-hidden"));
    assert.equal(catalog.layersList["REUNION$GEOPORTAIL:OGC:WMTS"].hidden, true);
    assert.equal(message(filter), "Filtre par zone désactivé.");
});

test("sections et compteurs recalculés à partir des deux critères", async () => {
    const sections = { metropole : ["LOCAL", "NATIONAL"], reunion : ["REUNION"] };
    const { catalog, filter } = setup({ sections });
    const count = (id) => catalog.contentCatalogContainer.querySelector(`[id="section-count-data-${id}"]`).textContent;
    const section = (id) => catalog.contentCatalogContainer.querySelector(`[id="section-data-${id}"]`);
    filter.setActive(true);
    assert.equal(count("metropole"), "2");
    assert.equal(count("reunion"), "0");
    assert.ok(section("reunion").classList.contains("gpf-hidden"));
    // le catalogue recalcule ses compteurs sans connaître le filtre (recherche sans changement de ligne)
    catalog.contentCatalogContainer.querySelector("[id=\"section-count-data-reunion\"]").textContent = "1";
    section("reunion").classList.remove("gpf-hidden", "GPelementHidden");
    await flush();
    assert.equal(count("reunion"), "0");
    assert.ok(section("reunion").classList.contains("gpf-hidden"));
    catalog.setFilteredLayersList("locale");
    await flush();
    assert.equal(count("metropole"), "1");
    filter.setActive(false);
    assert.equal(count("reunion"), "0", "la recherche masque toujours la Réunion");
    catalog.setFilteredLayersList("");
    await flush();
    assert.equal(count("metropole"), "2");
    assert.equal(count("reunion"), "1");
    assert.ok(!section("reunion").classList.contains("gpf-hidden"));
});

test("mode on-demand : fragments conservés et copies montées après coup respectent le filtre", async () => {
    const { catalog, filter } = setup({ optimisation : "on-demand", load : true, add : false });
    const fragment = document.createElement("div");
    Object.values(catalog.layersList).forEach((layer, i) => fragment.appendChild(createRow("other", i, layer.name, layer.service)));
    catalog.dataOnDemand.other = fragment;
    const map = catalog.getMap();
    map.addControl(filter);
    filter.setActive(true);
    assert.ok(catalog.rows("REUNION:WMTS", fragment)[0].classList.contains(HIDDEN));
    // changement d'onglet : copie du fragment montée dans le DOM
    const mounted = document.createElement("div");
    catalog.contentCatalogContainer.appendChild(mounted);
    for (const child of fragment.children) {
        mounted.appendChild(child.cloneNode(true));
    }
    await flush();
    assert.ok(catalog.rows("REUNION:WMTS", mounted)[0].classList.contains(HIDDEN));
    // ligne insérée sans la classe (remplacement par le catalogue)
    const fresh = createRow("late", 0, "REUNION", "WMTS");
    mounted.appendChild(fresh);
    await flush();
    assert.ok(fresh.classList.contains(HIDDEN));
});

test("mode clusterize : incompatibilité signalée, aucun filtrage ni événement de disponibilité", () => {
    const onEventCalls = [];
    const { map, catalog, filter, ready } = setup({ optimisation : "clusterize", onEvent : (e) => onEventCalls.push(e) });
    filter.setActive(true);
    assert.equal(filter.getActive(), true, "la demande est mémorisée");
    assert.equal(input(filter).checked, false);
    assert.equal(input(filter).disabled, true);
    assert.match(message(filter), /clusterize/);
    assert.equal(ready.length, 0);
    assert.equal(catalog.contentCatalogContainer.querySelectorAll(`.${HIDDEN}`).length, 0);
    assert.equal(map.hasListener("moveend"), false);
    assert.deepEqual(onEventCalls, [{ type : "activate", trigger : "api" }]);
});

test("activation avant ajout et avant chargement : appliquée dès que le catalogue est prêt", () => {
    const { map, catalog, filter, ready } = setup({ load : false, add : false, active : true });
    map.addControl(filter);
    assert.equal(ready.length, 0);
    assert.equal(message(filter), "Filtre par zone en attente du chargement du catalogue.");
    catalog.load();
    assert.equal(ready.length, 1);
    assert.equal(ready[0].active, true);
    assert.equal(ready[0].applied, true);
    // lignes construites après catalog:loaded : observées
    catalog.buildTab("data");
    return flush().then(() => assert.ok(row(catalog, "REUNION").classList.contains(HIDDEN)));
});

test("catalogue vide chargé : prêt, message d'absence de résultat", () => {
    const map = new FakeMap();
    const catalog = new FakeCatalog({ layers : {} });
    map.addControl(catalog);
    catalog.load();
    const filter = new CatalogExtentFilter({ catalog, active : true });
    let ready = 0;
    filter.on("catalog:extentfilter:ready", () => ready++);
    map.addControl(filter);
    assert.equal(ready, 1);
    assert.match(message(filter), /^Aucune couche ne correspond à la zone affichée\./);
});

test("vue ou taille indisponible : filtrage suspendu et annoncé, puis réappliqué", () => {
    const { map, catalog, filter } = setup({ active : true });
    assert.ok(row(catalog, "REUNION").classList.contains(HIDDEN));
    map.setSize([0, 0]);
    assert.ok(!row(catalog, "REUNION").classList.contains(HIDDEN));
    assert.equal(filter._allowedLayersId, null);
    assert.match(message(filter), /vue de la carte n'est pas disponible/);
    map.setSize([800, 600]);
    assert.ok(row(catalog, "REUNION").classList.contains(HIDDEN));
});

test("catalogue retiré avant le filtre (ordre non respecté) : suspendu à l'actualisation suivante", () => {
    const { map, catalog, filter } = setup({ active : true });
    map.removeControl(catalog);
    // les ajouts et retraits du catalogue ne sont pas suivis
    assert.ok(row(catalog, "REUNION").classList.contains(HIDDEN));
    map.goTo([2.35, 48.85]);
    assert.ok(!row(catalog, "REUNION").classList.contains(HIDDEN));
    assert.match(message(filter), /pas associé à cette carte/);
    map.addControl(catalog);
    map.goTo([2.35, 48.85]);
    assert.ok(row(catalog, "REUNION").classList.contains(HIDDEN));
});

test("onEvent : actions utilisateur et API, sans événement inutile ni blocage sur exception", () => {
    const events = [];
    const { map, filter } = setup({ active : true, onEvent : (e) => events.push(e) });
    map.goTo([55.5, -21.1]);
    filter.setActive(true);
    assert.deepEqual(events, [], "état initial, déplacement et appel sans changement");
    const checkbox = input(filter);
    checkbox.checked = false;
    checkbox.dispatchEvent({ type : "change" });
    filter.setActive(true);
    assert.deepEqual(events, [{ type : "deactivate", trigger : "user" }, { type : "activate", trigger : "api" }]);
    map.removeControl(filter);
    map.addControl(filter);
    assert.equal(events.length, 2, "détachement et rattachement non comptés");

    const failing = new CatalogExtentFilter({ catalog : filter._catalog, onEvent : () => { throw new Error("boom"); } });
    failing.setActive(true);
    assert.equal(failing.getActive(), true);
});

test("détachement, rattachement et destruction : pas de fuite ni de doublon", () => {
    const { map, catalog, filter, ready } = setup({ active : true });
    assert.equal(map.getListeners("moveend").length, 1);
    map.removeControl(filter);
    assert.equal(map.hasListener("moveend"), false);
    assert.equal(map.getLayers().hasListener("add"), true, "seul l'écouteur de la fixture reste");
    assert.equal(map.getLayers().getListeners("add").length, 1);
    assert.equal(catalog.hasListener("catalog:loaded"), false);
    assert.equal(catalog.contentCatalogContainer.querySelectorAll(`.${HIDDEN}`).length, 0);
    assert.equal(filter.getActive(), true, "état demandé mémorisé");
    map.addControl(filter);
    assert.equal(map.getListeners("moveend").length, 1);
    assert.equal(ready.length, 2);
    assert.ok(row(catalog, "REUNION").classList.contains(HIDDEN));
    map.removeControl(filter);
    filter.dispose();
    filter.dispose();
    assert.equal(map.hasListener("moveend"), false);
});

test("synchronisation de recherche : ligne tardive masquée, rendue au catalogue au retrait", async () => {
    const { map, catalog, filter } = setup();
    catalog.searchInput.value = "nationale";
    catalog.setFilteredLayersList("nationale");
    await flush();
    // construction tardive d'une catégorie sans l'état de recherche
    const late = document.createElement("div");
    late.appendChild(createRow("late", 0, "LOCAL", "WMTS"));
    catalog.contentCatalogContainer.appendChild(late);
    await flush();
    const lateRow = late.children[0];
    assert.ok(lateRow.classList.contains(SYNC), "classe de synchronisation, filtre inactif");
    assert.ok(!lateRow.classList.contains("gpf-hidden"));
    assert.ok(catalog.calls.some(([name]) => name === "sort"), "tri de pertinence réutilisé");
    map.removeControl(filter);
    assert.ok(lateRow.classList.contains("gpf-hidden"));
    assert.ok(!lateRow.classList.contains(SYNC));
    assert.equal(catalog.layersList["LOCAL$GEOPORTAIL:OGC:WMTS"].hidden, true);
});

/** ordre des lignes d'une section, par nom de couche */
const order = (catalog, id = "s") => catalog.contentCatalogContainer
    .querySelector(`[id="section-accordion-data-${id}"]`).children
    .map((element) => element.querySelector("input").getAttribute("data-layer").split(":")[0]);

test("tri par emprise : locale devant nationale zoomé sur sa zone, nationale devant vue de la France ; ordre initial restauré", () => {
    const { map, catalog, filter } = setup({ sections : { s : ["NATIONAL", "NOBBOX", "LOCAL"] } });
    assert.deepEqual(order(catalog), ["NATIONAL", "NOBBOX", "LOCAL"]);
    filter.setActive(true);
    assert.deepEqual(order(catalog), ["LOCAL", "NATIONAL", "NOBBOX"], "zoom 10 sur Paris");
    map.getView().setZoom(5);
    map.dispatchEvent("moveend");
    assert.deepEqual(order(catalog), ["NATIONAL", "LOCAL", "NOBBOX"], "zoom 5 sur la France");
    filter.setActive(false);
    assert.deepEqual(order(catalog), ["NATIONAL", "NOBBOX", "LOCAL"], "désactivation");
    filter.setActive(true);
    map.removeControl(filter);
    assert.deepEqual(order(catalog), ["NATIONAL", "NOBBOX", "LOCAL"], "retrait");
});

test("tri par emprise : l'ordre de la recherche est conservé, l'ordre par emprise revient après la recherche", async () => {
    const { catalog, filter } = setup({ active : true, sections : { s : ["NATIONAL", "NOBBOX", "LOCAL"] } });
    assert.deepEqual(order(catalog), ["LOCAL", "NATIONAL", "NOBBOX"]);
    catalog.searchInput.value = "a";
    catalog.setFilteredLayersList("a");
    await flush();
    assert.deepEqual(order(catalog), ["NOBBOX", "NATIONAL", "LOCAL"], "ordre de la recherche (longueur du titre)");
    const sorts = catalog.calls.filter(([name]) => name === "sort").length;
    filter.setActive(false);
    filter.setActive(true);
    assert.equal(catalog.calls.filter(([name]) => name === "sort").length, sorts, "aucun tri par emprise pendant la recherche");
    catalog.searchInput.value = "";
    catalog.setFilteredLayersList("");
    await flush();
    assert.deepEqual(order(catalog), ["LOCAL", "NATIONAL", "NOBBOX"]);
});

test("tri par emprise désactivé par l'option sortByExtent", () => {
    const { catalog } = setup({ active : true, sortByExtent : false, sections : { s : ["NATIONAL", "NOBBOX", "LOCAL"] } });
    assert.deepEqual(order(catalog), ["NATIONAL", "NOBBOX", "LOCAL"]);
    assert.equal(catalog.calls.some(([name]) => name === "sort"), false);
});
