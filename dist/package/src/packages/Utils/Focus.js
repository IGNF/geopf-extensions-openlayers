/**
 * Place le focus sur le premier champ visible et actif d'un conteneur.
 * Dans un groupe de boutons radio, seul le bouton coché est retenu,
 * comme le fait la navigation au clavier.
 *
 * @param {HTMLElement} container - conteneur (formulaire, panneau...)
 * @returns {Boolean} true si un élément a reçu le focus
 */
var focusFirstField = function (container) {
    if (!container) {
        return false;
    }
    var fields = container.querySelectorAll("input, select, textarea, button");
    for (var i = 0; i < fields.length; i++) {
        var field = fields[i];
        if (field.disabled || field.type === "hidden" || field.tabIndex < 0) {
            continue;
        }
        // élément masqué (lui-même ou l'un de ses parents)
        if (!field.getClientRects().length) {
            continue;
        }
        if (field.type === "radio" && !field.checked && field.name &&
            container.querySelector("input[type=radio][name=\"" + field.name + "\"]:checked")) {
            continue;
        }
        field.focus();
        return true;
    }
    return false;
};

export { focusFirstField };
export default focusFirstField;
