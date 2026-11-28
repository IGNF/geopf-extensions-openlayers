# Tests de rendu des widgets (Playwright)

Tests de rendu visuel des widgets de `geopf-extensions-openlayers` pour les thèmes **Classic** et **DSFR**.
Ce répertoire est autonome : commandes, `package.json`, résultats et images de référence y sont tous.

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
| `npm run build` | construit seulement `dist/` (fait automatiquement par les tests) |
| `npm run clean` | supprime `dist/` et `results/` (les références sont conservées) |

Le build (esbuild) et un serveur statique sont lancés automatiquement par la config Playwright.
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
  scenarios/    tous les scénarios dans widgets.js, helpers.mjs = utilitaires d interaction, index.mjs = registre
  harness/      page de test (index.html) et point d'entrée du bundle (entry.js)
  scripts/      build.mjs (esbuild), serve.mjs (serveur statique), clean.mjs
  tests/        widgets.spec.mjs (génère les tests à partir des scénarios)
  references/   images de référence (versionnées)
  dist/ results/  générés (ignorés par git)
```

Les CSS des thèmes sont construites à partir des listes de `build/webpack/extend.themes.webpack.js` :
un nouveau fichier CSS ajouté à un thème est pris en compte sans modifier ces tests.

## Couches

Par défaut la carte n'a aucune couche. Un scénario peut en demander avec `layers : (kit) => [...]` ;
`kit.demoLayers()` fournit un fond (grille de tuiles OpenLayers) et deux couches vecteur, tous locaux (sans réseau).
Exemple : le scénario `layerswitcher-layers` dans `scenarios/widgets.js`.
Les étiquettes de la grille sont dessinées avec les polices du système : elles varient d'une plateforme à l'autre.

## Ajouter un widget

Créer un scénario dans `scenarios/` (voir la description du format dans `scenarios/index.mjs`), l'ajouter au
registre, puis `npm run test:update -- -g "<libellé>"` et vérifier visuellement les images générées.
Un widget à bouton + panneau se déclare en quelques lignes avec `panelWidget({...})`.

## Références et environnement

Le rendu du texte dépend du système (polices, anti-crénelage), surtout en thème Classic (polices système ;
DSFR charge Marianne depuis `node_modules`). Les références portent donc le suffixe de plateforme
(`-linux`, `-darwin`, `-win32`). Pour des références reproductibles, les générer et les comparer dans le même
environnement (idéalement la CI, ou une image `mcr.microsoft.com/playwright`).

## Dépendances

`package.json` reprend les dépendances de la librairie (le build avertit si une version diverge de celle du
`package.json` racine) : `ol`, `geoportal-access-lib`, `@gouvfr/dsfr`, etc.

## Limites connues

- Non couverts : Panoramax (script externe), Attribution (rien à afficher sans couche), Export (dépend d'un autre
  widget), ContextMenu, Editor, LocationSelector.
- Légendes et Territoires sont testés en DSFR uniquement : le thème Classic les masque (`display: none`).
- Le Catalogue dépend de la configuration Géoplateforme (réseau) : son panneau est vide ici.
- Mesures : le clic sur le bouton active l'outil, il n'y a pas de panneau à ouvrir.
- ControlList : testé avec `sortable: true` (sans cette option, l'ouverture du panneau lève une exception).
- MousePosition : l'altitude est désactivée (pas de réseau).
