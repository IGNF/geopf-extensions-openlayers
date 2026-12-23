/**
 * Scénarios de rendu de tous les widgets.
 *
 * - widgets simples (Zoom, FullScreen, MousePosition) : objets avec leur propre `interact`
 * - widgets "bouton + panneau" : `panelWidget({...})` (helpers.mjs) = rendu replié,
 *   puis rendu après clic sur le bouton d'ouverture
 *
 * Le format d'un scénario est décrit dans index.mjs.
 */
import { panelWidget, openPanel, moveMouseInStage, clickInStage, dblclickInStage, stagePoint, pickOnMap, settleView } from "./helpers.mjs";
import { mockAltimetry, mockIsochrone, mockRoute } from "./mocks.mjs";

// configuration des couches
const CATALOG_CONFIG_URL = "/data/config-catalog.json";
// configuration des territoires
const TERRITORIES_CONFIG_URL = "/data/config-territories.json";

export default [
    {
        id : "contextmenu",
        label : "Menu contextuel",
        control : "ContextMenu",
        themes : ["classic"],
        position : "top-left",
        skip : { alone : "Le menu contextuel nécessite une carte visible" },
        setup : async ({ map }) => {
            window.Gp.Services.getAltitude = (request) => request.onSuccess({ elevations : [{ z : 123 }] });
            window.Gp.Services.reverseGeocode = (request) => {
                const attributes = request.index === "StreetAddress"
                    ? { label : "Rue de la carte" }
                    : { districtcode : "123", section : "AB", number : "45" };
                request.onSuccess({ locations : [{ placeAttributes : attributes }] });
            };
            await new Promise((resolve) => {
                map.once("rendercomplete", resolve);
                map.render();
            });
        },
        steps : [
            {
                name : "menu",
                async run ({ page }) {
                    await page.getByRole("button", { name : "Actions au centre de la carte" }).click();
                    await page.getByRole("button", { name : "Adresse / Coordonnées" }).waitFor();
                }
            },
            {
                name : "panneau",
                async run ({ page }) {
                    await page.getByRole("button", { name : "Adresse / Coordonnées" }).click();
                    await page.getByText("Adresse : Rue de la carte").waitFor();
                }
            }
        ]
    },
    {
        id : "zoom",
        label : "Zoom",
        control : "GeoportalZoom",
        position : "top-left",
        aloneSize : { width : 720, height : 360 },
        async interact ({ stage }) {
            // un clic sur "Zoomer"
            await stage.locator("#GPzoomIn").click();
        }
    },
    {
        id : "fullscreen",
        label : "Plein écran",
        control : "GeoportalFullScreen",
        position : "top-right",
        aloneSize : { width : 720, height : 360 },
        // le plein écran réel n'est pas déclenché (non fiable en headless) :
        // on photographie le survol du bouton
        async interact ({ stage }) {
            await stage.locator(".gpf-btn, button").first().hover();
        }
    },
    {
        id : "mouseposition",
        label : "Coordonnées de la souris",
        control : "GeoportalMousePosition",
        position : "bottom-left",
        // le pointeur doit rester sur la carte pour afficher des coordonnées
        keepPointer : true,
        options : {
            // pas d'appel au service d'altitude (aucun réseau pendant les tests)
            displayAltitude : false,
            collapsed : true
        },
        aloneSize : { width : 720, height : 360 },
        async interact ({ page, stage, mode }) {
            await openPanel(stage);
            // positionne la souris sur la carte pour afficher des coordonnées déterministes
            await moveMouseInStage(page, stage, mode === "map" ? 420 : 300, mode === "map" ? 200 : 40);
        }
    },

    panelWidget({
        id : "layerswitcher",
        label : "Gestionnaire de couches",
        // le panneau s'ouvre à gauche du bouton
        aloneAnchor : "62%",
        position : "top-right",
        // LayerSwitcher attend ses options dans { options : {...} }
        create : (Gpf, placement) => new Gpf.LayerSwitcher({
            options : Object.assign({ panel : true, collapsed : true }, placement)
        }),
        aloneSize : { width : 720, height : 520 }
    }),
    // même widget, avec une carte qui porte des couches (hors réseau : grille de tuiles + vecteurs)
    panelWidget({
        id : "layerswitcher-layers",
        label : "Gestionnaire de couches (avec couches)",
        aloneAnchor : "62%",
        position : "top-right",
        layers : (kit) => kit.demoLayers(),
        create : (Gpf, placement) => new Gpf.LayerSwitcher({
            options : Object.assign({ panel : true, collapsed : true }, placement)
        }),
        aloneSize : { width : 720, height : 520 }
    }),
    // Catalogue, configuration simple : une seule catégorie "Données" (options par défaut),
    // alimentée par le fichier data/config-catalog.json (servi localement, aucun réseau)
    panelWidget({
        id : "catalog",
        label : "Catalogue (configuration simple)",
        control : "Catalog",
        options : {
            configuration : { urls : [CATALOG_CONFIG_URL] }
        },
        position : "top-left",
        aloneAnchor : "20%",
        aloneSize : { width : 720, height : 620 },
        mapSize : { width : 720, height : 620 }
    }),
    // Catalogue, configuration complexe (d'après pages-ol-catalog-modules-categories-1.html) :
    // onglets "Fonds de carte" et "Données", cette dernière avec les sous-catégories
    // Thème (sections), Producteur (sections) et Autres
    panelWidget({
        id : "catalog-categories",
        label : "Catalogue (catégories thème et producteur)",
        control : "Catalog",
        options : {
            configuration : { urls : [CATALOG_CONFIG_URL] },
            titlePrimary : "Gérer vos couches de données",
            titleSecondary : "",
            categories : [
                {
                    title : "Fonds de carte",
                    id : "base",
                    filter : { field : "base", value : "true" }
                },
                {
                    title : "Données",
                    id : "data",
                    items : [
                        {
                            title : "Thème",
                            default : true,
                            section : true,
                            filter : {
                                field : "thematic",
                                // thèmes présents dans data/config-catalog.json
                                // (l'exemple HTML utilise ["Hydrologie", "Agriculture", "Transports"])
                                value : ["Carte de référence de la couverture terrestre", "Cadastre, aménagement"]
                            }
                        },
                        {
                            title : "Producteur",
                            section : true,
                            filter : { field : "producer", value : "*" }
                        },
                        {
                            title : "Autres",
                            section : false,
                            filter : null
                        }
                    ]
                }
            ]
        },
        position : "top-left",
        aloneAnchor : "20%",
        aloneSize : { width : 720, height : 620 },
        mapSize : { width : 720, height : 620 },
        steps : [
            { name : "open", run : ({ stage }) => openPanel(stage) },
            // onglet "Données" : sous-catégories Thème / Producteur / Autres, regroupées en sections
            { name : "theme", run : ({ stage }) => stage.locator("button.GPtabButton[data-category=data]").click() },
            { name : "producer", run : ({ stage }) => stage.locator("label", { hasText : "Producteur" }).first().click() },
            { name : "others", run : ({ stage }) => stage.locator("label", { hasText : "Autres" }).first().click() }
        ]
    }),
    panelWidget({
        id : "catalog-base-thematic",
        label : "Catalogue (fonds de carte par thématique)",
        control : "Catalog",
        options : {
            configuration : { urls : [CATALOG_CONFIG_URL] },
            categories : [
                {
                    title : "Fonds de carte",
                    id : "base",
                    filter : { field : "base", value : "true" },
                    items : [{
                        title : "Par thématique",
                        id : "base-thematic",
                        section : true,
                        filter : { field : "thematic", value : "*" }
                    }]
                },
                { title : "Données", id : "data" }
            ]
        },
        position : "top-left",
        aloneAnchor : "20%",
        aloneSize : { width : 720, height : 620 },
        mapSize : { width : 720, height : 620 },
        steps : [
            { name : "open", run : ({ stage }) => openPanel(stage) },
            { name : "section", run : ({ stage }) => stage.locator("#tabcontent-base-thematic .GPcatalogButtonSection").first().click() }
        ]
    }),
    panelWidget({
        id : "drawing",
        label : "Dessin",
        // le panneau s'ouvre à gauche du bouton
        aloneAnchor : "62%",
        control : "Drawing",
        position : "top-left",
        aloneSize : { width : 720, height : 520 }
    }),
    panelWidget({
        id : "measure-length",
        label : "Mesure de distance",
        control : "MeasureLength",
        position : "top-left",
        aloneSize : { width : 720, height : 520 }
    }),
    panelWidget({
        id : "measure-area",
        label : "Mesure de surface",
        control : "MeasureArea",
        position : "top-left",
        aloneSize : { width : 720, height : 520 }
    }),
    panelWidget({
        id : "measure-azimuth",
        label : "Mesure d'azimut",
        control : "MeasureAzimuth",
        position : "top-left",
        aloneSize : { width : 720, height : 520 }
    }),
    // Profil altimétrique : saisie de 2 points sur la carte (clic puis double-clic) puis calcul du profil.
    // Le service d'altimétrie est simulé (mocks.mjs). Étapes sur la carte uniquement (la carte du mode
    // "seul" est hors écran).
    panelWidget({
        id : "elevationpath",
        label : "Profil altimétrique",
        control : "ElevationPath",
        position : "top-left",
        aloneSize : { width : 720, height : 520 },
        mocks : mockAltimetry,
        steps : [
            { name : "open", run : ({ stage }) => openPanel(stage) },
            {
                name : "profile",
                modes : ["map"],
                async run ({ page, stage }) {
                    // 1er point : clic ; 2e point : double-clic (fin du tracé)
                    await clickInStage(page, stage, 470, 270);
                    await page.mouse.move(...(await stagePoint(stage, 650, 400)), { steps : 6 });
                    await dblclickInStage(page, stage, 650, 400);
                    await settleView(page);
                    await stage.getByText("Distance totale").first().waitFor({ state : "visible" });
                }
            }
        ]
    }),
    // Isochrone / isodistance : saisie d'un point (picto "pointer sur la carte" puis clic), paramètre
    // pré-rempli (durée puis distance) et calcul. Le service d'isochrone est simulé (mocks.mjs).
    panelWidget({
        id : "isocurve",
        label : "Isochrone / isodistance",
        control : "Isocurve",
        position : "bottom-left",
        aloneSize : { width : 720, height : 720 },
        mapSize : { width : 720, height : 720 },
        mocks : mockIsochrone,
        steps : [
            { name : "open", run : ({ stage }) => openPanel(stage) },
            {
                // point d'origine + durée de 30 min
                name : "time-filled",
                modes : ["map"],
                async run ({ page, stage }) {
                    await pickOnMap(page, stage, "button.GPlocationOriginPointerImg", 540, 330);
                    await stage.locator("input[id^=GPisochronValueChronInput1]").fill("0");
                    await stage.locator("input[id^=GPisochronValueChronInput2]").fill("30");
                }
            },
            {
                name : "time-result",
                modes : ["map"],
                async run ({ stage }) {
                    await stage.locator("input.GPsubmit").click();
                    await stage.locator("[id^=GPisoResultsValueType]").waitFor({ state : "visible" });
                }
            },
            {
                // retour au formulaire (le point est conservé), mode distance : 3 km
                name : "distance-filled",
                modes : ["map"],
                async run ({ stage }) {
                    await stage.locator("[id^=GPisoResultsNew]").click();
                    await stage.locator("label[for^=GPisochronChoiceAltDist]").click();
                    await stage.locator("input[id^=GPisochronValueDistInput]").fill("3");
                }
            },
            {
                name : "distance-result",
                modes : ["map"],
                async run ({ stage }) {
                    await stage.locator("input.GPsubmit").click();
                    await stage.locator("[id^=GPisoResultsValueType]").waitFor({ state : "visible" });
                }
            }
        ]
    }),
    // Itinéraire : saisie du départ et de l'arrivée sur la carte puis calcul de l'itinéraire.
    // Le service d'itinéraire est simulé (mocks.mjs).
    panelWidget({
        id : "route",
        label : "Itinéraire",
        control : "Route",
        position : "bottom-left",
        aloneSize : { width : 720, height : 720 },
        mapSize : { width : 720, height : 720 },
        mocks : mockRoute,
        steps : [
            { name : "open", run : ({ stage }) => openPanel(stage) },
            {
                // le départ est le 1er champ, l'arrivée le dernier (les étapes intermédiaires sont masquées)
                name : "points",
                modes : ["map"],
                async run ({ page, stage }) {
                    await pickOnMap(page, stage, "button[id^=GPlocationOriginPointerImg_1-]", 520, 560);
                    await pickOnMap(page, stage, "button[id^=GPlocationOriginPointerImg_7-]", 660, 260);
                }
            },
            {
                name : "result",
                modes : ["map"],
                async run ({ stage }) {
                    await stage.locator("input.GPsubmit").click();
                    await stage.locator("[id^=GProuteResults]:visible, .GProuteResults:visible").first().waitFor({ state : "visible", timeout : 8000 });
                }
            }
        ]
    }),
    panelWidget({
        id : "reversegeocode",
        label : "Géocodage inverse",
        control : "ReverseGeocode",
        position : "top-right",
        aloneSize : { width : 720, height : 520 }
    }),
    panelWidget({
        id : "searchengine",
        label : "Moteur de recherche",
        control : "SearchEngine",
        options : { splitResults : false },
        position : "top-left",
        aloneSize : { width : 720, height : 520 }
    }),
    panelWidget({
        id : "layerimport",
        label : "Import de couches",
        control : "LayerImport",
        position : "bottom-left",
        aloneSize : { width : 720, height : 720 },
        mapSize : { width : 720, height : 720 }
    }),
    panelWidget({
        id : "getfeatureinfo",
        label : "Informations sur un objet",
        control : "GetFeatureInfo",
        position : "top-left",
        aloneSize : { width : 720, height : 520 },
        // le bouton a `pointer-events: none` (hors couche interrogeable) : un clic souris
        // tomberait sur la carte, on déclenche donc l'évènement directement sur le bouton
        async interact ({ stage }) {
            await stage.locator("button.GPshowOpen").first().dispatchEvent("click");
        }
    }),
    panelWidget({
        id : "legends",
        // le thème Classic masque ce widget (display:none dans GPFlegends*.css)
        themes : ["dsfr"],
        label : "Légendes",
        control : "Legends",
        options : { panel : true, auto : false },
        position : "bottom-left",
        aloneSize : { width : 720, height : 520 }
    }),
    panelWidget({
        id : "territories",
        label : "Territoires",
        control : "Territories",
        options : { 
            upload : {
                active : true,
                title : "Configuration de l'outil",
                description : "Modifier la configuration"
            },
            view : {
                active : true,
                title : "Gérer les vues",
                description : "Modifier la vue"
            },
            auto : false,
            thumbnail : false,
            reduce : false,
            tiles : 0
        },
        // l'option `territories` attend un tableau (pas une URL) : on charge la configuration
        // puis on l'injecte dans le widget
        setup : async ({ control }) => {
            const response = await fetch(TERRITORIES_CONFIG_URL);
            if (!response.ok) {
                throw new Error("configuration des territoires introuvable : " + TERRITORIES_CONFIG_URL);
            }
            control.setTerritories(await response.json());
        },
        position : "bottom-left",
        aloneSize : { width : 720, height : 520 }
    }),
    panelWidget({
        id : "controllist",
        label : "Liste des widgets",
        control : "ControlList",
        // sans `sortable`, l'ouverture du panneau lève une exception (_controlsListStateSync non initialisé)
        options : { sortable : true },
        position : "top-right",
        setup : ({ Gpf, map }) => {
            map.addControl(new Gpf.GeoportalZoom({ position : "bottom-left" }));
            map.addControl(new Gpf.GeoportalFullScreen({ position : "bottom-right" }));
            map.addControl(new Gpf.MeasureLength({ listable : true, position : "bottom-left" }));
        },
        async interact ({ stage }) {
            await openPanel(stage);
            await stage.locator('li[data-name="MeasureLength"]').waitFor({ state : "visible" });
        },
        aloneSize : { width : 720, height : 520 }
    }),
    panelWidget({
        id : "reporting",
        label : "Signalement",
        control : "Reporting",
        position : "top-left",
        aloneSize : { width : 720, height : 720 },
        mapSize : { width : 720, height : 720 },
        // ce widget n'a pas la classe commune GPshowOpen ; en thème Classic son bouton est un
        // filet de 16x6 px non cliquable à la souris : on déclenche le clic directement
        async interact ({ stage }) {
            await stage.locator("button.gpf-btn-icon-reporting").first().dispatchEvent("click");
            await stage.locator("dialog[open], dialog.gpf-panel:visible").first()
                .waitFor({ state : "visible", timeout : 5000 }).catch(() => {});
        }
    }),
    panelWidget({
        id : "overviewmap",
        label : "Mini-carte",
        aloneFullHeight : false,
        control : "GeoportalOverviewMap",
        options : { collapsed : true },
        position : "bottom-right",
        aloneSize : { width : 720, height : 520 }
    })
];
