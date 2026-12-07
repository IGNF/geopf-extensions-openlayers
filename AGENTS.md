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
- Lint : `npm run eslint`
- Build : `npm run build`

## Organisation du code

- `src/packages/Controls/<Widget>/` : contrôles OpenLayers (`<Widget>.js`) et construction de leur DOM (`<Widget>DOM.js`)
- `src/packages/UI/` : Éléments UI réutilisables d'un contrôle à l'autre, avec leurs styles dans `src/packages/CSS/UI/<NomElement>/`
- Styles : une feuille commune importée par le JS, et une feuille par thème (Classic, DSFR) ajoutée par le build dans [build/webpack/extend.themes.webpack.js](build/webpack/extend.themes.webpack.js)
- `src/packages/Utils/` : utilitaires qui ne créent pas de DOM
- `test/unit/` : tests `node --test` (`*.test.mjs`)

## Consignes par tâche

Avant de commencer une de ces tâches, lire le document indiqué et l'appliquer :

| Tâche | Consignes |
|---|---|
| Créer ou modifier un Élément UI (`src/packages/UI/`) | [doc/ai/create-ui-element.md](doc/ai/create-ui-element.md) |

Une nouvelle consigne s'ajoute dans `doc/ai/<tâche>.md`, puis comme nouvelle ligne de ce tableau.

## Accessibilité

Le projet vise la conformité RGAA et s'appuie sur le DSFR. Toute interface ajoutée ou modifiée doit :
- utiliser les éléments HTML natifs ;
- avoir des noms accessibles explicites ;
- annoncer ses changements d'état aux lecteurs d'écran.
