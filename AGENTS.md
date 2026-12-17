<!-- Pour une nouvelle consigne, il suffit de créer doc/ai/<tâche>.md et d'ajouter une ligne dans le tableau d'AGENTS.md. -->
# AGENTS.md

Consignes pour les assistants IA qui travaillent sur ce dépôt (Claude Code, Codex, Copilot, Cursor…).

## Projet

Extensions Géoplateforme pour OpenLayers, écrites en JavaScript ESM.

- Règles de code et vérifications : [CODING.md](CODING.md)
- Branches, commits et pull requests : [CONTRIBUTING.md](CONTRIBUTING.md)
- Compilation, exemples et publication : [COMPILE.md](COMPILE.md)

## Commandes

- Tests unitaires : `npm run test:unit`
- Tests de rendu (Playwright, thèmes Classic et DSFR) : `cd test_rendering && npm run test`
  - ils utilisent `dist/` : lancer `npm run build` à la racine avant, après toute modification de `src/` ou des CSS ;
  - première fois : `npm run setup` dans `test_rendering/` (dépendances et navigateur Chromium) ;
  - un seul thème : `npm run test:classic` ou `npm run test:dsfr` ; régénérer les références : `npm run test:update` ;
  - détails : [test_rendering/README.md](test_rendering/README.md)
- Lint : `npm run eslint`
- Build : `npm run build`

## Organisation du code

- `src/packages/Controls/<Widget>/` : contrôles OpenLayers (`<Widget>.js`) et construction de leur DOM (`<Widget>DOM.js`)
- `src/packages/UI/` : Éléments UI réutilisables d'un contrôle à l'autre, avec leurs styles dans `src/packages/CSS/UI/<NomElement>/`
- Styles : une feuille commune importée par le JS, et une feuille par thème (Classic, DSFR) ajoutée par le build dans [build/webpack/extend.themes.webpack.js](build/webpack/extend.themes.webpack.js)
- `src/packages/Utils/` : utilitaires qui ne créent pas de DOM
- `test/unit/` : tests `node --test` (`*.test.mjs`)
- `test_rendering/` : tests de rendu Playwright, autonomes (`package.json`, scénarios et images de référence propres)

## Consignes par tâche

Avant de commencer une de ces tâches, lire le document indiqué et l'appliquer :

| Tâche | Consignes |
|---|---|
| Créer ou modifier un Élément UI (`src/packages/UI/`) | [doc/ai/create-ui-element.md](doc/ai/create-ui-element.md) |
| Créer un nouveau widget (`src/packages/Controls/`) | [doc/ai/create-widget.md](doc/ai/create-widget.md) |

Une nouvelle consigne s'ajoute dans `doc/ai/<tâche>.md`, puis comme nouvelle ligne de ce tableau.

## Pull requests

En plus de [CONTRIBUTING.md](CONTRIBUTING.md), pour chaque PR :
- ajouter son numéro en suffixe de la `version` du `package.json` (ex. `1.0.0-beta.17-680` pour la PR #680) et mettre à jour `date` (format `JJ/MM/AAAA`) ;
- reporter ce numéro dans la ligne correspondante de `DRAFT_CHANGELOG.md` (ex. `(#680)`).

## Accessibilité

Le projet vise la conformité RGAA et s'appuie sur le DSFR. Toute interface ajoutée ou modifiée doit :
- utiliser les éléments HTML natifs ;
- avoir des noms accessibles explicites ;
- annoncer ses changements d'état aux lecteurs d'écran.
