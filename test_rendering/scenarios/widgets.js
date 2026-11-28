/**
 * Scénarios de rendu de tous les widgets.
 *
 * - widgets simples (Zoom, FullScreen, MousePosition) : objets avec leur propre `interact`
 * - widgets "bouton + panneau" : `panelWidget({...})` (helpers.mjs) = rendu replié,
 *   puis rendu après clic sur le bouton d'ouverture
 *
 * Le format d'un scénario est décrit dans index.mjs.
 */
import { panelWidget, openPanel, moveMouseInStage } from "./helpers.mjs";

export default [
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
        control : "MousePosition",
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
    // même widget, avec une carte qui porte des couches 
    // (hors réseau : grille de tuiles + vecteurs)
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
    panelWidget({
        id : "catalog",
        label : "Catalogue",
        control : "Catalog",
        position : "top-right",
        aloneSize : { width : 720, height : 520 },
        mapSize : { width : 720, height : 720 }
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
    panelWidget({
        id : "elevationpath",
        label : "Profil altimétrique",
        control : "ElevationPath",
        position : "top-left",
        aloneSize : { width : 720, height : 520 }
    }),
    panelWidget({
        id : "isocurve",
        label : "Isochrone / isodistance",
        control : "Isocurve",
        position : "bottom-left",
        aloneSize : { width : 720, height : 720 },
        mapSize : { width : 720, height : 720 }
    }),
    panelWidget({
        id : "route",
        label : "Itinéraire",
        control : "Route",
        position : "bottom-left",
        aloneSize : { width : 720, height : 720 },
        mapSize : { width : 720, height : 720 }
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
        // le thème Classic masque ce widget (display:none dans GPFterritories*.css)
        themes : ["dsfr"],
        label : "Territoires",
        control : "Territories",
        options : { panel : true, auto : false, direction : "vertical" },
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
        // la liste n'affiche que les contrôles "listable" de la carte
        setup : ({ Gpf, map }) => {
            map.addControl(new Gpf.GeoportalZoom({ listable : true, position : "bottom-left" }));
            map.addControl(new Gpf.GeoportalFullScreen({ listable : true, position : "bottom-right" }));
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
