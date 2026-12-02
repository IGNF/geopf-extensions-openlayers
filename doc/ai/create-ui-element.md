# Créer un Élément UI

Consignes pour créer ou faire évoluer un Élément UI dans gpf-extensions. Un Élément UI est un composant DOM autonome et accessible (RGAA/DSFR), réutilisé par plusieurs contrôles de `src/packages/Controls/*`. On en crée un dès qu'un morceau de DOM se retrouve copié d'un contrôle à l'autre.

Exemple à suivre : [src/packages/UI/CopyButton.js](../../src/packages/UI/CopyButton.js).

## Emplacement et nommage

| Contenu | Chemin |
|---|---|
| Code JS | `src/packages/UI/<NomElement>.js` |
| Styles (3 feuilles, voir [CSS](#css)) | `src/packages/CSS/UI/<NomElement>/` |
| Images | `src/packages/CSS/UI/<NomElement>/img/` |

- `<NomElement>` est en PascalCase et reste le même pour le JS et le dossier CSS. Les feuilles de style suivent la convention des contrôles : préfixe `GPF` ou `DSFR`, puis le nom en camelCase (`CopyButton` → `copyButton`).
- Un fichier contient un seul élément. Pas de fichier qui regroupe tout (`DOMUtils`, `UIHelpers`…).
- Les éléments UI ne vont pas dans `src/packages/Utils/`, réservé aux utilitaires qui ne créent pas de DOM.

## Structure du module

```js
// Feuille commune ; les feuilles de thème (Classic / DSFR) sont ajoutées par le build.
import "../CSS/UI/<NomElement>/GPF<nomElement>.css";

/**
 * @module <NomElement>
 * @description Élément d'interface : <rôle en une phrase>.
 */
var <NomElement> = {
    /**
     * <Comportement, accessibilité, contraintes (HTTPS, etc.)>
     *
     * @param {Object} options - Configuration de l'élément.
     * @param {String} [options.id] - Identifiant DOM unique, fourni par le widget appelant.
     * @param {String} [options.label="…"] - Nom accessible.
     * @returns {HTMLElement} Élément prêt à être inséré.
     */
    create : function (options) {
        // ...
        return element;
    }
};

export default <NomElement>;
```

Règles :
- Le module exporte par défaut un objet littéral. Sa fonction `create(options)` construit et retourne l'élément DOM. Le module ne dépend pas d'OpenLayers.
- Le module JS importe uniquement sa feuille commune ; les contrôles qui l'utilisent n'ont aucun CSS à importer.
- Les libellés ont une valeur par défaut en français, que l'appelant peut remplacer par `options` (libellé, messages de succès ou d'erreur…).
- L'appelant fournit les `id` et garantit leur unicité, par exemple avec `this._addUID(...)`. L'élément ne crée jamais d'id lui-même.
- Le texte affiché passe par `textContent` ou `setAttribute`, jamais par `innerHTML`.
- Le code suit les règles de [CODING.md](../../CODING.md) : 4 espaces, guillemets doubles, `var`, espace avant `:` dans les objets.

## Accessibilité (obligatoire)

- Utiliser l'élément HTML natif adapté (`<button type="button">`, `<input>`…) plutôt qu'un `div` avec un `role`.
- Donner un nom accessible explicite (`aria-label` et/ou texte visible). Si l'élément n'affiche qu'une icône, mettre le même texte dans `title`.
- Associer les classes DSFR (`fr-btn`, `fr-btn--tertiary`…) aux classes `gpf-*` équivalentes.

## CSS

Comme pour les contrôles, chaque élément a trois feuilles de style dans `src/packages/CSS/UI/<NomElement>/` :

| Fichier | Rôle | Chargement |
|---|---|---|
| `GPF<nomElement>.css` | Styles communs à tous les thèmes (mise en page, comportement) | Importé par `UI/<NomElement>.js` |
| `GPF<nomElement>Style.css` | Thème **Classic** (apparence, icônes) | Ajouté par le build à l'entrée `Classic` |
| `DSFR<nomElement>Style.css` | Thème **DSFR** (apparence, icônes) | Ajouté par le build à l'entrée `Dsfr` |

- Les feuilles de thème ne sont jamais importées depuis le JS. Les déclarer dans [build/webpack/extend.themes.webpack.js](../../build/webpack/extend.themes.webpack.js), dans les listes `Classic` et `Dsfr`, sous le commentaire `// Éléments UI` :
  ```js
  path.join(rootdir, "src", "packages", "CSS", "UI/<NomElement>", "GPF<nomElement>Style.css"),
  ```
- Les trois feuilles sont obligatoires, même si l'une est presque vide.
- Rien de propre à un thème dans la feuille commune : couleurs, icônes et tailles de bouton vont dans les feuilles de thème.
- En thème DSFR, les boutons `gpf-btn--*` dessinent leur icône avec `::after` : masquer ce pseudo-élément, pas le bouton.
- En thème Classic, dessiner aussi l'icône sur `::after` : un `mask` posé sur le bouton lui-même rognerait le contour de focus clavier.

Autres règles :
- En-tête de chaque fichier : `/* Élément UI <NomElement> : <commun | thème Classic | thème DSFR> (UI/<NomElement>.js). */`
- Préfixer les sélecteurs par une classe propre à l'élément (ex. `.gpf-btn-icon-copy-result`), jamais par un `id` de contrôle.
- Les images de l'élément vont dans `CSS/UI/<NomElement>/img/` et sont référencées en relatif (`url("img/copy.svg")`).
- Les réglages propres à un widget (taille, marge) restent dans le CSS du widget. L'appelant ajoute pour cela une classe à l'élément (`element.classList.add("point-info-copy")`).

## Utilisation dans un contrôle

```js
import <NomElement> from "../../UI/<NomElement>";

var element = <NomElement>.create({ id : this._addUID("GP..._" + id), label : "…" });
container.appendChild(element);
```
