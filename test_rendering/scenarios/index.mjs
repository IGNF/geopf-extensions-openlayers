/**
 * Registre des scénarios de rendu.
 * Pour ajouter un widget : créer scenarios/<widget>.mjs puis l'ajouter ci-dessous.
 *
 * Forme d'un scénario :
 * {
 *   id        : identifiant (nom des images de référence),
 *   label     : libellé lisible,
 *   control   : nom de la classe exportée par src/index.js (ex. "GeoportalZoom"),
 *   options   : options du constructeur (sans `position` ni `target`, ajoutés par le harness),
 *   create    : (Gpf, placement, { map }) => control   // alternative à control/options
 *   position  : ancrage du widget en mode "map" (top-left, bottom-right...),
 *   mapSize / aloneSize : { width, height } de la zone photographiée,
 *   layers    : (kit) => [layers]   // couches de la carte (navigateur). `kit` : classes OpenLayers,
 *                                   // kit.demoLayers() = couches de démonstration sans réseau. Défaut : aucune
 *   setup     : async ({ Gpf, map, control, mode })   // exécuté dans le navigateur
 *   steps     : [{ name, run({ page, stage, mode }), modes?: ["map"], keepPointer? }]   // interactions successives (cumulatives),
 *                                   // une capture "<id>-<mode>-<name>" après chacune (remplace `interact`)
 *   mocks     : async (page)        // réponses simulées des services (page.route), installées avant le chargement
 *   interact  : async ({ page, stage, mode })         // exécuté par Playwright
 *   interactionName : suffixe de la capture après interaction (défaut "interaction")
 *   aloneAnchor / aloneFullHeight : ancrage horizontal (défaut 28%) et pleine hauteur du widget en mode seul
 *   keepPointer : true pour ne pas écarter la souris avant la capture d'interaction
 *   themes    : ["dsfr"]                                // thèmes testés (défaut : tous)
 *   skip      : { alone : "raison", map : "raison" }   // pour ignorer un mode
 * }
 */
import widgets from "./widgets.js";

export const scenarios = [...widgets];
