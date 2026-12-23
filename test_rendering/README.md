# Tests de rendu des widgets (Playwright)

Tests de rendu visuel des widgets de `geopf-extensions-openlayers` pour les thèmes **Classic** et **DSFR**.
Ce répertoire est autonome : commandes, `package.json`, résultats et images de référence y sont tous.

## Prérequis

Les tests utilisent les artefacts **construits par le projet** : le répertoire `dist/` du projet doit exister
(`dist/bundle/GpfExtOL.js`, `GpfExtOL.css`, `Classic.css`, `Dsfr.css`). Sinon le serveur de test s'arrête avec un message explicite.

```bash
# à la racine du projet
npm install
npm run build          # produit dist/bundle et dist/modules
```

À refaire après toute modification de `src/` ou des CSS : les tests ne reconstruisent rien.

## Lancer les tests

```bash
cd test_rendering
npm install
npx playwright install chromium     # une seule fois (ou : npm run setup)
npm run test                        # compare le rendu aux images de référence
```

| Commande | Effet |
|---|---|
| `npm run test` | les deux thèmes |
| `npm run test:classic` / `test:dsfr` | un seul thème |
| `npm run test:update` | régénère **toutes** les références |
| `npm run test:update:classic` / `:dsfr` | régénère les références d'un thème |
| `npm run test -- -g "Zoom"` | un seul widget (filtre sur le libellé) |
| `npm run test:ui` | mode interactif Playwright |
| `npm run report` | ouvre le rapport HTML (`results/report`) |
| `npm run clean` | supprime `results/` (les références sont conservées) |

Un serveur statique est lancé automatiquement par la config Playwright.
Le port se change avec `RENDERING_PORT` (défaut 4173).

## Ce qui est testé

Pour chaque widget et chaque thème :

1. **widget seul** : rendu dans un conteneur à part, hors carte (option `target` d'OpenLayers, ou déplacement
   de l'élément si le widget l'ignore). Une carte sans couche existe hors écran pour son fonctionnement.
2. **widget sur une carte** : carte sans aucune couche (fond uni), sans contrôle par défaut.
3. **après une interaction simple** (en général : ouverture du panneau) : capture supplémentaire `*-open`.

Aucune requête réseau n'est autorisée hors serveur local ; une exception JavaScript dans la page fait échouer le test.

Images de référence : `references/<theme>/<widget>-<mode>[-<etat>]-<plateforme>.png`.
En cas d'écart, l'image obtenue et le diff sont dans `results/artifacts/` et dans le rapport.

## Organisation

```
test_rendering/
  scenarios/    tous les scénarios dans widgets.js, helpers.mjs = utilitaires d'interaction,
                mocks.mjs = services simulés, index.mjs = registre
  harness/      page de test (index.html) et module qui monte la carte et le widget (harness.js)
  scripts/      serve.mjs (serveur statique), clean.mjs
  tests/        widgets.spec.mjs (génère les tests à partir des scénarios)
  data/         données de test (config du Catalogue)
  references/   images de référence (versionnées)
  results/      généré (ignoré par git)
```

La page de test charge, dans le même ordre que les samples du projet : `ol.css`, (DSFR : `dsfr.css`, `icons.css`),
`dist/bundle/Classic.css` ou `Dsfr.css`, `dist/bundle/GpfExtOL.css`, puis `ol.js`, `GpServices-src.js` et `dist/bundle/GpfExtOL.js`.
Les widgets testés sont ceux de `ol.control.*` (ex. `GeoportalZoom`, `GeoportalMousePosition`).

## Données, services simulés et interactions

- **Données** : `data/` est servi par le serveur de test. `data/config-catalog.json` alimente le widget Catalogue
  (option `configuration : { urls : ["/data/config-catalog.json"] }`). Les thèmes du scénario `catalog-categories`
  correspondent aux thématiques de ce fichier.
- **Services simulés** (`scenarios/mocks.mjs`) : le réseau est coupé, les appels aux services de la Géoplateforme sont
  interceptés et reçoivent une réponse déterministe au format réel :
  `mockAltimetry` (profil altimétrique), `mockIsochrone` (isochrone / isodistance), `mockRoute` (itinéraire).
  Un scénario déclare ses mocks avec `mocks : mockXxx` (ou `async (page) => {...}`).
- **Étapes d'interaction** : un scénario peut définir `steps : [{ name, run, modes }]`. Les étapes sont cumulatives,
  chacune est suivie d'une capture `<id>-<mode>-<name>`. `modes : ["map"]` réserve l'étape au mode « sur une carte »
  (la saisie de points sur la carte est impossible en mode « seul », où la carte est hors écran).
  Les helpers `clickInStage`, `dblclickInStage`… sont dans `scenarios/helpers.mjs`.

Scénarios avec saisie sur la carte :

| Widget | Interaction |
|---|---|
| ElevationPath | tracé de 2 points (clic, double-clic) puis profil |
| Isocurve | point d'origine, durée de 30 min puis calcul ; retour au formulaire, distance de 3 km puis calcul |
| Route | départ et arrivée pointés sur la carte puis calcul |
| Catalog | onglet Données, puis sous-catégories Thème / Producteur / Autres |
| Catalog (fonds de carte par thématique) | filtre parent `base`, sous-catégorie unique et ouverture d'une section |

## Couches

Par défaut la carte n'a aucune couche. Un scénario peut en demander avec `layers : (kit) => [...]` ;
`kit.demoLayers()` fournit un fond (grille de tuiles OpenLayers) et deux couches vecteur, tous locaux (sans réseau).
Exemple : le scénario `layerswitcher-layers` dans `scenarios/widgets.js`.
Les étiquettes de la grille sont dessinées avec les polices du système : elles varient d'une plateforme à l'autre.

## Ajouter un widget

Créer un scénario dans `scenarios/` (voir la description du format dans `scenarios/index.mjs`), l'ajouter au
registre, puis `npm run test:update -- -g "<libellé>"` et vérifier visuellement les images générées.
Un widget à bouton + panneau se déclare en quelques lignes avec `panelWidget({...})`.

## Références et polices

Les polices sont **figées** pour que les captures ne dépendent pas des polices installées sur le poste :

- `harness/fonts.css` redéfinit les noms de polices demandés par le thème Classic (Helvetica Neue, Arial, Helvetica,
  Verdana, Open Sans) et le serif par défaut avec Liberation Sans / Liberation Serif (`harness/fonts/`, licence SIL OFL).
  Marianne (DSFR) est chargée depuis `node_modules`.
- Le harness fige la police par défaut des canvas 2D (voir `harness/harness.js`), car le profil altimétrique mesure
  ses graduations avec une police canvas invalide qui retombait sur la police générique du système.
- La grille de tuiles du scénario `layerswitcher-layers` est dessinée sans étiquettes.

Vérification : la suite complète passe à l'identique avec deux configurations de polices système très différentes.

Le rendu dépend encore du système pour l'anti-crénelage et le moteur de rendu du navigateur : les références portent
le suffixe de plateforme (`-linux`, `-darwin`, `-win32`) et il faut les générer sur la plateforme où l'on compare.
Sur une plateforme sans références : `npm run test:update` une première fois (chromium de Playwright).

## Dépendances

`package.json` ne contient que ce que la page charge hors `dist/` : `ol` (global `ol` et `ol.css`), `geoportal-access-lib`
(global `Gp`), `@gouvfr/dsfr` et Playwright. Garder `ol` et `geoportal-access-lib` alignés sur le projet.

## Limites connues

- Non couverts : Panoramax (script externe), Attribution (rien à afficher sans couche), Export (dépend d'un autre
  widget), Editor, LocationSelector.
- ContextMenu : `npm test -- contextmenu.spec.mjs` vérifie le clic droit dans les deux thèmes,
  ainsi que le clavier et le toucher émulé en Classic. Le scénario de rendu Classic capture le
  menu et le panneau ouverts sur la carte. Le bouton « Actions au centre de la carte » cible le
  centre ; le clic droit cible le lieu pointé. Les services du panneau sont simulés.
- Légendes et Territoires sont testés en DSFR uniquement : le thème Classic les masque (`display: none`).
- Isocurve, Route, ElevationPath : les résultats viennent de services simulés (valeurs fictives mais déterministes).
- Mesures : le clic sur le bouton active l'outil, il n'y a pas de panneau à ouvrir.
- ControlList : testé avec `sortable: true` (sans cette option, l'ouverture du panneau lève une exception).
- MousePosition : l'altitude est désactivée (pas de réseau).
