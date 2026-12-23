## Extension Geoplateforme OpenLayers, 🔖 version __VERSION__

__DATE__
> 🚀 Release Extension Geoplateforme openlayers

### Unreleased

<https://github.com/IGNF/geopf-extensions-openlayers/compare/__VERSION__...HEAD>

### 🎉 Summary

### 💥 Breaking changes

### 📖 Changelog

* ✨ [Added]

  - Tests : ajout des tests de rendu (#665)
  - Catalog : mode preview au survol des couches (#670)
  - Catalog : notion de filtre parent et gestion d'une sous-catégorie unique, ajout des options sectionsOpen et sectionsCollapsible (#677)

* 🔨 [Changed]

* 🔥 [Deprecated]

* 🔥 [Removed]

* 🐛 [Fixed]

  - Isocurve, Route : message d'erreur affiché en cas d'échec du service ou de saisie incomplète, bouton « Modifier le calcul » natif (utilisable au clavier) dans les deux thèmes, focus déplacé sur « Modifier le calcul » après le calcul puis sur le premier champ au retour au formulaire ; Entrée dans le champ de saisie d'un lieu sélectionne la suggestion sans soumettre le formulaire (#676)
  - Isocurve : Entrée dans un champ lance le calcul en DSFR au lieu de replier les passages autorisés, pointage sur la carte possible en mobile DSFR, classes du formulaire conservées après un calcul, règles DSFR inutilisées retirées (#676)
  - Isocurve (mode DSFR, modules) : le champ de départ ne se superpose plus au choix durée/distance quand l'isochrone est chargée sans l'itinéraire ; règle commune du LocationSelector rétablie dans les deux thèmes, copies retirées des CSS Route et Isocurve Classic (#676)
  - Route : Départ et Arrivée affichés dans le résumé des résultats, id distinct pour la durée, Entrée lance le calcul (suppression du gestionnaire `onkeypress` en ligne), `clean()` rétablit le mode de calcul et les options affichées pour le mode de déplacement, instructions du détail focalisables au clavier, option `prettifyCompute` sans effet tant que le mode de déplacement n'est pas piéton (#676)
  - Route (mode Classic) : bouton des passages autorisés aligné sur leur légende au lieu de chevaucher le mode de calcul et masqué avec eux en mode piéton (option prettifyCompute), réinitialisation qui rétablit le mode de calcul et les options affichées pour le mode de déplacement sans soumettre le formulaire, bouton « Modifier le calcul » utilisable au clavier, focus visible sur « Masquer le détail » ; règle Classic commune pour ce bouton, partagée avec Isocurve (#628)
  - Isocurve (mode Classic) : la touche Entrée dans un champ lance le calcul au lieu de replier les passages autorisés, champ de départ et choix durée/distance sans chevauchement (y compris sans la CSS de l'itinéraire), seul le champ de départ reste affiché pendant le pointage sur la carte, bouton des passages autorisés aligné sur leur légende au lieu de recouvrir le champ des minutes ou de la distance, bouton « Modifier le calcul » utilisable au clavier, bouton de réinitialisation sans soumission du formulaire ni état « pressé » (#624)
  - WMTS : corrige la construction des urls des GetFeatureInfo (#672)
  - GetFeatureInfo (mode Classic) : bouton d'activation à nouveau cliquable à la souris, croix de fermeture du panneau accessible, panneau de résultats limité à la même hauteur qu'en DSFR sans plafond de 200px, en-têtes d'accordéon sur toute la largeur avec un focus visible, marges du message d'absence de données (#633)
  - Catalog (mode Classic) : recherche par catégorie et fiches « En savoir plus » masquées tant qu'elles ne sont pas demandées, barres de recherche alignées, cases à cocher visibles et focalisables, mise en page des couches et des regroupements, vignette par défaut pour les couches sans vignette ou dont la vignette ne se charge pas, onglets passant à la ligne (#631)
  - Territories (mode Classic) : widget affiché (il était masqué) avec le rendu du mode DSFR (grille selon `tiles`, modes `reduce` et `thumbnail`, volets d'import et de gestion des vues), tuiles utilisables au clavier (nom du territoire en bouton natif) avec un focus visible, focus rendu au bouton d'ouverture après la sélection et aux boutons d'ouverture des volets à leur fermeture, case « Compléter la liste » visible et focalisable, bouton de suppression d'une vue nommé, icône des vues ajoutées, plein écran sur mobile (#639)
  - ContextMenu (mode Classic) : bouton « Actions au centre de la carte » pour ouvrir le menu au clavier et au toucher, entrées et sous-menus en boutons natifs avec un focus visible, fermeture par Échap avec retour du focus au bouton d'ouverture, menu maintenu dans la carte près des bords, panneau d'informations nommé et borné à la carte, états « recherche en cours », « aucun résultat » et « service indisponible » annoncés pour l'adresse, la parcelle et l'altitude ; ajout d'un test de rendu dédié (#637)
  - Zoom (mode Classic) : pictogrammes « + » et « − » blancs au trait, comme les autres boutons Classic, au lieu de cercles bleus sur fond blanc, et plus d'interstice de 1px entre « Zoomer » et « Dézoomer » (filet de séparation) ; option `gutter : false` opérante en mode Classic pour tous les widgets qui la proposent : le bouton forme un bloc avec le bouton du widget suivant, comme en mode DSFR (#642)
  - Exemples : vignettes (LayerSwitcher, configuration du catalogue, geojson mapbox) hébergées sur data.geopf.fr au lieu de geoportail.gouv.fr (#686)
  - Reporting (exemple iocService) : signalement envoyé au service Anomaily (POST /anomaly, en une requête, avec croquis KML et contexte de la carte pour le permalien) au lieu de l'API WordPress de geoportail.gouv.fr, URL du service surchargeable par `?anomaily=`, correction du test de projection `EPSG:4326` (#685)

* 🔒 [Security]


---
