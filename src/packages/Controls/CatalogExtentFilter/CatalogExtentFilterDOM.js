/**
 * Classes CSS propres au contrôle CatalogExtentFilter, posées sur les lignes du catalogue.
 * Elles ne remplacent jamais les classes de la recherche (`gpf-hidden`, `GPelementHidden`).
 */
const CLASSNAMES = {
    /** ligne exclue par l'emprise */
    hidden : "gpf-extentfilter-hidden",
    /** ligne d'une couche sélectionnée hors de la zone affichée (grisée) */
    outside : "gpf-extentfilter-outside",
    /** ligne créée sans l'état de recherche déjà enregistré dans `layer.hidden` */
    searchSync : "gpf-extentfilter-search-sync",
    /** indication « Hors de la zone affichée — couche active » */
    message : "gpf-extentfilter-outside-message"
};

/** Texte associé à la case d'une couche sélectionnée hors de la zone affichée. */
const OUTSIDE_MESSAGE = "Hors de la zone affichée — couche active";

/**
 * Ajoute ou retire un identifiant dans un attribut de type liste d'identifiants.
 *
 * @param {HTMLElement} element - élément
 * @param {String} attribute - attribut (ex. aria-describedby)
 * @param {String} token - identifiant
 * @param {Boolean} present - présence voulue
 * @returns {Boolean} l'attribut a été modifié
 */
const toggleToken = (element, attribute, token, present) => {
    const tokens = (element.getAttribute(attribute) || "").split(/\s+/).filter(Boolean);
    const index = tokens.indexOf(token);
    if (present === (index !== -1)) {
        return false;
    }
    if (present) {
        tokens.push(token);
    } else {
        tokens.splice(index, 1);
    }
    if (tokens.length) {
        element.setAttribute(attribute, tokens.join(" "));
    } else {
        element.removeAttribute(attribute);
    }
    return true;
};

/**
 * Ajoute ou retire une classe seulement si nécessaire (pas de mutation inutile).
 *
 * @param {HTMLElement} element - élément
 * @param {String} className - classe
 * @param {Boolean} present - présence voulue
 * @returns {Boolean} la classe a été modifiée
 */
const toggleClass = (element, className, present) => {
    if (element.classList.contains(className) === present) {
        return false;
    }
    if (present) {
        element.classList.add(className);
    } else {
        element.classList.remove(className);
    }
    return true;
};

/**
 * Construction du DOM du contrôle CatalogExtentFilter (thème DSFR).
 * Méthodes ajoutées au prototype du contrôle.
 */
var CatalogExtentFilterDOM = {

    /**
     * Crée le toggle DSFR du filtre, sur le modèle de « Compléter la liste » (Territories) :
     * conteneur `fr-toggle`, case native, label associé et zone de messages `role="status"`
     * référencée par `aria-describedby`.
     *
     * @param {String} uid - identifiant unique de l'instance
     * @param {String} label - libellé visible du toggle
     * @returns {Object} { container, input, messages, message }
     * @private
     */
    _createExtentFilterElement : function (uid, label) {
        var inputId = `GPcatalogExtentFilterInput-${uid}`;
        var messagesId = `GPcatalogExtentFilterMessages-${uid}`;

        var container = document.createElement("div");
        container.id = `GPcatalogExtentFilter-${uid}`;
        container.className = "GPcatalogExtentFilter gpf-catalog-extent-filter fr-toggle fr-m-2v";

        var input = document.createElement("input");
        input.id = inputId;
        input.className = "fr-toggle__input";
        input.setAttribute("type", "checkbox");
        input.type = "checkbox";
        input.setAttribute("aria-describedby", messagesId);
        container.appendChild(input);

        var labelElement = document.createElement("label");
        labelElement.className = "fr-toggle__label";
        labelElement.setAttribute("for", inputId);
        labelElement.textContent = label;
        container.appendChild(labelElement);

        // zone de messages : annonces polies, sans déplacer le focus
        var messages = document.createElement("div");
        messages.id = messagesId;
        messages.className = "fr-messages-group";
        messages.setAttribute("role", "status");
        messages.setAttribute("aria-live", "polite");
        container.appendChild(messages);

        var message = document.createElement("p");
        message.className = "fr-message gpf-catalog-extent-filter__message";
        messages.appendChild(message);

        return {
            container : container,
            input : input,
            messages : messages,
            message : message
        };
    },

    /**
     * Applique ou retire, sur une ligne du catalogue, le grisé et l'indication accessible
     * d'une couche sélectionnée hors de la zone affichée. La case n'est jamais désactivée.
     *
     * @param {HTMLElement} row - ligne `[data-layeritem]`
     * @param {HTMLElement|null} input - case `input[data-layer]` de la ligne
     * @param {Boolean} outside - couche sélectionnée hors emprise
     * @param {String} uid - identifiant unique de l'instance
     * @returns {Boolean} la ligne a été modifiée
     * @private
     */
    _updateExtentFilterOutsideRow : function (row, input, outside, uid) {
        var changed = toggleClass(row, CLASSNAMES.outside, outside);
        var messageId = `${row.id || row.getAttribute("data-index") || "layer"}-extentfilter-${uid}`;
        var message = row.querySelector("." + CLASSNAMES.message);
        if (message && message.id) {
            messageId = message.id;
        }
        if (outside && !message) {
            message = document.createElement("p");
            message.id = messageId;
            message.className = `${CLASSNAMES.message} fr-hint-text fr-text--xs fr-m-0`;
            message.textContent = OUTSIDE_MESSAGE;
            var holder = row.querySelector(".catalog-layer-title-producer") || row;
            holder.appendChild(message);
            changed = true;
        } else if (!outside && message) {
            message.remove();
            changed = true;
        }
        if (input) {
            changed = toggleToken(input, "aria-describedby", messageId, outside) || changed;
        }
        return changed;
    }

};

export default CatalogExtentFilterDOM;
export { CLASSNAMES, OUTSIDE_MESSAGE, toggleClass, toggleToken };
