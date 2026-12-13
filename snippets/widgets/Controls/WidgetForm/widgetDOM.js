/** Libellé du widget : nom accessible du bouton, titre et nom du panneau. */
var title = "Widget";

var WidgetDOM = {

    /**
     * Add uuid to the tag ID
     * @param {String} id - id selector
     * @returns {String} uid - id selector with an unique id
     */
    _addUID : function (id) {
        var uid = (this.uid) ? id + "-" + this.uid : id;
        return uid;
    },

    /**
     * Titre du widget (en-tête du panneau)
     *
     * @returns {String} title
     */
    _getWidgetTitle : function () {
        return title;
    },

    /**
     * Main container (DOM)
     *
     * @returns {HTMLElement} DOM element
     */
    _createMainContainerElement : function () {
        var container = document.createElement("div");
        container.id = this._addUID("GPwidget");
        container.className = "GPwidget gpf-widget gpf-widget-button gpf-mobile-fullscreen";
        return container;
    },

    // ################################################################### //
    // ################### Methods of main container ##################### //
    // ################################################################### //

    /**
     * Show Widget : bouton d'ouverture du panneau (état porté par aria-pressed)
     *
     * @returns {HTMLElement} DOM element
     */
    _createShowWidgetPictoElement : function () {
        var self = this;

        var button = document.createElement("button");
        // INFO: Ajout d'une SPAN pour enlever des marges de 6px dans CHROMIUM (?!)
        var span = document.createElement("span");
        button.appendChild(span);
        button.id = this._addUID("GPshowWidgetPicto");
        button.className = "GPshowOpen GPshowAdvancedToolPicto GPshowWidgetPicto gpf-btn gpf-btn--tertiary gpf-btn-icon gpf-btn-icon-widget fr-btn fr-btn--tertiary";
        // bouton icône : nom accessible explicite, repris dans title
        button.setAttribute("aria-label", title);
        button.title = title;
        button.setAttribute("aria-pressed", false);
        button.setAttribute("type", "button");

        button.addEventListener("click", function (e) {
            // on lit le bouton lui-même : e.target peut être la span interne
            var status = (button.getAttribute("aria-pressed") === "true");
            button.setAttribute("aria-pressed", !status);
            self.onShowWidgetClick(e);
        });

        return button;
    },

    // ################################################################### //
    // ################### Methods of panel container #################### //
    // ################################################################### //

    /**
     * Create Container Panel
     * L'en-tête (icône, titre, bouton de fermeture) est créé par PanelDOM._createPanelHeaderElement.
     *
     * @returns {HTMLElement} DOM element
     */
    _createWidgetPanelElement : function () {
        var dialog = document.createElement("dialog");
        dialog.id = this._addUID("GPwidgetPanel");
        dialog.className = "GPpanel gpf-panel fr-modal";
        dialog.setAttribute("aria-label", title);
        return dialog;
    },

    // ################################################################### //
    // ####################### Methods for form ########################## //
    // ################################################################### //

    /**
     * Create Form
     * see evenement !
     *
     * @returns {HTMLElement} DOM element
     */
    _createWidgetPanelFormElement : function () {
        // contexte d'execution
        var self = this;

        var form = document.createElement("form");
        form.id = this._addUID("GPwidgetForm");
        form.className = "GPform gpf-panel__body fr-modal__body";

        form.addEventListener("submit", function (e) {
            e.preventDefault();
            self.onWidgetComputationSubmit(e);
            return false;
        });

        return form;
    }

};

export default WidgetDOM;
