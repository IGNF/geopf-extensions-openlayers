import CopyButton from "../../UI/CopyButton";

var title = "contextMenu";

var ContextMenuDOM = {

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
     * Main container (DOM)
     *
     * @returns {HTMLElement} DOM element
     */
    _createMainContainerElement : function () {
        var container = document.createElement("div");
        container.id = this._addUID("GPpointInfo");
        container.className = "GPpointInfo GPwidget gpf-widget";
        return container;
    },

    _createClassicContextMenuButton : function () {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "GPshowOpen GPshowAdvancedToolPicto gpf-btn gpf-btn--tertiary gpf-btn-icon gpf-context-menu-trigger";
        button.title = "Actions au centre de la carte";
        button.setAttribute("aria-label", button.title);
        button.setAttribute("aria-controls", this.contextmenu.element.id);
        button.setAttribute("aria-expanded", "false");
        const icon = document.createElement("span");
        icon.setAttribute("aria-hidden", "true");
        button.appendChild(icon);
        button.addEventListener("click", () => {
            if (this.contextmenu.isOpen()) {
                this.contextmenu.closeMenu();
                return;
            }
            const map = this.getMap();
            if (map) {
                const bounds = map.getViewport().getBoundingClientRect();
                // Même parcours et mêmes coordonnées qu'un clic droit au centre de la carte.
                map.getOverlayContainer().dispatchEvent(new MouseEvent("contextmenu", {
                    button : 2,
                    bubbles : true,
                    cancelable : true,
                    clientX : bounds.left + bounds.width / 2,
                    clientY : bounds.top + bounds.height / 2
                }));
            }
        });
        return button;
    },

    /**
     * Rend les entrées ol-contextmenu activables au clavier sans changer leurs callbacks.
     * @param {Number[]} pixel - Point d'ouverture dans le viewport OpenLayers.
     */
    _prepareClassicContextMenu : function (pixel) {
        const menu = this.contextmenu.element;
        const fit = () => {
            // ol-contextmenu estime la hauteur avec lineHeight, incorrect pour les boutons de 44 px.
            const [width, height] = this.getMap().getSize();
            const [x, y] = pixel;
            const style = menu.style;
            const clamp = (start, end) => Math.max(4, Math.min(start, end - 4));
            const w = menu.offsetWidth;
            const h = menu.offsetHeight;
            style.left = clamp(x + w + 4 <= width ? x + 4 : x - w - 4, width - w) + "px";
            style.top = clamp(y + h + 4 <= height ? y + 4 : y - h - 4, height - h) + "px";
        };
        menu.querySelectorAll("li:not(.ol-ctx-menu-separator)").forEach((item) => {
            const label = item.firstElementChild;
            const submenu = label.nextElementSibling;
            const button = document.createElement("button");
            button.type = "button";
            label.replaceWith(button);
            button.append(label);
            if (submenu) {
                submenu.id = item.id + "-submenu";
                submenu.hidden = true;
                button.setAttribute("aria-controls", submenu.id);
                button.setAttribute("aria-expanded", "false");
                button.addEventListener("click", () => {
                    submenu.hidden = !submenu.hidden;
                    button.setAttribute("aria-expanded", String(!submenu.hidden));
                    fit();
                    button.scrollIntoView({ block : "nearest" });
                });
            }
        });
        menu.scrollTop = 0;
        fit();
        this.buttonClassicContextMenu?.setAttribute("aria-expanded", "true");
        menu.querySelector("button")?.focus({ preventScroll : true });
    },

    // ################################################################### //
    // ################### Methods of main container ##################### //
    // ################################################################### //

    /**
 * Show PointInfo
 *
 * @returns {HTMLElement} DOM element
 */
    _createShowPointInfoPictoElement : function () {
        var self = this;

        var button = document.createElement("button");
        button.id = this._addUID("GPshowPointInfoPicto");
        button.className = "GPshowOpen GPshowAdvancedToolPicto GPshowPointInfoPicto gpf-btn gpf-btn-icon gpf-btn-icon-widget fr-btn";
        button.title = `${title}`;
        button.setAttribute("tabindex", "0");
        button.setAttribute("aria-pressed", false);
        button.setAttribute("type", "button");

        // Close all results and panels when minimizing the pointInfo
        if (button.addEventListener) {
            button.addEventListener("click", function (e) {
                var status = (e.target.ariaPressed === "true");
                e.target.setAttribute("aria-pressed", !status);
                self.onShowPointInfoClick(e);
            });
        } else if (button.attachEvent) {
            button.attachEvent("onclick", function (e) {
                var status = (e.target.ariaPressed === "true");
                e.target.setAttribute("aria-pressed", !status);
                self.onShowPointInfoClick(e);
            });
        }

        return button;
    },

    // ################################################################### //
    // ################### Methods of panel container #################### //
    // ################################################################### //

    /**
 * Create Container Panel
 *
 * @returns {HTMLElement} DOM element
 */
    _createPointInfoPanelElement : function () {
        var dialog = document.createElement("dialog");
        dialog.id = this._addUID("GPpointInfoPanel");
        dialog.className = "GPpanel gpf-panel fr-modal";

        return dialog;
    },

    _createPointInfoPanelDivElement : function () {
        var div = document.createElement("div");
        div.className = "gpf-panel__body fr-modal__body";
        return div;
    },

    // ################################################################### //
    // ####################### Methods for entries ####################### //
    // ################################################################### //

    _createEntriesElement : function () {
        var div = document.createElement("div");
        div.className = "point-info-content gpf-panel__content fr-modal__content";
        var divContent = document.createElement("div");
        div.appendChild(divContent);
        return div;
    },

    /**
     * Crée la ligne de coordonnées et son bouton de copie accessible.
        * @param {Array<Number>} coordinate - Longitude et latitude en EPSG:4326.
     * @returns {HTMLElement} Ligne de coordonnées.
     * @private
     */
    _createCoordinatesElement : function (coordinate) {
        var latitude = coordinate[1].toFixed(6);
        var longitude = coordinate[0].toFixed(6);
        var row = document.createElement("div");
        row.className = "point-info-coordinates";

        var text = document.createElement("span");
        var visibleText = document.createElement("span");
        visibleText.setAttribute("aria-hidden", "true");
        visibleText.textContent = "Lat. " + latitude + ", Long. " + longitude;
        var accessibleText = document.createElement("span");
        accessibleText.className = "fr-sr-only";
        accessibleText.textContent = "Latitude " + latitude + ", Longitude " + longitude;
        text.appendChild(visibleText);
        text.appendChild(accessibleText);
        row.appendChild(text);

        // Réutiliser le bouton du géocodage inverse avec les annonces propres aux coordonnées.
        var copyButton = CopyButton.create({
            text : latitude + ", " + longitude,
            label : "Copier les coordonnées",
            successMessage : "Coordonnées copiées",
            errorMessage : "Impossible de copier les coordonnées"
        });
        copyButton.classList.add("fr-btn--sm", "point-info-copy");
        row.appendChild(copyButton);

        return row;
    },

    _createPinDOMOverlay : function (ImgURL) {
        var div = document.createElement("div");
        var img = document.createElement("img");
        img.src = ImgURL;
        div.appendChild(img);
        return div;
    }
};

export default ContextMenuDOM;