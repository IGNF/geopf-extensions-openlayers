# Créer un widget

Consignes pour créer un nouveau widget (contrôle OpenLayers) dans `src/packages/Controls/`. Les modèles et les règles d'intégration sont dans le répertoire [snippets/](../../snippets/) : partir de ces modèles plutôt que d'une page blanche.

## Partir d'un modèle

| Besoin | Modèle |
|---|---|
| Widget avec un formulaire de saisie | [snippets/widgets/Controls/WidgetForm/](../../snippets/widgets/Controls/WidgetForm/) et [snippets/widgets/CSS/WidgetForm/](../../snippets/widgets/CSS/WidgetForm/) |
| Widget avec une liste d'entrées | [snippets/widgets/Controls/WidgetEntries/](../../snippets/widgets/Controls/WidgetEntries/) et [snippets/widgets/CSS/WidgetEntries/](../../snippets/widgets/CSS/WidgetEntries/) |
| Groupe de cases, de boutons radio ou d'onglets | [snippets/fragments/](../../snippets/fragments/) (`grp-checkbox`, `grp-radio`, `grp-tab`) |
| Extension d'un autre contrôle (reçoit une instance, ex. le Catalogue) | [CatalogPreview](../../src/packages/Controls/CatalogPreview/) ou [CatalogExtentFilter](../../src/packages/Controls/CatalogExtentFilter/) |

Copier le modèle, puis renommer `Widget` et `widget` partout : noms de fichiers (`widget.js` → `<Widget>.js`, `widgetDOM.js` → `<Widget>DOM.js`, `GPFwidget.css` → `GPF<widget>.css`…), classes, imports, identifiants DOM, logger et JSDoc.

Exception : la ligne marquée `NE PAS RENOMMER` importe le mixin commun `../Widget` (gestion des panneaux par PanelManager) ; son chemin doit rester tel quel. Le lint du projet ne signale pas une variable non définie (`no-undef` inactif) : une erreur de renommage n'apparaît qu'à l'exécution.

Les modèles s'appuient sur les mixins communs des widgets :
- `PanelDOM` (`../PanelDOM`) : en-tête de panneau (icône, titre, bouton de fermeture) avec `_createPanelHeaderElement` ;
- `PanelManagerMixin` (`../Widget`) : `onPanelOpen()` / `onPanelClose()`, un seul panneau ouvert à la fois. Il retrouve le widget à partir de l'id DOM `GP<widget>-<nombre>` : l'option `id` doit donc être numérique.

## Emplacement et nommage

| Contenu | Chemin |
|---|---|
| Classe du contrôle | `src/packages/Controls/<Widget>/<Widget>.js` |
| Construction du DOM | `src/packages/Controls/<Widget>/<Widget>DOM.js` |
| Feuille commune (importée par le JS) | `src/packages/CSS/Controls/<Widget>/GPF<widget>.css` |
| Feuilles de thème (ajoutées par le build) | `src/packages/CSS/Controls/<Widget>/GPF<widget>Style.css` (Classic), `DSFR<widget>Style.css` (DSFR) |
| Images | `src/packages/CSS/Controls/<Widget>/img/` |
| Tests unitaires | `test/unit/packages/Controls/<Widget>/*.test.mjs` |
| Exemples | `samples-src/pages/tests/<Widget>/` |

## Structure

- La classe hérite de `Control` (`../Control`) : appeler `super(options)` pour transmettre aussi `listable` et `description` (ControlList).
- Elle surcharge `setMap(map)` pour s'abonner à la carte à l'ajout et se désabonner au retrait (`setMap(null)`), sans doublon d'abonnements, puis appliquer `position` et `gutter`.
- API publique attendue : `getContainer()`, `getCollapsed()`, `setCollapsed(collapsed)` et l'événement `change:collapsed`.
- Les méthodes de `<Widget>DOM.js` sont ajoutées au prototype (`Object.assign(<Widget>.prototype, <Widget>DOM)`).
- Les options sont décrites par un `@typedef` ; la classe porte `@alias ol.control.<Widget>`.
- Les identifiants DOM sont uniques par instance (`SelectorID.generate()`, `_addUID`).
- Le module se termine par l'exposition pour le bundle :

```js
export default <Widget>;

// Expose Export as ol.control.<Widget> (for a build bundle)
if (window.ol && window.ol.control) {
    window.ol.control.<Widget> = <Widget>;
}
```

- Le code suit [CODING.md](../../CODING.md) ; l'API publique est documentée en JSDoc (vérifier avec `npm run generate-types`).
- Les éléments de DOM réutilisés par plusieurs contrôles deviennent des Éléments UI : voir [create-ui-element.md](create-ui-element.md).

## Accessibilité (obligatoire)

- Éléments HTML natifs (`<button type="button">`, `<input>`, `<label for>`…), noms accessibles explicites.
- Bouton d'ouverture du panneau avec `aria-pressed` ou `aria-expanded` à jour, panneau fermable au clavier.
- Changements d'état et résultats annoncés (zone `role="status"` ou `aria-live="polite"`), sans déplacer le focus.
- Classes DSFR (`fr-btn`, `fr-toggle`, `fr-input`…) associées aux classes `gpf-*` équivalentes.

## Intégration dans le build

Suivre [snippets/INSTALL.md](../../snippets/INSTALL.md), puis vérifier chaque point :

| Fichier | Ajout |
|---|---|
| [build/webpack/extend.themes.webpack.js](../../build/webpack/extend.themes.webpack.js) | feuilles de thème Classic et DSFR |
| [build/webpack/modules.webpack.config.js](../../build/webpack/modules.webpack.config.js) | entrée `GpfExtOl<Widget>` |
| [build/webpack/controls.webpack.config.js](../../build/webpack/controls.webpack.config.js) | `case "<Widget>":` (absent d'INSTALL.md) |
| [src/packages/bundle.js](../../src/packages/bundle.js) | import et `Ol.control.<Widget> = <Widget>;` |
| [src/index.js](../../src/index.js) | `export { default as <Widget> } from "./packages/Controls/<Widget>/<Widget>";` |
| `samples-src/pages/tests/<Widget>/` | au moins un exemple (DSFR et/ou Classic, modules et/ou bundle) |
| `samples-src/pages/tests/Default/` | ajout du widget aux exemples par défaut |

## Vérifications

- `npm run test:unit`, `npm run eslint`, `npm run build`, `npm run generate-types`.
- Le module produit existe : `dist/modules/GpfExtOl<Widget>.js` et `.css`.
- Tests de rendu si le widget y est ajouté : voir la section Commandes d'[AGENTS.md](../../AGENTS.md).
- Exemple vérifié dans un navigateur (`npm run sample:modules` ou `npm run sample:bundle`), au clavier et avec un lecteur d'écran.
- Ligne ajoutée dans `DRAFT_CHANGELOG.md` et version du `package.json` complétée du numéro de la PR (voir la section Pull requests d'[AGENTS.md](../../AGENTS.md)).
