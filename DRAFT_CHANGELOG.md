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
  - Catalog : contrôle CatalogExtentFilter de filtrage des couches par emprise de la carte et tri selon leur adéquation à la zone affichée (option sortByExtent), accesseur public Catalog.getContentContainer() (#680)
  - Catalog : notion de filtre parent et gestion d'une sous-catégorie unique, ajout des options sectionsOpen et sectionsCollapsible (#677)

* 🔨 [Changed]

* 🔥 [Deprecated]

* 🔥 [Removed]

* 🐛 [Fixed]

  - Route (mode Classic) : bouton des passages autorisés aligné sur leur légende au lieu de chevaucher le mode de calcul et masqué avec eux en mode piéton (option prettifyCompute), réinitialisation qui rétablit le mode de calcul et les options affichées pour le mode de déplacement sans soumettre le formulaire, bouton « Modifier le calcul » utilisable au clavier, focus visible sur « Masquer le détail » ; règle Classic commune pour ce bouton, partagée avec Isocurve (#628)
  - Isocurve (mode Classic) : la touche Entrée dans un champ lance le calcul au lieu de replier les passages autorisés, champ de départ et choix durée/distance sans chevauchement (y compris sans la CSS de l'itinéraire), seul le champ de départ reste affiché pendant le pointage sur la carte, bouton des passages autorisés aligné sur leur légende au lieu de recouvrir le champ des minutes ou de la distance, bouton « Modifier le calcul » utilisable au clavier, bouton de réinitialisation sans soumission du formulaire ni état « pressé » (#624)
  - WMTS : corrige la construction des urls des GetFeatureInfo (#672)
  - GetFeatureInfo (mode Classic) : bouton d'activation à nouveau cliquable à la souris, croix de fermeture du panneau accessible, panneau de résultats limité à la même hauteur qu'en DSFR sans plafond de 200px, en-têtes d'accordéon sur toute la largeur avec un focus visible, marges du message d'absence de données (#633)
  - Catalog (mode Classic) : recherche par catégorie et fiches « En savoir plus » masquées tant qu'elles ne sont pas demandées, barres de recherche alignées, cases à cocher visibles et focalisables, mise en page des couches et des regroupements, vignette par défaut pour les couches sans vignette ou dont la vignette ne se charge pas, onglets passant à la ligne (#631)

* 🔒 [Security]


---
