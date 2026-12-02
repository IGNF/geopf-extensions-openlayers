// Feuille commune ; les feuilles de thème (Classic / DSFR) sont ajoutées par le build.
import "../CSS/UI/CopyButton/GPFcopyButton.css";

/**
 * @module CopyButton
 * @description Élément d'interface : bouton accessible de copie dans le presse-papiers.
 */
var CopyButton = {
    /**
     * Crée un bouton de copie.
     * Les classes partagées affichent une icône de copie, puis une coche pendant
     * une seconde uniquement après la réussite de l'écriture dans le presse-papiers.
     * Une zone de statut intégrée annonce le succès ou l'échec sans déplacer le focus.
     * La copie utilise l'API Clipboard, disponible en contexte sécurisé (HTTPS).
     *
     * @param {Object} options - Configuration du bouton.
     * @param {String} options.text - Texte brut à copier, sans interprétation HTML.
     * @param {String} [options.id] - Identifiant DOM unique, fourni par le widget appelant.
     * @param {String} [options.label="Copier le résultat"] - Nom accessible et infobulle.
     * @param {String} [options.successMessage="Résultat copié"] - Confirmation vocale.
     * @param {String} [options.errorMessage="Impossible de copier le résultat"] - Annonce d'échec.
     * @returns {HTMLButtonElement} Bouton natif utilisable à la souris et au clavier.
     */
    create : function (options) {
        var button = document.createElement("button");
        button.type = "button";
        if (options.id) {
            button.id = options.id;
        }
        button.className = "gpf-btn-icon-copy-result fr-btn fr-btn--tertiary gpf-btn gpf-btn--tertiary gpf-btn-icon";
        button.setAttribute("data-text-geolocate", options.text);
        button.setAttribute("aria-label", options.label || "Copier le résultat");
        button.setAttribute("title", options.label || "Copier le résultat");

        var status = document.createElement("span");
        status.className = "fr-sr-only";
        status.setAttribute("role", "status");
        status.setAttribute("aria-live", "polite");
        status.setAttribute("aria-atomic", "true");
        button.appendChild(status);

        var resetTimer;
        // Réinitialiser le statut permet d'annoncer aussi les copies successives.
        // Le délai précédent est annulé pour conserver la coche une seconde
        // entière après la dernière copie, même lors de clics rapprochés.
        button.addEventListener("click", async function () {
            clearTimeout(resetTimer);
            button.classList.remove("GPcopiedLocation");
            status.textContent = "";
            try {
                await navigator.clipboard.writeText(button.getAttribute("data-text-geolocate"));
                status.textContent = options.successMessage || "Résultat copié";
                button.classList.add("GPcopiedLocation");
                resetTimer = setTimeout(function () {
                    button.classList.remove("GPcopiedLocation");
                }, 1000);
            } catch (error) {
                // Inclut le refus d'autorisation et l'absence de l'API Clipboard.
                status.textContent = options.errorMessage || "Impossible de copier le résultat";
            }
        });
        return button;
    }
};

export default CopyButton;
