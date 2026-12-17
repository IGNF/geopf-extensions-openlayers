# Extensions du catalogue : filtrage par emprise

> Statut : spécifications et référence d'implémentation du contrôle DSFR.
> Le thème Classic et le mode `clusterize` restent hors périmètre.
> Aucun changement de l'API du catalogue n'est prévu.

## 1. Périmètre et principes

L'utilisateur doit pouvoir activer un toggle dans le catalogue pour limiter les
couches proposées à celles dont la couverture intersecte l'emprise courante de la
carte. À la désactivation, cette restriction géographique disparaît.

Une couche sélectionnée reste autorisée par le filtre géographique même hors
emprise : son entrée est grisée, mais sa case reste cochée et utilisable pour
la retirer de la carte.

La fonctionnalité est portée par un contrôle autonome, `CatalogExtentFilter`,
qui reçoit une instance de `Catalog` en option et est ajouté à la carte séparément.
Comme pour CatalogPreview,
le catalogue ne connaît pas ce contrôle. La seule modification de `Catalog` est
l'ajout de l'accesseur public `getContentContainer()`.

Cette proposition s'appuie sur l'examen de [Catalog.js](../src/packages/Controls/Catalog/Catalog.js),
de [CatalogDOM.js](../src/packages/Controls/Catalog/CatalogDOM.js), des
[configurations d'exemple](../src/packages/Controls/Catalog/sample.json).

Le contrôle externe crée son interface dans le catalogue, écoute la carte,
calcule les couches à masquer et adapte l'affichage du catalogue. Ce choix évite
des hooks dans `Catalog`, mais impose une dépendance documentée à ses structures
internes de données et de rendu.

### Hors périmètre

- Modifier les couches déjà présentes sur la carte.
- Déterminer la présence effective d'objets ou de pixels à une position.
- Interroger les services ou leurs capacités à chaque déplacement.
- Filtrer selon les échelles minimale et maximale des couches.
- Ajouter un système général de découverte ou de chargement dynamique de plugins.
- Prendre en charge l'optimisation `clusterize` : son adaptation fera l'objet
  d'une évolution ultérieure.
- Garantir une intersection avec le polygone exact de l'écran lorsque la carte
  est tournée : la référence retenue est son emprise rectangulaire englobante.

## 2. Scénarios utilisateurs et acceptation

### 2.1. Limiter le catalogue à la zone affichée — P1

Étant donné un catalogue avec une couche locale, une couche nationale et une
couche située hors de la vue, lorsque l'utilisateur active le toggle :

- la couche locale intersectant la vue reste proposée ;
- la couche nationale reste proposée, même si sa couverture dépasse la vue ;
- la couche extérieure non sélectionnée disparaît ;
- les couches déjà ajoutées à la carte restent inchangées.

Une intersection partielle et un contact de bordure comptent comme intersection.

### 2.2. Suivre la navigation — P1

Étant donné un filtre actif, lorsque l'utilisateur termine un déplacement ou un
zoom, le catalogue est actualisé pour la nouvelle emprise, sans nouvelle action
sur le toggle.

Un redimensionnement de la carte ou un remplacement de sa vue déclenche également
une actualisation.

Si une couche sélectionnée sort de l'emprise, elle reste dans la liste des couches
autorisées par le filtre géographique, avec une présentation grisée et la mention
« Hors de la zone affichée — couche active ». Sa case à cocher reste utilisable,
au clavier comme à la souris. Si l'utilisateur la décoche, le catalogue la retire
normalement de la carte, puis le filtre masque son entrée si elle est toujours
hors emprise. Si la vue intersecte de nouveau sa couverture, le grisé disparaît.

### 2.3. Combiner recherche et emprise — P1

Étant donné une recherche textuelle et le filtre géographique actifs :

- seules les couches respectant la recherche et le filtre géographique sont
  proposées ; ce dernier autorise aussi les couches sélectionnées hors emprise ;
- effacer la recherche ne désactive pas le filtre géographique ;
- désactiver le toggle conserve la recherche et son classement ;
- changer d'onglet ou ouvrir une section différée respecte les filtres actifs.

« Toutes les couches » à la désactivation signifie donc toutes les couches
autorisées par les autres critères encore actifs.

### 2.4. Utiliser et retirer l'extension — P2

L'application peut ajouter le contrôle externe à la carte ou ne pas l'ajouter.
Sans lui, le fonctionnement existant du catalogue est conservé.

Au retrait du contrôle externe, ses écouteurs et son interface sont libérés et
le filtrage est retiré. Un rattachement réactualise le filtre s'il était actif.
L'application retire le contrôle externe avant de détruire le catalogue.

### Cas limites

- Une couverture absente ou inexploitable ne doit pas faire disparaître une couche.
- Une vue ou une taille de carte non disponible suspend le filtre avec une
  indication accessible ; aucun résultat obsolète ne doit être présenté comme actuel.
- Une activation demandée avant la fin du chargement est appliquée dès que les
  données, les contenus du catalogue et la carte sont exploitables.
- L'absence de résultat laisse le toggle et la recherche accessibles, avec un
  message explicite.
- Avec l'optimisation `clusterize`, le contrôle signale son incompatibilité et
  n'applique aucun filtrage.

## 3. Exigences

| Identifiant | Exigence vérifiable |
|---|---|
| REQ-001 | La fonctionnalité géographique et son interface sont portées par un contrôle externe recevant le catalogue ; `Catalog` reçoit seulement l'accesseur public `getContentContainer()`. |
| REQ-002 | Sans extension, le catalogue conserve son comportement actuel. |
| REQ-003 | Le toggle est désactivé par défaut ; l'application peut demander son activation initiale. |
| REQ-004 | L'activation applique immédiatement un test d'intersection entre les couvertures déclarées et l'emprise courante exploitable. |
| REQ-005 | La désactivation retire uniquement le filtre appartenant à l'extension. |
| REQ-006 | La fin d'un mouvement, le redimensionnement et le remplacement de la vue actualisent le filtre actif. |
| REQ-007 | Recherche, catégories et filtre géographique se composent par intersection, sans perte du classement textuel existant. |
| REQ-008 | Le filtrage ne modifie ni les couches de la carte ni leurs sélections et ne déclenche aucun événement d'ajout ou de suppression. |
| REQ-009 | Toutes les représentations respectent les mêmes résultats dans les modes `none` et `on-demand` ; le mode `clusterize` est détecté et signalé comme incompatible, sans application du filtre. |
| REQ-010 | Les sections vides, compteurs et messages d'absence de résultat sont cohérents avec les filtres composés. |
| REQ-011 | Les coordonnées sont validées et comparées dans un référentiel commun, selon un contrat de projection explicite. |
| REQ-012 | Les couches à couverture inconnue restent proposées ; une métadonnée invalide produit un avertissement explicite et dédupliqué. |
| REQ-013 | Ni les couvertures déclarées (cf. 11) ni la vue, limitée à un seul monde, ne franchissent l'antiméridien : aucun découpage n'est nécessaire. |
| REQ-014 | Le contrôle est utilisable au clavier, nommé explicitement et annonce les changements d'état sans déplacer le focus. |
| REQ-015 | Le détachement et la destruction du contrôle externe libèrent ses écouteurs et retirent son masquage. |
| REQ-016 | Aucun appel réseau n'est effectué par le filtre à chaque actualisation de la vue. |
| REQ-017 | Une couche sélectionnée hors emprise reste autorisée par le filtre géographique, grisée et signalée comme active hors zone ; sa case reste utilisable. Après désélection, elle est masquée si elle reste hors emprise. |
| REQ-018 | L'extension émet son propre événement de disponibilité lorsque son initialisation est effective, sans présenter cet événement comme une garantie de construction complète du catalogue. |
| REQ-019 | Une callback optionnelle `onEvent` informe l'application des activations et désactivations du filtre, en distinguant les actions utilisateur des changements par l'API, sans dépendance à Matomo. |

### Entités principales

- **Entrée du catalogue** : identifiant stable et configuration d'une couche.
- **Filtre géographique** : ensemble d'identifiants de couche à masquer, calculé par le contrôle externe.
- **Couverture** : emprise déclarée, projection et état connu ou inconnu.
- **Extension** : instance avec un cycle de vie, un état et éventuellement un DOM.
- **Emprise de vue** : rectangle englobant la vue, exprimé dans sa projection.

## 4. Critères de réussite

- Sur les jeux d'acceptation à couvertures connues, toutes les couches
  intersectantes sont proposées ; les couches extérieures non sélectionnées
  sont masquées, celles sélectionnées restent accessibles et grisées.
- Après désactivation, la liste et son ordre correspondent à ceux obtenus avec
  les autres critères seuls.
- Les modes `none` et `on-demand` produisent les mêmes ensembles de couches pour
  une catégorie et des critères identiques. Le mode `clusterize` est refusé
  explicitement sans modifier le catalogue.
- Aucun ajout, retrait ou changement de sélection de couche sur la carte n'est
  observé pendant les manipulations du filtre.
- L'activation, la désactivation et la sortie d'un résultat vide sont réalisables
  uniquement au clavier ; leurs changements d'état sont annoncés.
- Aucun appel réseau supplémentaire n'est observé pendant les déplacements
  déclenchant uniquement le filtre géographique.

## 5. Architecture

```text
Application
    +-- map.addControl(catalog)
    +-- map.addControl(new CatalogExtentFilter({ catalog }))
                        |
                        v
CatalogExtentFilter ---> Catalog existant (données et rendu)
    +-- état actif / inactif
    +-- écoute de la carte
    +-- normalisation des couvertures
    +-- calcul d'intersection
    +-- bouton inséré dans le catalogue
    +-- adaptation et rafraîchissement du rendu
```

### 5.1. Intégration sans modification du catalogue

Comme `CatalogPreview`, le contrôle reçoit `{ catalog }`, hérite de `Control`
et gère son cycle de vie dans `setMap`. Il écoute `catalog:loaded`, accède au
conteneur du catalogue et y installe son interface. Il gère lui-même ses
abonnements et leur nettoyage. À titre de comparaison, la PR #670 ajoute
`getLayer(name, service)` à `Catalog`, mais pas de hook pour l'aperçu ; la présente
proposition ajoute seulement l'accesseur `getContentContainer()`, sans hook.

Pour lire les couches, le contrôle utilise `catalog.layersList` : les clés de
cet objet sont les identifiants exacts du catalogue et les valeurs les
configurations. Il les convertit localement en entrées `{ id, layer }`. Ces
identifiants ne sont pas nécessairement les valeurs `name:service` du DOM : la
correspondance doit utiliser les données de chaque configuration.

Le contrôle insère son propre conteneur dans le contenu du catalogue, après
la recherche globale si elle existe, sinon avant la zone d'attente et les onglets.
Ce contenu (recherche, onglets, catégories) est obtenu par l'accesseur public
`catalog.getContentContainer()`, ajouté à `Catalog` pour éviter de lire une
propriété interne.
Son bouton de filtrage est intégré à `CatalogExtentFilter`, sans élément UI
générique séparé. Il crée son propre identifiant DOM unique et retire seulement
ses propres éléments.
Il ne s'appuie ni sur un emplacement créé par le catalogue, ni sur des sélecteurs
globaux.

### 5.2. Dépendances et compatibilité

Le catalogue actuel n'expose pas d'API de filtrage externe. L'adaptation du rendu
appartient donc au contrôle externe et dépend de détails internes : `layersList`,
les attributs des lignes et `dataOnDemand`. Le conteneur du contenu est obtenu par
l'accesseur public `getContentContainer()`. Ces accès
sont isolés dans l'adaptateur du contrôle et vérifiés à l'exécution ; une
structure ou un mode non pris en charge est signalé, sans prétendre que le
filtrage fonctionne.

Avant toute application, le contrôle vérifie `catalog.options.optimisation`.
Les modes `none` et `on-demand` sont pris en charge ; `clusterize` est
incompatible, même si certaines catégories ne sont pas virtualisées. Dans ce
cas, le contrôle n'applique aucune modification aux lignes ni aux compteurs,
n'émet pas son événement de disponibilité et signale l'incompatibilité dans le
logger et une indication accessible. Son toggle est désactivé et ne présente
pas un filtre comme actif. Les autres modes inconnus sont également signalés
comme non pris en charge.

Ce n'est pas une absence totale de couplage : `Catalog` ne dépend pas du
contrôle, mais le contrôle dépend de la version et des représentations de
`Catalog`. Les tests d'intégration doivent détecter toute évolution incompatible.
La coexistence de plusieurs contrôles de filtrage externes n'est pas garantie par
cette architecture et n'est pas un objectif de cette proposition.

### 5.3. Composition et rendu

```text
visible(couche, catégorie) =
    appartenance à la catégorie
    ET correspondance avec la recherche applicable
    ET (couverture intersectante OU couverture inconnue OU couche sélectionnée)
```

La recherche conserve la responsabilité des scores et de ses classes CSS. Le
contrôle externe ne modifie pas `layer.hidden` : il ajoute une classe distincte
aux seules lignes exclues par l'emprise. Les deux critères se composent donc
visuellement sans que la réinitialisation de la recherche retire le filtre
géographique. Une seconde classe propre au contrôle grise les couches
sélectionnées dont la couverture connue n'intersecte pas la vue. Ce grisé ne
désactive ni la case ni les autres actions : pas de `disabled`, d'`aria-disabled`
ou de blocage des interactions. Le texte « Hors de la zone affichée — couche
active », associé à la case par `aria-describedby`, complète l'indication
visuelle ; les contrastes et le focus restent perceptibles.

`layer.hidden` est réservé à l'état de la recherche : le catalogue le remet à
`false` au chargement, car la configuration peut déjà contenir ce champ
(`hidden: true` sur certaines couches TMS). Sans cela, le contrôle croirait à une
recherche en cours : couches masquées et tri par emprise ignoré.

Cette exception concerne le filtre géographique, pas la recherche textuelle,
dont les règles restent inchangées. La désactivation retire les classes et
indications propres au contrôle, sans toucher à la sélection ni à la recherche.

Le rafraîchissement doit traiter :

| Mode | Source à actualiser |
|---|---|
| `none` | Toutes les représentations affichées d'une même couche. |
| `on-demand` | Les fragments conservés et les copies montées ; toute copie future hérite du résultat courant. |

Le contrôle doit surveiller les copies créées ou remplacées et réappliquer sa
classe après leur insertion, sans boucle de `MutationObserver`. En mode
`on-demand`, il doit aussi traiter les fragments sources, séparés du DOM affiché.
Pour détecter une recherche, l'observation doit inclure les changements des
classes de recherche, y compris ceux déclenchés après le délai de saisie ; elle
doit ignorer les mutations provoquées par le contrôle lui-même.

Si une recherche précède la construction asynchrone d'une catégorie, le
catalogue peut créer des lignes sans leur appliquer l'état de recherche déjà
enregistré dans `layer.hidden`. L'adaptateur applique alors une classe distincte
de synchronisation, y compris lorsque le filtre géographique est inactif. Au
retrait, il demande au catalogue d'appliquer ses propres classes de recherche
aux lignes concernées avant de retirer cette classe ; il ne modifie pas
`layer.hidden`. Pour les recherches saisies dans l'interface du catalogue,
l'adaptateur réutilise également son calcul de pertinence et son tri lorsque de
nouvelles lignes apparaissent, après avoir vérifié que la saisie correspond à
l'état de recherche appliqué.

Les compteurs sont calculés dans le périmètre de leur catégorie ou section. Un
éventuel total compte les identifiants distincts, pas les occurrences DOM.

Les compteurs existants prennent en compte les classes de la recherche, mais
pas celle du contrôle externe : l'adaptateur doit donc recalculer compteurs et sections à
partir des deux critères, y compris après recherche, changement d'onglet et
ouverture différée. Il ne suffit pas d'appeler
`updateVisibilityFilteredSections()` sans adaptation.

### 5.4. Disponibilité asynchrone et limites

`catalog:loaded` signale le chargement des données, mais pas la fin de toutes
les constructions asynchrones de catégories. Comme `CatalogPreview`, le
contrôle écoute cet événement et prend aussi en charge un branchement tardif.
Contrairement à un test `layersList` non vide, il doit distinguer un catalogue
vide chargé d'un catalogue encore en attente : l'état observable et sa fiabilité
doivent être vérifiés pour chaque chemin de chargement.

L'extension émet sur elle-même `catalog:extentfilter:ready` une fois par
initialisation réussie après rattachement : le catalogue est sur la même carte,
son mode est compatible, ses données sont identifiées comme chargées, les
couvertures sont préparées et l'interface et les observations nécessaires sont
installées. Si l'activation a été demandée et si la vue est exploitable, le
premier résultat est appliqué avant cet événement ; sinon l'événement ne garantit
pas qu'un filtrage soit actif. L'application peut s'abonner avant l'ajout du
contrôle à la carte.

Cet événement indique que **l'extension** est initialisée, pas que toutes les
catégories du catalogue sont construites. Il ne remplace ni `catalog:loaded`
pour les données ni l'observation des constructions tardives. Dans la PR #670,
le `ready` transmis au callback `onEvent` par `LayerPreview` signale que
l'aperçu d'une couche est prêt ; il ne constitue pas un signal de fin de
construction du catalogue. Le présent événement reprend le principe d'un signal
propre à l'extension, avec un contrat adapté au filtrage.

Le contrôle applique le filtre aux représentations disponibles puis observe les
insertions ultérieures ; il ne doit pas annoncer que toutes les catégories sont
prêtes sans preuve. Le catalogue ne publie pas de signal fiable de fin de
construction ni d'échec pour toutes les catégories : la détection d'un échec ou
d'une disponibilité complète reste une limite à valider. Si la compatibilité
ne peut être établie, le contrôle reste en attente ou signale l'indisponibilité,
sans succès apparent. Aucun événement `catalog:ready` ni méthode `isReady()`
n'est ajouté.

## 6. Responsabilités de CatalogExtentFilter

### 6.1. État

Options publiques :

```js
{
    catalog : catalog,
    active : false,
    label : "Limiter aux couches de la zone affichée",
    onEvent : function (event) {
        // Traitement optionnel par l'application.
    }
}
```

API de la classe :

```js
extentFilter.getActive();
extentFilter.setActive(true);
```

L'état demandé est distinct de la disponibilité du calcul :

- **inactif** : aucun masquage géographique appliqué ;
- **actif et disponible** : masquage calculé sur la vue courante ;
- **actif en attente** : activation conservée, masquage retiré et attente annoncée.
- **mode incompatible** : aucun masquage appliqué, toggle désactivé et cause
  annoncée ; le contrôle n'annonce pas un filtrage actif.

Une vue temporairement inexploitable ne doit donc pas conserver un ancien filtre
présenté comme valide. L'état demandé est réappliqué dès le retour à une situation
exploitable. Au détachement de la carte, l'extension retire sa contribution tout
en mémorisant cet état demandé.

En thème DSFR, le toggle reprend la présentation de « Compléter la liste » du
widget [Territories](../src/packages/Controls/Territories/TerritoriesDOM.js) :

- conteneur `fr-toggle fr-m-2v` ;
- `input type="checkbox"` natif avec la classe `fr-toggle__input` ;
- label visible `fr-toggle__label`, associé à l'input par `for`, avec le libellé
  « Limiter aux couches de la zone affichée » par défaut ;
- zone de messages `fr-messages-group`, référencée par `aria-describedby`.

Le contrôle crée lui-même ce DOM, sans dépendance au widget Territories ni
composant UI séparé. L'input et la zone de messages ont des identifiants distincts,
uniques par instance. En mode compatible, l'état natif `checked` est synchronisé
avec l'activation demandée et l'événement `change` appelle `setActive()`. En mode
incompatible, la demande éventuelle reste mémorisée mais le toggle est décoché
et désactivé ; le message associé indique pourquoi le filtre ne s'applique pas.

La zone de messages utilise `role="status"` pour annoncer poliment les
changements utiles sans déplacer le focus. Le thème Classic sera traité
ultérieurement.

### 6.2. Événements observés

- `catalog:loaded` et branchement tardif : préparer les couvertures et actualiser
  les représentations disponibles ; les constructions tardives sont observées.
- `moveend` sur la carte : actualiser après déplacement ou zoom.
- `change:size` : actualiser après redimensionnement.
- `change:view` : actualiser avec la nouvelle vue ; les couvertures, exprimées
  dans le référentiel commun EPSG:4326, ne dépendent pas de la projection de la
  vue et restent en cache.
- changement du toggle : activer ou retirer immédiatement la contribution.
- ajout ou retrait dans `map.getLayers()` : réévaluer les couches sélectionnées
  et le rendu après la synchronisation effectuée par le catalogue.

L'événement `catalog:extentfilter:ready` est émis par l'extension selon le
contrat défini en 5.4 ; ce n'est pas un événement émis par `Catalog`.

Les écouteurs de carte ne sont nécessaires que pendant l'activation, y compris
l'attente d'une vue exploitable. Les abonnements de disponibilité et d'interface
restent présents jusqu'au démontage.

#### Callback de mesure d'utilisation

Comme pour `CatalogPreview`, l'application peut fournir la callback optionnelle
`onEvent(event)`. Elle reçoit un événement après chaque changement effectif de
l'état d'activation **demandé** :

| Événement | Objet transmis |
|---|---|
| Activation | `{ type: "activate", trigger: "user" }` ou `{ type: "activate", trigger: "api" }` |
| Désactivation | `{ type: "deactivate", trigger: "user" }` ou `{ type: "deactivate", trigger: "api" }` |

`user` désigne un changement du toggle ; `api` désigne un appel à `setActive()`.
Un appel qui ne change pas l'état ne produit aucun événement. L'état initial,
les déplacements, la suspension, le détachement et le rattachement ne sont pas
comptés comme des actions utilisateur. Une activation demandée pendant une
attente ne garantit pas encore qu'un filtrage soit appliqué : la callback mesure
le choix demandé, pas la disponibilité du résultat.

La callback ne reçoit ni coordonnées, ni emprise, ni identifiant de couche.
Le contrôle ne dépend pas de Matomo et n'effectue aucun envoi statistique :
l'intégration de cartes.gouv.fr décide si et comment transmettre ces événements,
selon ses règles de mesure et de consentement. Pour distinguer les utilisateurs
n'ayant jamais activé le filtre, l'application doit également disposer d'un
dénominateur de visites ou d'utilisateurs défini par sa propre mesure ; l'absence
d'action ne génère pas d'événement.

Une exception synchrone de la callback est signalée par le logger et ne doit
pas annuler le changement d'état ni casser le contrôle. Si l'application lance
un traitement asynchrone, elle est responsable du traitement de ses erreurs.
La callback de mesure est distincte de l'événement OpenLayers
`catalog:extentfilter:ready` défini en 5.4.

### 6.3. Couvertures et projections

La source habituelle est `layer.globalConstraint.bbox`, avec conversion vers
`[left, bottom, right, top]`.

Le contrat des configurations du catalogue est le suivant :

- pour les couches TMS, la bbox est projetée en `EPSG:3857` et son CRS est
  renseigné dans `globalConstraint.crs` ;
- pour les autres services, la bbox est géographique en `EPSG:4326` ; son CRS
  n'est généralement pas renseigné.

Règles :

1. pour une couche TMS, vérifier que le CRS indiqué est `EPSG:3857` et
   convertir sa bbox vers `EPSG:4326` ;
2. pour les autres services du catalogue, utiliser `EPSG:4326` en l'absence de
   CRS explicite ; un CRS explicite doit être cohérent avec ce contrat ;
3. ne jamais déduire le CRS de la bbox de `defaultProjection` ni de la seule
   amplitude numérique des coordonnées ;
4. si une bbox est fournie, traiter un format ou un CRS absent lorsqu'il est
   requis, non reconnu ou incompatible avec ce contrat comme une couverture
   inconnue, avec avertissement ;
5. vérifier les valeurs finies, l'ordre (`left < right`, `bottom < top`) et les
   bornes attendues ;
6. aucune couverture déclarée ne traverse l'antiméridien (cf. 11) : une bbox
   avec `left > right` est invalide et la couverture est inconnue, avec
   avertissement.

La comparaison se fait dans un référentiel commun. Pour les projections non
linéaires, la transformation d'emprise doit échantillonner les bords afin de
limiter les erreurs d'une transformation des seuls coins.

La vue OpenLayers est limitée à un seul monde (`multiWorld: false` par défaut,
non modifié par l'application) : elle ne traverse pas l'antiméridien et
n'affiche pas de monde répété. Son emprise est convertie en EPSG:4326 puis
ramenée aux bornes géographiques, sans découpage.

Une bbox est une couverture déclarée, parfois large ou approximative. Ce filtre
ne garantit ni la présence réelle de données, ni la disponibilité réseau du service.

#### 6.3.1. Alignement avec CatalogPreview et mutualisation ultérieure

Prendre comme référence le module `computePreviewView.js` proposé dans
CatalogPreview.
Il contient notamment :

- `isNum`, basé sur `Number.isFinite` ;
- `validBbox(b)`, qui valide une bbox géographique
  `{ left, bottom, right, top }` et renvoie la bbox ou `null` ;
- `inBbox([lon, lat], b)`, qui teste l'appartenance d'un point à cette bbox,
  bordures incluses ;
- la lecture de `constraint.bbox` et `constraint.crs`, puis la conversion
  par `transformExtent` vers `EPSG:4326` avant validation géographique ;
- des opérations sur les échelles, qui ne sont pas nécessaires à ce filtre.

Pour cette PR, conserver les opérations nécessaires privées à
`CatalogExtentFilter`, mais reprendre autant que possible les noms, les formats
de données et les conventions de validation de CatalogPreview. Ne pas importer
ses helpers internes ni créer maintenant une classe utilitaire partagée : les
deux PRs doivent pouvoir être fusionnées indépendamment.

Le référentiel commun retenu pour le filtre est donc `EPSG:4326`. La préparation
des couvertures suit la même chaîne :

```text
layer.globalConstraint
    -> lecture de bbox et du CRS source
    -> validation des coordonnées numériques
    -> conversion vers EPSG:4326 si nécessaire
    -> validation géographique de chaque bbox normalisée
    -> conversion { left, bottom, right, top } en [left, bottom, right, top]
       pour les tests d'intersection OpenLayers
```

Le test `inBbox` de l'aperçu ne remplace pas `intersects` dans le filtre :
un point dans une emprise et deux emprises qui s'intersectent sont des opérations
distinctes. Tester uniquement le centre de la carte exclurait à tort une couche
qui intersecte un bord de la vue. La future classe utilitaire pourra proposer
les deux opérations avec des conventions communes, notamment pour les bordures.

Les différences nécessaires restent explicites :

- CatalogPreview utilise `constraint.crs ?? "EPSG:4326"` ; le filtre applique ce
  défaut aux services autres que TMS, conformément au contrat ci-dessus. Il
  vérifie explicitement le CRS des TMS et signale les incohérences.
- Comme `validBbox` de l'aperçu, le filtre rejette `left >= right` : aucune
  couverture déclarée ne traverse l'antiméridien. La vue, limitée à un seul
  monde, est une emprise unique.
- La transformation conserve l'échantillonnage des bords requis pour le filtre ;
  la disponibilité de la projection et de sa transformation doit être vérifiée.
- Une couverture absente ou invalide ne produit pas la même décision métier :
  l'aperçu peut ne pas disposer de vue, tandis que le filtre conserve la couche.
  La validation géométrique reste séparée de cette décision et du signalement
  des erreurs.

**Dans un second temps, après fusion des deux PRs sur `main`**, comparer les
implémentations réellement fusionnées, puis extraire dans une classe utilitaire
sans DOM sous `Utils` les opérations communes : validation, lecture et conversion
des bbox de `globalConstraint`, test point/emprise et intersection d'emprises.
Les choix de vue et d'échelle restent dans CatalogPreview ; la sélection, le
masquage, le cache et le cycle de vie restent dans CatalogExtentFilter.

Cette extraction devra conserver les comportements de chaque widget et leurs
tests, avec des cas communs de bbox géographique et projetée, coordonnées
invalides et contact de bordure. La normalisation de la vue reste propre au filtre.

### 6.4. Couverture inconnue et erreurs

Une couche de couverture inconnue reste autorisée.

- Absence normale de métadonnée : état « inconnu », sans erreur artificielle.
- Métadonnée invalide ou transformation indisponible : avertissement du logger
  du projet, dédupliqué par couche et cause.
- Exception inattendue : ne pas la convertir silencieusement en couverture
  inconnue ; la signaler et annoncer l'indisponibilité du filtrage.

La zone de statut précise, si nécessaire, que des couches sans couverture connue
restent proposées. Elle ne les présente pas comme des intersections prouvées.

### 6.5. Performance

- Normaliser les couvertures une seule fois par jeu de données et référentiel.
- Parcourir les couches une fois par actualisation, pas par occurrence DOM.
- Réutiliser les résultats pour toutes les catégories.
- Sur déplacement, ne pas rafraîchir le rendu si les ensembles des identifiants
  autorisés et des couches sélectionnées hors emprise sont tous deux inchangés.
- Dédupliquer les annonces identiques.
- Ne pas créer d'index spatial sans mesure démontrant son intérêt.

## 7. Exemples d'implémentation

### 7.1. Association par l'application

Exemple d'utilisation de l'API publique :

```js
import { Catalog, CatalogExtentFilter } from "geopf-extensions-openlayers";

var catalog = new Catalog({
    collapsed : false
});
map.addControl(catalog);

var extentFilter = new CatalogExtentFilter({
    catalog : catalog,
    active : false,
    label : "Limiter aux couches de la zone affichée",
    onEvent : function (event) {
        if (event.trigger === "user") {
            // Exemple côté application, si la mesure Matomo est autorisée.
            _paq.push(["trackEvent", "Catalogue", "Filtre par emprise", event.type]);
        }
    }
});
extentFilter.on("catalog:extentfilter:ready", function () {
    console.log("Filtre par emprise initialisé");
});
map.addControl(extentFilter);

// Activation ultérieure par l'application.
extentFilter.setActive(true);

// L'ajout d'une recherche ne remplace pas le filtre géographique.
// La saisie se fait dans l'interface existante du catalogue.

// Le retrait du contrôle supprime son interface et son filtrage.
map.removeControl(extentFilter);

// Le rattachement restaure le filtrage sur la nouvelle vue.
map.addControl(extentFilter);

// Retirer le contrôle externe avant la destruction du catalogue.
map.removeControl(extentFilter);
map.removeControl(catalog);
extentFilter.dispose();
catalog.dispose();
```

Le contrôle est exporté par le point d'entrée public et disponible dans les
distributions bundle et modules.

### 7.2. Adaptateur externe du rendu

L'adaptateur appartient à `CatalogExtentFilter` ; il ne rajoute aucune méthode
de filtrage à `Catalog`. Il reçoit les ensembles des identifiants à masquer et des couches
sélectionnées hors emprise à griser, et :

1. associe les identifiants de `layersList` aux lignes `data-layeritem` via
   `name` et `service`, utilisés par l'attribut `data-layer` ;
2. applique ou retire une classe CSS propre au contrôle, sans toucher aux
   classes de la recherche ni à `layer.hidden` ; applique également le grisé et
   l'indication accessible aux couches sélectionnées hors emprise ;
3. prend aussi en charge les fragments `dataOnDemand` et leurs copies montées ;
4. recalcule les sections et compteurs sur la visibilité résultant des deux
   critères, puis réapplique ce calcul après les modifications du catalogue.

Le calcul des sections et compteurs nécessite une validation sur le catalogue
réel : les compteurs actuels ne connaissent pas la classe propre au contrôle.
Il ne faut pas considérer ce cas résolu par le simple exemple ci-dessus. En cas
d'incompatibilité, le contrôle doit le signaler et ne pas annoncer un résultat
valide. Le mode `clusterize` n'est pas adapté dans cette version.

### 7.3. Cycle de vie de la classe externe

Le constructeur vérifie l'option `catalog` et conserve l'état demandé, même si
le contrôle n'est pas encore sur la carte. Comme dans `CatalogPreview`, `setMap`
appelle la méthode parente et pilote l'attachement ou le détachement :

- à l'ajout, vérifier que le catalogue est sur la même carte, écouter
  `catalog:loaded`, vérifier le mode, préparer le branchement tardif, insérer
  l'interface et observer le rendu ; écouter la carte lorsque le filtre est
  actif, puis émettre l'événement de disponibilité selon 5.4 ;
- au changement de carte, détacher les abonnements de l'ancienne carte avant
  d'attacher les nouveaux ; un rattachement identique ne les duplique pas ;
- au retrait, arrêter les tâches différées, déconnecter les observateurs,
  désabonner les écouteurs et restaurer le rendu et les compteurs sans effacer
  la recherche, puis retirer uniquement l'interface du contrôle ;
- `dispose()` effectue également ce nettoyage de manière idempotente.

L'ordre d'ajout et de retrait est à la charge de l'application : le catalogue
est ajouté à la carte avant le contrôle externe, et retiré après lui. Le
contrôle ne suit pas les ajouts et retraits du catalogue sur la carte. À chaque
actualisation, il vérifie seulement que le catalogue est sur la même carte : un
décalage est signalé (logger et zone de statut) et suspend le filtrage. La destruction du catalogue sans retrait préalable ne constitue pas un
signal fiable ; ce cas doit être traité explicitement ou documenté comme non pris
en charge, sans promettre un nettoyage automatique non vérifié.

### 7.4. Calcul des identifiants de couche autorisés

La fonction reçoit quatre données préparées :

- `catalogLayers` : les entrées `{ id, layer }` construites par le contrôle
  externe à partir de `Object.entries(catalog.layersList)`, en convertissant
  chaque paire `[id, layer]` en objet `{ id, layer }`.
- `currentViewExtent` : l'emprise de la vue actuelle de la carte, exprimée dans
  le référentiel commun EPSG:4326.
- `coveragesByLayerId` : une `Map` qui associe l'identifiant de chaque couche à
  sa couverture normalisée. Pour une couverture connue, `extent` contient
  l'emprise de cette couche, dans la même projection que la vue.
  Une couverture inconnue est représentée par `status: "unknown"`.
- `selectedLayersId` : les identifiants des couches du catalogue présentes sur
  la carte. La correspondance utilise `name` et `service` des couches, comme
  le catalogue, puis retrouve leurs identifiants dans `catalogLayers`. Elle ne
  dépend pas des seules cases montées dans le DOM, insuffisantes en mode différé
  ou Clusterize.

Ainsi, `coveragesByLayerId` ne désigne pas une emprise unique : c'est l'index des
couvertures de toutes les couches du catalogue, et non uniquement des couches
visibles ou des fragments chargés à l'écran. Chaque couverture décrit l'emprise
géographique déclarée pour une couche, convertie en EPSG:4326. Seule la vue
peut être découpée en plusieurs emprises. L'extrait ci-dessous montre seulement
le test d'intersection, pas cette préparation géographique :

```js
import { intersects } from "ol/extent";

function collectAllowedLayersId (catalogLayers, currentViewExtent, coveragesByLayerId, selectedLayersId) {
    var allowedLayersId = new Set();
    for (const { id } of catalogLayers) {
        var layerCoverage = coveragesByLayerId.get(id);
        if (!layerCoverage) {
            throw new Error("Couverture non préparée pour la couche : " + id);
        }
        if (selectedLayersId.has(id) || layerCoverage.status === "unknown") {
            allowedLayersId.add(id);
            continue;
        }
        if (intersects(currentViewExtent, layerCoverage.extent)) {
            allowedLayersId.add(id);
        }
    }
    return allowedLayersId;
}
```

`allowedLayersId` est donc l'union des couches intersectantes, des couches à
couverture inconnue et des couches sélectionnées. Le contrôle calcule séparément
`selectedOutsideExtentLayersId` : les couches sélectionnées dont la couverture
est connue et n'intersecte aucune emprise de la vue. Une couverture inconnue
n'est pas présentée comme hors emprise. Cet ensemble pilote le grisé.

L'actualisation de l'extension suit cet ordre :

```text
Pas de catalogue monté
    -> conserver l'état demandé, ne rien appliquer.
État inactif
    -> retirer le masquage géographique, synchroniser l'interface.
Carte / taille / vue / catalogue indisponible
    -> retirer le masquage géographique, annoncer l'attente, conserver l'état demandé.
État actif et données disponibles
    -> calculer l'emprise de la vue avec view.calculateExtent(map.getSize()) ;
    -> la normaliser en currentViewExtent et préparer coveragesByLayerId dans le même référentiel ;
    -> collecter les identifiants autorisés, incluant les couches sélectionnées ;
    -> calculer les couches sélectionnées hors emprise à griser ;
    -> déduire les identifiants à masquer parmi toutes les couches du catalogue ;
    -> si l'ensemble à masquer ou à griser a changé, rafraîchir le rendu ;
    -> synchroniser l'interface et annoncer le résultat utile.
```

Une égalité d'ensembles compare leur taille puis l'appartenance de chaque identifiant,
pas leur identité objet. La suspension d'une contribution invalide aussi le dernier
ensemble appliqué en cache pour garantir sa réapplication au rattachement.

### 7.5. Mise à jour à chaque déplacement de la carte

La solution proposée est un abonnement à `moveend`, entièrement géré par
`CatalogExtentFilter`. Cet événement couvre la fin d'un déplacement ou d'un zoom,
y compris programmatique. Le calcul ne se fait pas à chaque image de l'animation :
la liste est actualisée lorsque la nouvelle vue est stabilisée.

Le contrôle conserve :

- `catalogLayers` et `coveragesByLayerId`, préparés pour toutes les couches ;
- `allowedLayersId`, le dernier ensemble appliqué avec succès, ou `null` si
  aucun résultat courant n'a été appliqué ;
- `selectedOutsideExtentLayersId`, le dernier ensemble appliqué pour le grisé ;
- les clés d'abonnement OpenLayers nécessaires au nettoyage.

À l'activation, il installe les abonnements et effectue immédiatement un premier
calcul. Les événements `moveend`, `change:size` et `change:view` déclenchent
ensuite la même méthode privée `_refreshAllowedLayersId()`. Ces méthodes sont
propres à l'extension, jamais ajoutées à `Catalog`.

Le branchement peut suivre ce schéma OpenLayers :

```js
import { unByKey } from "ol/Observable";

// Lors de l'activation, après vérification de la carte associée.
this._mapListenerKeys = [
    map.on("moveend", () => this._refreshAllowedLayersId()),
    map.on("change:size", () => this._refreshAllowedLayersId()),
    map.getLayers().on("add", () => this._refreshAfterLayersChange()),
    map.getLayers().on("remove", () => this._refreshAfterLayersChange()),
    map.on("change:view", () => this._refreshAllowedLayersId())
];
this._refreshAllowedLayersId();

// Lors de la désactivation, du détachement ou de la destruction.
unByKey(this._mapListenerKeys);
this._mapListenerKeys = [];
```

Ce fragment illustre les abonnements, pas une classe complète. Le cycle de vie
empêche leur duplication. Les couvertures normalisées sont exprimées dans le
référentiel commun EPSG:4326 : un changement de vue ou de projection ne les
invalide pas. Elles sont recalculées seulement lors d'un remplacement des données
du catalogue (`catalog:loaded`).

`_refreshAfterLayersChange()` regroupe les notifications de sélection et appelle
`_refreshAllowedLayersId()` après les écouteurs synchrones du catalogue. La tâche
différée est annulée ou invalidée au détachement. Le contrôle lit la collection
actuelle de la carte, sans modifier lui-même les cases ni ajouter ou retirer de
couche. Une désélection hors emprise déclenche ainsi le masquage sans attendre
le prochain déplacement.

La méthode `_refreshAllowedLayersId()` suit cet algorithme :

```text
1. Vérifier l'activation, la carte associée, sa taille, sa vue et les données.
   En cas d'indisponibilité : retirer le masquage, mettre allowedLayersId à null
   et annoncer l'attente ; ne pas conserver un résultat présenté comme actuel.
2. Calculer view.calculateExtent(map.getSize()), puis normaliser cette emprise
   en currentViewExtent dans le référentiel commun.
3. Préparer les couvertures seulement si les données du catalogue ont changé.
4. Lire selectedLayersId dans la collection de couches de la carte.
   Calculer nextAllowedLayersId avec collectAllowedLayersId(
       catalogLayers, currentViewExtent, coveragesByLayerId, selectedLayersId
   ).
   Calculer aussi nextSelectedOutsideExtentLayersId pour le grisé.
5. Si les deux ensembles mémorisés correspondent aux deux nouveaux ensembles :
   ne pas rafraîchir les lignes du catalogue.
6. Sinon, déduire layersIdToHide : tous les identifiants de catalogLayers
   absents de nextAllowedLayersId.
7. Appliquer layersIdToHide et nextSelectedOutsideExtentLayersId avec
   l'adaptateur externe décrit en 7.2,
   puis actualiser les sections et compteurs en conservant la recherche.
8. Seulement après application réussie, mémoriser nextAllowedLayersId
   dans allowedLayersId, mémoriser l'ensemble à griser et annoncer le résultat utile.
```

Une erreur de calcul ou d'adaptation est signalée par le logger et la zone de
statut ; le contrôle retire sa contribution et invalide le résultat mémorisé.
Il n'annonce pas une actualisation réussie si le rendu n'a pas pu être appliqué.

Les insertions différées et les changements de recherche constituent un autre
déclencheur de **rendu**, même si `allowedLayersId` n'a pas changé : l'adaptateur
réapplique le résultat courant aux nouvelles représentations et recalcule les
compteurs. La comparaison d'ensembles ne doit donc pas empêcher cette opération.

À la désactivation, l'extension retire son masquage, son grisé et ses indications,
remet `allowedLayersId` à `null`, vide `selectedOutsideExtentLayersId` et libère
les abonnements de carte. La suspension ou une erreur invalide aussi ces deux
résultats. Une réactivation
recalcule immédiatement les couches autorisées à partir de la vue actuelle.
Aucun appel réseau n'est nécessaire.

### 7.6. État du contrôle et interface

L'implémentation regroupe la disponibilité et le résultat du filtre dans un
état unique, `_status`, distinct de l'état demandé (`_requestedActive`) :

| État | Signification |
|---|---|
| `detached` | Contrôle hors carte. |
| `incompatible` | Mode ou structure du catalogue non pris en charge. |
| `mismatch` | Catalogue associé à une autre carte. |
| `waiting` | Données du catalogue pas encore chargées. |
| `inactive` | Catalogue exploitable, filtre non demandé. |
| `suspended` | Filtre demandé, vue de la carte inexploitable. |
| `applied` | Filtre appliqué à la vue courante. |
| `error` | Erreur inattendue : aucune couche n'est filtrée. |

Toute actualisation passe par `_refreshAllowedLayersId()`, qui établit cet état,
applique ou retire la contribution, puis l'enregistre avec `_setStatus()`.
L'interface est déduite de l'état en un seul endroit (`_updateInterface()`) :

- le toggle reflète l'état demandé, sauf en mode incompatible où il est décoché
  et désactivé ;
- les écouteurs de carte ne sont présents que si le filtre est demandé et que le
  mode est compatible ;
- la zone de statut annonce l'état ou le résultat, sans répéter un message identique.

## 8. Organisation des fichiers

```text
src/packages/
    Controls/CatalogExtentFilter/
        CatalogExtentFilter.js
        CatalogExtentFilterDOM.js
        coverage.js
    CSS/Controls/CatalogExtentFilter/
        GPFcatalogExtentFilter.css
        DSFRcatalogExtentFilterStyle.css
test/unit/packages/
    Controls/CatalogExtentFilter/
        CatalogExtentFilter.test.mjs
        coverage.test.mjs
```

Les détails de normalisation restent d'abord privés à l'extension, alignés autant
que possible sur CatalogPreview. La mutualisation dans une classe utilitaire
sans DOM sous `Utils` est prévue après fusion des deux PRs sur `main`, selon 6.3.1.
La classe géographique ne va pas dans `UI`, dont les modules ne dépendent pas
d'OpenLayers.

Intégrations :

- export public dans [src/index.js](../src/index.js) ;
- distribution modules dans
  [modules.webpack.config.js](../build/webpack/modules.webpack.config.js) ;
- distribution contrôle dans
  [controls.webpack.config.js](../build/webpack/controls.webpack.config.js) ;
- exposition bundle cohérente avec les conventions du projet ;
- styles du contrôle et déclaration des thèmes dans
  [extend.themes.webpack.js](../build/webpack/extend.themes.webpack.js) ;
- documentation JSDoc des options, méthodes, événements et contrats ;
- exemple DSFR dans [samples-src](../samples-src) ; le thème Classic sera
  implémenté ultérieurement.

## 9. Stratégie de validation

| Domaine | Cas ciblés |
|---|---|
| Géographie | Intersection totale, partielle, bordure, absence d'intersection, bbox TMS en EPSG:3857 et autres services en EPSG:4326 sans CRS explicite, CRS manquant pour TMS ou incompatible, coordonnées invalides, bbox traversant l'antiméridien refusée. |
| Alignement CatalogPreview | Formats de bbox et conventions de bordure compatibles ; intersection partielle sans centre de vue dans la couverture ; différences de CRS, de normalisation et de décision sur couverture inconnue documentées. |
| Composition | Recherche puis activation ; activation puis recherche ; réinitialisation indépendante ; ensemble vide ; ordre de pertinence existant conservé. |
| Rendu | Résultats identiques dans `none` et `on-demand` ; ouverture tardive d'une section ; compteurs et message vide ; `clusterize` refusé explicitement sans modification du catalogue ni événement de disponibilité. |
| Sélection | Couche sélectionnée hors emprise maintenue, grisée et décochable ; désélection suivie du masquage ; retour dans l'emprise retirant le grisé sans changer les identifiants autorisés ; sélection initiale et retrait externe ; copies cohérentes dans les deux modes pris en charge ; aucune émission d'ajout ou de retrait due au filtrage. |
| Cycle de vie | Activation avant ajout et avant chargement ; branchement tardif ; catalogue vide ; erreur de construction ; événement de disponibilité propre à l'extension et catégories tardives ; carte sans taille ; changement de vue ; détachement/rattachement ; destruction répétée sans fuite. |
| Interface | Clavier, label associé, état synchronisé, focus conservé, annonces sans répétition inutile, thème DSFR. |
| Mesure d'utilisation | Callback absente ; activation et désactivation par le toggle et par l'API avec leur `trigger` ; appel sans changement ; état initial, déplacement, suspension et rattachement sans événement de mesure ; exception de callback signalée sans interrompre le contrôle. |
| Performance | Aucune requête au déplacement ; cache réutilisé ; absence de rafraîchissement du rendu lorsque les ensembles autorisé et grisé restent tous deux identiques. |

Pour le suivi des déplacements, vérifier notamment : passage d'une vue A à une
vue B avec changement des couches autorisées ; déplacement sans changement de
cet ensemble ; déplacement pendant la désactivation puis réactivation ; zoom
programmatique ; insertion différée après un résultat inchangé ; absence
d'abonnements dupliqués après détachement et rattachement.

Les tests unitaires suivent l'arborescence des sources. Les vérifications
visuelles et les annonces de lecteur d'écran complètent les assertions DOM.

Pour la validation, utiliser les commandes existantes :
`npm run test:unit`, `npm run eslint`, `npm run build` et, pour l'API publique,
`npm run generate-types` et `npm run generate-tsdoc`.

## 10. Synthèse

La solution est un contrôle `CatalogExtentFilter` autonome, associé au
catalogue comme `CatalogPreview`, sans hook dans `Catalog` : seul l'accesseur
public `getContentContainer()` y est ajouté.
Il gère lui-même l'interface, le calcul géographique et l'adaptation du rendu.

Cette indépendance du code du catalogue s'échange contre une dépendance du
contrôle à ses structures internes. La composition avec la recherche, les
compteurs et les fragments différés doit être démontrée par des tests
d'intégration pour les modes `none` et `on-demand`. Le mode `clusterize` est
signalé comme incompatible et son étude est reportée à une évolution ultérieure.

## 11. Statistiques sur la configuration d'entrée

Analyse du 12 décembre 2026 de
[`entreeCarto.json` à la révision `15533b29`](https://raw.githubusercontent.com/IGNF/geoportal-configuration/15533b29da7faeb21f1dbea2e03a67f36be69b9b/dist/entreeCarto.json).
Ces chiffres concernent les entrées du fichier brut, avant les éventuels
traitements et exclusions du catalogue. Le service est déduit de
`serviceParams.id`, comme dans le catalogue. La validité et les intersections
sont évaluées avec les règles de normalisation du filtre.

### Couches et emprises

| Service | Couches | Emprises valides | CRS déclaré |
|---|---:|---:|---|
| WMTS | 720 | 720 | Absent : EPSG:4326 par défaut |
| WMS | 513 | 513 | Absent : EPSG:4326 par défaut |
| TMS | 31 | 31 | EPSG:3857 |
| **Total** | **1 264** | **1 264** | |

- Aucune couverture n'est absente ou invalide selon les règles actuelles.
- Les configurations comportent **576 emprises distinctes**, en comparant
  les quatre coordonnées et le CRS avant transformation.
- Aucune emprise géographique déclarée ne franchit l'antiméridien.
- **349 couches** déclarent `globalConstraint.noConstraint: true` :
  315 WMTS, 24 WMS et 10 TMS. Cette propriété n'est pas prise en compte par
  le filtre d'emprise, qui utilise leur bbox ; dans les couches WMS et WMTS,
  elle désactive les contraintes d'affichage associées.

### Emprises mondiales et quasi mondiales

La notion de couverture mondiale dépend du seuil retenu. Après normalisation
en EPSG:4326 :

| Définition du rectangle englobant | Nombre de couches |
|---|---:|
| Monde entier strict : `[-180, -90, 180, 90]` | **0** |
| Quasi mondial : au moins 359° de longitude et latitudes couvrant au minimum `[-85, 85]` | **69** : 15 WMTS, 54 WMS |
| Au moins 359° de longitude, sans condition sur la latitude | **127** : 65 WMTS, 59 WMS, 3 TMS |

Parmi ces dernières, **124** emprises sont déclarées directement en coordonnées
géographiques et **3** sont des emprises TMS transformées. Les 69 quasi mondiales
sont incluses dans les 127, pas à ajouter à celles-ci. Par exemple, 51 couches
WMS ont l'emprise `[-180, -89.9, 180, 89.9]` : elles sont quasi mondiales, mais
ne couvrent pas les pôles au sens strict.

### Exemples de vues

Nombre de couches dont l'emprise normalisée intersecte les rectangles
géographiques suivants, sans recherche, catégorie ou exception liée à une
couche sélectionnée :

| Vue approximative `[ouest, sud, est, nord]` | Couches retenues |
|---|---:|
| Paris `[2, 48, 3, 49]` | 945 |
| La Réunion `[55, -22, 56, -20]` | 604 |
| Atlantique `[-40, 0, -39, 1]` | 593 |

Ces nombres illustrent uniquement des intersections de rectangles englobants.
Une bbox peut englober plusieurs territoires éloignés et leurs espaces
intermédiaires : une intersection ne garantit pas la présence effective de
données dans la vue, ni une couverture mondiale réelle.
