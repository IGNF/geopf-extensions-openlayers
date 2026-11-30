# Créer un Élément UI

Consignes pour créer ou faire évoluer un Élément UI dans gpf-extensions. Un Élément UI est un composant DOM autonome et accessible (RGAA/DSFR), réutilisé par plusieurs contrôles de `src/packages/Controls/*`. On en crée un dès qu'un morceau de DOM se retrouve copié d'un contrôle à l'autre.

Exemple à suivre : [src/packages/UI/CopyButton.js](../../src/packages/UI/CopyButton.js).

## Emplacement et nommage

| Contenu | Chemin |
|---|---|
| Code JS | `src/packages/UI/<NomElement>.js` |
| Styles | `src/packages/CSS/UI/<NomElement>.css` |
| Tests unitaires | `test/unit/<NomElement>.test.mjs` |

- `<NomElement>` est en PascalCase et reste le même pour le JS, le CSS et le test.
- Un fichier contient un seul élément. Pas de fichier qui regroupe tout (`DOMUtils`, `UIHelpers`…).
- Les éléments UI ne vont pas dans `src/packages/Utils/`, réservé aux utilitaires qui ne créent pas de DOM.

## Structure du module

```js
import "../CSS/UI/<NomElement>.css";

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
- Le module JS importe lui-même son CSS, les contrôles n'ont donc rien d'autre à importer.
- Les libellés ont une valeur par défaut en français, que l'appelant peut remplacer par `options` (libellé, messages de succès ou d'erreur…).
- L'appelant fournit les `id` et garantit leur unicité, par exemple avec `this._addUID(...)`. L'élément ne crée jamais d'id lui-même.
- Le texte affiché passe par `textContent` ou `setAttribute`, jamais par `innerHTML`.
- Le code suit les règles de [CODING.md](../../CODING.md) : 4 espaces, guillemets doubles, `var`, espace avant `:` dans les objets.

## Accessibilité (obligatoire)

- Utiliser l'élément HTML natif adapté (`<button type="button">`, `<input>`…) plutôt qu'un `div` avec un `role`.
- Donner un nom accessible explicite (`aria-label` et/ou texte visible). Si l'élément n'affiche qu'une icône, mettre le même texte dans `title`.
- Associer les classes DSFR (`fr-btn`, `fr-btn--tertiary`…) aux classes `gpf-*` équivalentes.

## CSS

- En-tête du fichier : `/* Élément UI <NomElement> : <rôle> (UI/<NomElement>.js). */`
- Préfixer les sélecteurs par une classe propre à l'élément (ex. `.gpf-btn-icon-copy-result`).
- Écrire les chemins d'images relativement à `src/packages/CSS/UI/` (ex. `../Controls/<Widget>/img/...`).
- Les réglages propres à un widget (taille, marge) restent dans le CSS du widget. L'appelant ajoute pour cela une classe à l'élément (`element.classList.add("point-info-copy")`).

## Utilisation dans un contrôle

```js
import <NomElement> from "../../UI/<NomElement>";

var element = <NomElement>.create({ id : this._addUID("GP..._" + id), label : "…" });
container.appendChild(element);
```
