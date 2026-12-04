# Spécification — prévisualisation des couches du catalogue

| Champ | Valeur |
|---|---|
| Identifiant | SPEC-CAT-PRV-001 |
| Version | 0.2.0 |
| Statut | Brouillon, pour étude |
| Date | 2026-12-01 |
| Périmètre | Extension JavaScript de prévisualisation des couches, destinée à être injectée dans le widget « Catalogue » |
| Documents liés | `01-ux/maquettes-previsualisation.html` (MAQ-01, MAQ-02), `03-implementation/` (squelette testé), synthèse de la réflexion (document joint) |
| Auteur / relecteurs | À renseigner |

## Historique des versions

| Version | Date | Description |
|---|---|---|
| 0.1.0 | 2026-11-15 | Première rédaction : exigences, performances, proposition d'implémentation |
| 0.1.1 | 2026-11-15 | Squelette de code reconstitué ; tests du contrôleur JavaScript et mesures de poids |
| 0.2.0 | 2026-12-01 | Recentrage : extension JavaScript pure pour OpenLayers, injectée dans le widget Catalogue ; vignettes conservées ; légendes et gestionnaire de couches exclus |

## Table des matières

1. Introduction
2. Description générale
3. Exigences fonctionnelles
4. Exigences d'interface
5. Exigences non fonctionnelles
6. Proposition de performances
7. Architecture et intégration
8. Modèle de données
9. Gestion des erreurs
10. Instrumentation
11. Vérification et traçabilité
12. Risques, hypothèses et questions ouvertes
13. Annexes

---

## 1. Introduction

### 1.1 Objet

Ce document spécifie une fonction de **prévisualisation d'une couche avant son ajout** dans le widget « Catalogue de cartes ». La prévisualisation est une **mini-carte** qui affiche la couche, posée sur un fond neutre, lorsque l'utilisateur survole ou sélectionne une ligne du catalogue.

### 1.2 Motivation

La prévisualisation permet de voir le rendu réel d'une couche avant son ajout à la carte principale. Elle s'appuie sur OpenLayers et sur la logique de construction de couche existante afin de limiter les écarts entre l'aperçu et le rendu final.

La prévisualisation est une fonctionnalité autonome portée par les extensions OpenLayers. Le widget Catalogue ne contient pas son implémentation : il fournit le point d'intégration et injecte/branche l'extension.

La prévisualisation ne remplace, ne modifie et ne réinterprète pas les vignettes (`thumbnail`) déjà présentes dans le catalogue.

### 1.3 Périmètre

**Dans le périmètre (v1)**
- Une mini-carte affichant le rendu réel d'une couche, sur un fond neutre.
- L'ouverture de l'aperçu au survol intentionnel et au focus/à la demande sur ordinateur.
- Un mode intégré dans le détail de la ligne pour les interfaces tactiles, si le widget Catalogue expose ce conteneur.
- Le choix de la vue, les états de chargement et d'erreur, l'accessibilité, les performances et l'instrumentation.
- Une API JavaScript publique et indépendante de tout framework, publiée dans les extensions OpenLayers.
- L'intégration de l'extension dans le widget Catalogue par injection et configuration.

**Hors périmètre (v1)**
- Toute modification, suppression, remplacement ou génération des vignettes du catalogue (`thumbnail`).
- Toute notion de légende : affichage, récupération, interprétation ou mise en forme.
- Toute prévisualisation dans le gestionnaire de couches / panneau « Couches ».
- Toute implémentation spécifique à cartes.gouv.fr ou dépendance à Vue 3.
- L'aperçu temporaire sur la carte principale et la génération d'images statiques.
- Les suggestions de couches liées.

### 1.4 Définitions

| Terme | Définition |
|---|---|
| Ligne | Entrée de couche dans la liste du catalogue ; sa présentation existante, notamment sa vignette, reste inchangée. |
| Déclencheur | Interaction du widget Catalogue transmise à l'extension : survol intentionnel, focus/activation d'un contrôle d'aperçu ou ouverture du détail. |
| Bulle | Conteneur flottant de la mini-carte ouvert par un déclencheur (mode « popover »). |
| Mode intégré | Conteneur de la mini-carte dans le détail déplié d'une ligne (mode « inline »). |
| Vue courante | Centre (longitude, latitude) et dénominateur d'échelle de la carte principale. |
| Emprise | `globalConstraint.bbox` du catalogue (`left`, `bottom`, `right`, `top`), dans le CRS indiqué par `globalConstraint.crs` ou en EPSG:4326 par défaut. Elle est convertie en degrés pour le choix de vue. |
| Plage d'échelles | `minScaleDenominator` à `maxScaleDenominator` du catalogue. |
| Zone de référence | Point prédéfini (grande ville) utilisé quand la vue courante ne convient pas. |
| Fond neutre | Fond cartographique discret, sur lequel la couche prévisualisée est affichée. |
| Fabrique de couche | Fonction JavaScript fournie à l'extension pour construire une couche OpenLayers à partir d'une entrée du catalogue. |

### 1.5 Conventions rédactionnelles

Les mots **DOIT**, **NE DOIT PAS**, **DEVRAIT**, **NE DEVRAIT PAS** et **PEUT** sont à interpréter comme dans la RFC 2119. Chaque exigence porte un identifiant unique de la forme `PRV-<CATÉGORIE>-<NNN>` : FUN (fonctionnelle), UI (interface), ACC (accessibilité), PERF (performance), SEC (sécurité), OBS (instrumentation), DES (conception). Les identifiants ne sont jamais réutilisés. Les valeurs chiffrées marquées « cible » sont des objectifs à valider par mesure ; elles ne sont pas des mesures existantes.

### 1.6 Références

| Réf. | Document |
|---|---|
| [RFC2119] | Key words for use in RFCs to Indicate Requirement Levels |
| [WCAG21] | Web Content Accessibility Guidelines 2.1, niveau AA, notamment 1.4.13, 2.1.1, 2.4.7, 4.1.3 |
| [RGAA] | Référentiel général d'amélioration de l'accessibilité, version 4.x |
| [OGC-WMTS] | OGC WMTS 1.0.0 ; [OGC-WMS] OGC WMS 1.3.0 (dénominateur d'échelle, pixel de référence 0,28 mm) |
| [CAT] | Fichier de catalogue `entreeCarto.json` (champs `layers[]`, `serviceParams`, `globalConstraint`, `wmtsOptions`) |

---

## 2. Description générale

### 2.1 Contexte

Le widget Catalogue liste 1 225 couches réparties en 697 services WMTS, 488 WMS et 40 TMS vectoriels, dont 39 de type `base:true`. Le panneau Catalogue recouvre une grande partie de la carte : l'aperçu est donc rendu dans un conteneur du widget Catalogue, au moyen de la mini-carte fournie par l'extension.

### 2.2 Utilisateurs

- **Utilisateur sur ordinateur** : explore la liste à la souris ou au clavier.
- **Utilisateur sur écran tactile ou mobile** : n'a pas de survol ; utilise le mode intégré.
- **Utilisateur de technologies d'assistance** : lecteur d'écran, navigation clavier.
- **Équipe éditoriale** : peut forcer ou désactiver l'aperçu d'une couche (PRV-FUN-036, PRV-FUN-037).

### 2.3 Hypothèses et dépendances

| Id | Hypothèse ou dépendance | À confirmer |
|---|---|---|
| H1 | L'extension est écrite en JavaScript pur et s'appuie sur OpenLayers ; elle ne dépend d'aucun framework UI | Oui |
| H2 | Le widget Catalogue peut fournir à l'extension une fabrique de couche et les informations de vue nécessaires | Oui |
| H3 | Les services de tuiles (`data.geopf.fr`) sont déjà autorisés par la politique de sécurité du contenu pour la carte principale | Oui |
| H4 | Les requêtes de tuiles par `<img>` ne nécessitent pas de CORS (aucun accès aux pixels) | Oui, sur un échantillon de couches |
| H5 | Le catalogue fournit `globalConstraint.bbox` et la plage d'échelles pour toutes les couches affichées | Oui |

---

## 3. Exigences fonctionnelles

### 3.1 Déclenchement

| Id | Exigence |
|---|---|
| PRV-FUN-010 | Sur un appareil à pointeur précis, le survol d'une ligne DOIT ouvrir l'aperçu après une **intention de 350 ms** ; quitter la ligne et la bulle DOIT le fermer après **150 ms**. |
| PRV-FUN-011 | Chaque ligne DOIT porter une icône d'œil focusable, nommée « Aperçu de <titre de la couche> », qui ouvre l'aperçu **immédiatement** au focus et au clic. |
| PRV-FUN-012 | Sans survol possible (écran tactile), l'aperçu DOIT être disponible en mode intégré (PRV-FUN-040). |
| PRV-FUN-013 | Si le navigateur signale l'économie de données (`saveData`), l'aperçu au survol NE DOIT PAS s'ouvrir ; l'aperçu à la demande (icône d'œil, accordéon) reste disponible. |
| PRV-FUN-014 | Un aperçu NE DOIT PAS déclencher de requête réseau tant que l'intention n'est pas écoulée. |

### 3.2 Contenu de l'aperçu

| Id | Exigence |
|---|---|
| PRV-FUN-020 | L'aperçu DOIT afficher la couche réelle, construite par la fabrique de couche utilisée pour l'ajout (PRV-DES-021). |
| PRV-FUN-021 | La couche DOIT être posée sur un fond neutre, de sorte que les couches transparentes soient lisibles. |
| PRV-FUN-022 | L'aperçu DOIT afficher le titre de la couche et l'indication de la zone affichée (PRV-FUN-035). |
| PRV-FUN-023 | Le titre issu du catalogue DOIT être rendu comme texte, jamais comme HTML (PRV-SEC-003). |
| PRV-FUN-024 | La mini-carte DOIT être non interactive (ni défilement, ni zoom, ni contrôles) et NE DOIT PAS capter les gestes ni le défilement de la page. |
| PRV-FUN-025 | La prévisualisation NE DOIT PAS modifier les données ni le rendu de la vignette (`thumbnail`) de la ligne. |

### 3.3 Choix de la vue

L'algorithme est spécifié par la fonction pure `computePreviewView` (annexe A.2). Les échelles sont des dénominateurs au sens OGC.

| Id | Exigence |
|---|---|
| PRV-FUN-030 | Sans zone imposée dans l'emprise, si le centre de la vue courante est dans l'emprise **et** son échelle dans la plage, la mini-carte DOIT utiliser la vue courante (mode `current`). |
| PRV-FUN-031 | Sans zone imposée dans l'emprise, si le centre est dans l'emprise mais l'échelle hors plage, la mini-carte DOIT conserver le centre et ramener l'échelle à la borne la plus proche (mode `scale-clamped`). |
| PRV-FUN-032 | Si le centre est hors de l'emprise, la mini-carte DOIT utiliser la première zone de référence (annexe A.1) dont le point est dans l'emprise, à l'échelle de 1:50 000 bornée à la plage (mode `reference-zone`). |
| PRV-FUN-033 | Si aucune zone de référence n'est dans l'emprise, la mini-carte DOIT utiliser le centre de l'emprise, à la même échelle bornée (mode `bbox-center`). |
| PRV-FUN-034 | Si l'emprise est absente ou invalide, aucune vue n'est possible : l'état d'erreur `no-view` DOIT s'afficher (PRV-FUN-042). |
| PRV-FUN-035 | L'indication de zone DOIT être affichée en texte : « Vue actuelle », « Échelle adaptée à la couche », « Zone de prévisualisation définie pour la couche », « Zone de référence : <nom> », « Centre de l'emprise de la couche ». Pour les deux modes d'adaptation automatique, une phrase d'explication DOIT l'accompagner. |
| PRV-FUN-036 | Une valeur `preview.zone` de `edito.json` (centre et échelle) prévaut sur la vue courante et sur le choix automatique si son centre est dans l'emprise ; son échelle est bornée à la plage de la couche (mode `editorial`). Sinon, le choix automatique est utilisé. |
| PRV-FUN-037 | Une valeur `preview.disabled = true` de `edito.json` DOIT supprimer le déclencheur de la couche concernée. |
| PRV-FUN-038 | L'aperçu NE DOIT PAS déplacer ni modifier la carte principale. |

### 3.4 Mode intégré

| Id | Exigence |
|---|---|
| PRV-FUN-040 | Le mode intégré DOIT utiliser la même instance/API d'extension que le mode bulle, dans le conteneur fourni par le widget hôte, et charger dès l'ouverture du détail. |
| PRV-FUN-041 | Les états (chargement, prêt, erreur) et l'indication de zone DOIVENT être identiques à ceux de la bulle. |
| PRV-FUN-042 | En erreur, la zone DOIT afficher « Aperçu indisponible » ; en mode intégré, une action « Réessayer » DOIT être proposée. La zone NE DOIT jamais rester vide sans explication. |
| PRV-FUN-043 | La fermeture du détail DOIT fermer l'aperçu intégré et invalider tout chargement en cours. |

### 3.5 Cycle de vie

| Id | Exigence |
|---|---|
| PRV-FUN-050 | La touche Échap DOIT fermer l'aperçu depuis tout état. |
| PRV-FUN-051 | Un seul aperçu DOIT être actif à la fois : en ouvrir un second remplace le premier et invalide son chargement. |
| PRV-FUN-052 | La bulle DOIT rester ouverte tant que le pointeur est sur la ligne **ou** sur la bulle (PRV-ACC-003). |
| PRV-FUN-053 | Cocher la case de la couche NE DOIT PAS être bloqué ni retardé par un aperçu en cours. |
| PRV-FUN-054 | Un chargement obsolète (aperçu remplacé ou fermé) NE DOIT PAS modifier l'état affiché ni produire d'événement d'instrumentation de succès. |

### 3.6 Isolation

| Id | Exigence |
|---|---|
| PRV-FUN-060 | La mini-carte NE DOIT PAS ajouter de couche à la carte principale, à la sélection, au compteur de couches ni au permalien. |
| PRV-FUN-061 | Une couche d'aperçu NE DOIT PAS être partagée avec la carte principale : elle est construite par la fabrique pour la mini-carte seule. |

### 3.7 Critères d'acceptation (scénarios clés)

| Id | Scénario | Exigences |
|---|---|---|
| AC-01 | **Étant donné** le catalogue ouvert sur ordinateur, **quand** je survole « Courbes de niveau » pendant 350 ms, **alors** une bulle s'ouvre avec un squelette puis la carte, et la mention « Vue actuelle ». | 010, 030, 035 |
| AC-02 | **Étant donné** que je traverse la liste en moins de 350 ms par ligne, **alors** aucune requête de tuile n'est émise. | 010, 014 |
| AC-03 | **Étant donné** le focus clavier sur l'icône d'œil, **alors** l'aperçu s'ouvre immédiatement ; **quand** j'appuie sur Échap, **alors** il se ferme et le focus reste sur l'icône. | 011, 050 |
| AC-04 | **Étant donné** une couche limitée à la Guadeloupe et une vue courante sur Paris, **alors** l'aperçu est centré sur Pointe-à-Pitre à 1:50 000 et indique « Zone de référence : Pointe-à-Pitre ». | 032, 035 |
| AC-05 | **Étant donné** un écran tactile, **quand** j'ouvre l'accordéon d'une ligne, **alors** la mini-carte s'affiche dans le détail sans survol. | 012, 040 |
| AC-06 | **Étant donné** un service de tuiles indisponible, **alors** après au plus 6 s l'aperçu affiche « Aperçu indisponible » et, en mode intégré, « Réessayer ». | 042, PRV-DES-022 |
| AC-07 | **Étant donné** un aperçu en cours, **quand** je coche la couche, **alors** elle est ajoutée immédiatement et l'aperçu ne modifie ni la sélection ni le permalien avant l'ajout. | 053, 060 |
| AC-08 | **Étant donné** l'économie de données active, **alors** le survol n'ouvre rien ; l'icône d'œil fonctionne. | 013 |

---

## 4. Exigences d'interface

Les maquettes MAQ-01 (bulle) et MAQ-02 (mode intégré et états) font foi pour le comportement de prévisualisation. Elles conservent explicitement la vignette et la structure visuelle existantes du catalogue. Les couleurs du widget hôte prévalent.

| Id | Exigence |
|---|---|
| PRV-UI-010 | La vignette existante, lorsqu'elle est présente, et son emplacement DOIVENT rester inchangés. Le widget hôte ajoute un déclencheur de prévisualisation sans altérer la vignette. |
| PRV-UI-011 | Le déclencheur visuel de prévisualisation est ajouté sans déplacer, masquer ni remplacer la vignette, le titre ou les commandes existantes ; sa cible interactive mesure au moins 36 px. |
| PRV-UI-020 | La bulle mesure 300 px de large ; la mini-carte 170 px de haut. Elle s'ouvre à droite du panneau si la place le permet, sinon sous la ligne. Elle NE DOIT PAS provoquer de décalage de mise en page (PRV-PERF-031). |
| PRV-UI-021 | L'en-tête de la bulle affiche le titre et l'indication « Échap pour fermer ». |
| PRV-UI-022 | Un squelette animé remplit la zone pendant le chargement ; l'animation est supprimée sous `prefers-reduced-motion`. |
| PRV-UI-030 | En mode intégré, la mini-carte occupe toute la largeur du conteneur de prévisualisation fourni par le widget Catalogue. |
| PRV-UI-040 | Libellés (fr) : « Aperçu de <titre> », « Vue actuelle », « Échelle adaptée à la couche », « Zone de référence : <nom> », « Centre de l'emprise de la couche », « Aperçu indisponible », « Réessayer », « Échap pour fermer ». |
| PRV-UI-041 | Les explications des modes d'adaptation sont : « Aucune donnée dans la vue actuelle : l'aperçu se recentre sur une zone couverte. » et « La couche n'est pas visible à l'échelle actuelle : l'aperçu utilise l'échelle la plus proche. » |

---

## 5. Exigences non fonctionnelles

### 5.1 Accessibilité (WCAG 2.1 AA, RGAA 4.x)

| Id | Exigence | Critère |
|---|---|---|
| PRV-ACC-001 | Toutes les fonctions DOIVENT être utilisables au clavier seul ; aucun piège clavier. | WCAG 2.1.1, 2.1.2 |
| PRV-ACC-002 | Le focus DOIT être visible sur l'icône d'œil et sur « Réessayer ». | WCAG 2.4.7 |
| PRV-ACC-003 | Le contenu apparu au survol ou au focus DOIT être **fermable** (Échap), **survolable** (le pointeur peut aller sur la bulle) et **persistant** (jusqu'à fermeture ou perte du survol et du focus). | WCAG 1.4.13 |
| PRV-ACC-004 | L'icône d'œil DOIT avoir un nom accessible incluant le titre de la couche et référencer la bulle par `aria-describedby`. | WCAG 4.1.2 |
| PRV-ACC-005 | La mini-carte DOIT avoir une alternative textuelle (`role="img"` et `aria-label` : « Aperçu cartographique de la couche <titre>. <zone>. »). | WCAG 1.1.1 |
| PRV-ACC-006 | En mode intégré, l'indication de zone DOIT être dans une région `aria-live="polite"`. | WCAG 4.1.3 |
| PRV-ACC-007 | Le contraste du texte DOIT être d'au moins 4,5:1 et celui des composants d'interface d'au moins 3:1. | WCAG 1.4.3, 1.4.11 |
| PRV-ACC-008 | Les animations DOIVENT être supprimées sous `prefers-reduced-motion: reduce`. | WCAG 2.3.3 |
| PRV-ACC-009 | À 200 % de zoom et en largeur de 320 px, la bulle NE DOIT PAS être rognée : elle passe sous la ligne ou bascule en mode intégré. | WCAG 1.4.4, 1.4.10 |
| PRV-ACC-010 | L'ordre de tabulation d'une ligne est : case à cocher, icône d'œil, chevron. | WCAG 2.4.3 |

### 5.2 Sécurité et confidentialité

| Id | Exigence |
|---|---|
| PRV-SEC-001 | La fonction NE DOIT PAS exiger de nouvelle origine dans la politique de sécurité du contenu au-delà de celles déjà utilisées par la carte principale (H3). |
| PRV-SEC-002 | La fonction NE DOIT PAS déposer de cookie ni stocker d'identifiant. |
| PRV-SEC-003 | Aucun contenu issu du catalogue NE DOIT être injecté comme HTML (`v-html` interdit). |
| PRV-SEC-004 | L'instrumentation NE DOIT contenir aucune donnée personnelle (section 10). |

### 5.3 Compatibilité et maintenabilité

| Id | Exigence |
|---|---|
| PRV-DES-001 | La logique de décision (choix de vue, automate d'états, cache) DOIT être en fonctions pures, testables sans navigateur ni OpenLayers. |
| PRV-DES-002 | La fonction DEVRAIT être activable par un drapeau de configuration (`catalog.layerPreview`) pour un déploiement progressif. |
| PRV-DES-003 | Le code DOIT être compatible avec les navigateurs pris en charge par le projet et ne DOIT PAS exiger d'API sans repli (la détection `saveData` est optionnelle). |

---

## 6. Proposition de performances

### 6.1 Principes

1. **Rien avant l'intention.** Aucune requête ni création de carte tant que l'utilisateur n'a pas montré d'intérêt (350 ms de survol, focus, ou ouverture d'accordéon).
2. **Une seule carte, réutilisée.** Une instance OpenLayers pour tout le panneau ; on change la couche et la vue, on ne recrée pas la carte.
3. **Un petit nombre de tuiles.** La zone mesure 280 × 170 px : avec des tuiles de 256 px, elle recoupe au plus 3 × 2 = 6 tuiles par couche, soit 12 requêtes avec le fond.
4. **Le fond se partage.** À vue égale, le fond neutre est identique d'un aperçu à l'autre : le cache du navigateur le sert.
5. **Rien d'obsolète.** Chaque nouvel aperçu invalide le précédent (jeton de chargement) ; un résultat tardif est ignoré.
6. **Respect du contexte.** Pas de survol en économie de données ; pas de préchargement.

### 6.2 Budgets (cibles à valider)

| Id | Exigence |
|---|---|
| PRV-PERF-001 | Aucune requête réseau liée à l'aperçu NE DOIT être émise à l'affichage du catalogue ni pendant l'intention. |
| PRV-PERF-010 | Le code de la mini-carte DOIT être chargé à la demande (import dynamique) à la première ouverture. |
| PRV-PERF-011 | Il DOIT exister au plus une instance de carte d'aperçu par panneau. |
| PRV-PERF-012 | Le code propre à la fonction (hors OpenLayers) DEVRAIT peser **au plus 10 ko gzip**. La mesure doit être refaite sur le bundle JavaScript final des extensions OpenLayers ; les mesures du squelette antérieur ne sont pas représentatives de cette architecture. |
| PRV-PERF-020 | Un aperçu NE DOIT PAS émettre plus de **12 requêtes de tuiles** (6 couche, 6 fond) ; 1 requête pour une couche WMS non tuilée. |
| PRV-PERF-021 | Les couches construites pour la mini-carte DOIVENT être conservées dans un cache LRU de **8 entrées** ; une couche évincée est libérée (`dispose`). |
| PRV-PERF-022 | Le poids transféré par aperçu DEVRAIT rester sous **150 ko en médiane** et NE DEVRAIT PAS dépasser **400 ko** (cibles). |
| PRV-PERF-030 | Après l'intention, le rendu complet DEVRAIT survenir en **moins de 800 ms au 75e centile** et **2 s au 95e** (poste de bureau, connexion standard) ; le délai maximal est de **6 s**, puis erreur. |
| PRV-PERF-031 | Le squelette DOIT apparaître en moins de 100 ms après l'ouverture ; les dimensions du conteneur sont fixes (aucun décalage cumulatif de mise en page attribuable à l'aperçu). |
| PRV-PERF-032 | Les gestionnaires d'événements (entrée, sortie, focus) DOIVENT s'exécuter en moins de 50 ms ; la construction de la couche et de la carte est différée hors du gestionnaire. |
| PRV-PERF-040 | En économie de données ou connexion lente déclarée, l'aperçu au survol DOIT être désactivé (PRV-FUN-013). |
| PRV-PERF-041 | Aucun préchargement des aperçus voisins NE DOIT être effectué. |
| PRV-PERF-050 | Chaque aperçu DEVRAIT poser les repères `prv:open` et `prv:ready` (Performance API) et exposer sa durée via le callback d'événement. |
| PRV-PERF-060 | Aucune fuite mémoire : après 100 ouvertures et fermetures, la mémoire JavaScript NE DOIT PAS croître de plus de 10 %. La carte et ses ressources sont libérées lors de `dispose()`. |

### 6.3 Compromis assumés

- **Le délai d'intention coûte 350 ms** de latence perçue, contre des rafales de requêtes évitées quand on parcourt la liste.
- **Le cache de 8 couches** consomme de la mémoire, en échange d'une réouverture instantanée des couches récentes.
- **Pas de détection de tuile vide** : lire les pixels exigerait le CORS (H4). Le repli par zone de référence réduit le risque d'une zone sans données.
- **Les annulations de requêtes en vol** ne sont pas garanties par OpenLayers ; le jeton de chargement ignore le résultat, mais le navigateur peut terminer les téléchargements. Une fonction de chargement de tuile personnalisée pourrait les interrompre, au prix d'un code supplémentaire.

### 6.4 Plan de mesure

| Mesure | Outil | Seuil |
|---|---|---|
| Nombre de requêtes et poids par aperçu | Playwright (interception réseau) sur 20 couches (WMTS, WMS, `base:true`, outre-mer) | PRV-PERF-020, 022 |
| Délai de rendu | Repères Performance API, collectés par l'adaptateur de télémétrie de l'hôte | PRV-PERF-030 |
| Décalage de mise en page | Lighthouse et Web Vitals sur le catalogue | PRV-PERF-031 |
| Réactivité | Profil de performance, scénario de traversée rapide de la liste | PRV-PERF-032 |
| Mémoire | 100 ouvertures consécutives, instantanés du tas | PRV-PERF-060 |
| Poids du code | Analyse du bundle | PRV-PERF-012 |

---

## 7. Architecture et intégration

### 7.1 Principe d'architecture

La fonctionnalité est développée dans le dépôt des extensions OpenLayers, en **JavaScript pur**. Elle ne contient aucun intégration UI du widget hôte, contrôleur JavaScript, code spécifique à cartes.gouv.fr ni dépendance à un framework de présentation.

Le widget Catalogue est un consommateur de l'extension. Il conserve la responsabilité de son interface (lignes, vignettes, accordéons, déclencheurs et conteneurs) et injecte l'extension en lui fournissant les dépendances nécessaires.

```mermaid
flowchart LR
  subgraph OpenLayersExtensions["Extensions OpenLayers — JavaScript pur"]
    API["LayerPreview API"]
    Controller["Contrôleur : événements, délais, états"]
    View["Choix de vue"]
    PreviewMap["Mini-carte OpenLayers isolée"]
    Cache["Cache des couches"]
    API --> Controller
    Controller --> View
    Controller --> PreviewMap
    Controller --> Cache
  end
  subgraph Catalogue["Widget Catalogue — hôte UI"]
    Rows["Lignes du catalogue"]
    Trigger["Survol / focus / activation"]
    Host["Conteneur injecté"]
    Rows --> Trigger
    Trigger --> Host
  end
  Host --> API
  API --> Factory["Fabrique de couche fournie par l'hôte"]
  API --> Context["Vue courante et données catalogue fournies par l'hôte"]
```

### 7.2 Responsabilités

| Élément | Responsabilité |
|---|---|
| Extension OpenLayers | Créer et piloter la mini-carte, gérer le cycle de vie, les états, les délais, le cache, le choix de vue et les erreurs |
| Widget Catalogue | Déclencher l'ouverture/fermeture, fournir le conteneur DOM, le contexte de vue, les données de couche et les fonctions d'adaptation |
| Fabrique de couche | Construire une couche OpenLayers compatible avec une carte indépendante |
| Carte principale | Fournir une photographie de son état de vue ; elle n'est jamais modifiée par la prévisualisation |

### 7.3 Contrat d'API JavaScript proposé

L'API est indépendante du DOM du Catalogue et ne connaît ni ses composants ni son framework. Les noms ci-dessous constituent une proposition de contrat à valider avec les conventions du dépôt.

```js
import { createLayerPreview } from '@ignf/geopf-extensions-openlayers';

const preview = createLayerPreview({
  target: previewElement,
  createLayer: (layerEntry) => layerFactory.create(layerEntry),
  createBasemap: () => layerFactory.neutralBasemap(),
  getCurrentView: () => map.getView(),
  resolveLayer: (layerId) => catalog.getLayer(layerId),
  onEvent: (event) => analytics.track(event),
});

// À l'ouverture d'un aperçu
preview.open(layerId, { trigger: 'pointer' });

// À la fermeture
preview.close();

// À la destruction du widget ou du panneau
preview.dispose();
```

Principes du contrat :
- `createLayerPreview(options)` retourne une instance isolée et pilotable.
- `target` est un élément DOM fourni par le widget hôte ; l'extension ne crée ni ne positionne les lignes du catalogue.
- `createLayer` et `createBasemap` sont des points d'injection ; l'extension ne duplique pas la logique métier de création des couches.
- `getCurrentView` fournit les coordonnées et l'échelle de la vue principale sous une forme documentée et indépendante de son instance OpenLayers.
- `resolveLayer` permet de résoudre un identifiant vers l'entrée de catalogue ; l'extension ne charge ni ne possède le catalogue.
- `open`, `close`, `dispose` contrôlent explicitement le cycle de vie.
- Les événements de sortie sont émis via un callback générique ; aucun couplage direct à Matomo n'est imposé.
- L'extension ne doit pas prendre possession du DOM extérieur à `target`.

### 7.4 Cycle de vie et isolation

1. Le widget Catalogue instancie l'extension lorsqu'il initialise la zone de prévisualisation.
2. Aucun objet carte, couche ou appel réseau n'est créé avant une demande d'ouverture.
3. Le widget transmet l'identifiant de couche et le type de déclencheur.
4. L'extension résout l'entrée, choisit la vue, crée/réutilise la mini-carte et affiche la couche.
5. Le widget peut fermer l'aperçu à la sortie du pointeur, à la perte de focus, à Échap ou à la fermeture du détail.
6. À la destruction du panneau, le widget appelle `dispose()` ; les écouteurs, minuteries, couches et ressources doivent être libérés.

L'extension peut gérer une instance de mini-carte par instance de `createLayerPreview`. Elle ne doit jamais ajouter la couche d'aperçu à la carte principale, à la sélection, au compteur de couches ou au permalien.

### 7.5 Gestion des interactions par l'hôte

L'extension expose des opérations explicites (`open`, `close`) ; le widget hôte choisit comment les relier à son interface :
- ordinateur : survol intentionnel d'une ligne, focus ou activation du contrôle d'aperçu ;
- tactile : ouverture à la demande depuis le détail de la ligne ;
- clavier : ouverture au focus/à l'activation, fermeture par Échap, restitution du focus gérée par le widget hôte.

Les délais d'intention et de fermeture peuvent être gérés par l'extension si cela permet de garantir un comportement identique pour tous les hôtes. Dans ce cas, ils sont configurables et documentés. Le widget reste responsable du placement de la bulle et du choix du conteneur intégré.

### 7.6 Organisation de code indicative dans les extensions OpenLayers

```text
src/
  packages/
    Controls/                 # Ne pas y placer cette fonctionnalité : ce n'est pas un contrôle cartographique
    Utils/
    LayerPreview/             # ou Preview/ selon la convention retenue
      index.js                # API publique createLayerPreview
      LayerPreview.js         # orchestration et cycle de vie
      PreviewMap.js           # instance OpenLayers isolée
      computePreviewView.js   # choix de vue, fonctions pures
      previewMachine.js       # automate d'états, fonction pure
      LruCache.js             # cache des couches
      zones.js                # zones de référence
      constants.js
      *.test.js
```

Le nom et le chemin définitifs du package doivent respecter l'organisation réelle du dépôt. La fonctionnalité est une extension injectable, pas un `Control` OpenLayers au sens d'un contrôle cartographique intégré à la carte principale.

### 7.7 Déploiement et estimation

| Phase | Contenu | Estimation indicative |
|---|---|---|
| 1 | Isoler et publier l'API JavaScript, valider les points d'injection | 1 à 2 jours |
| 2 | Mini-carte OpenLayers, fond neutre, sélection de vue et cycle de vie | 2 à 3 jours |
| 3 | Déclencheurs, bulle et mode intégré dans le widget hôte | 2 jours |
| 4 | Tests unitaires, tests navigateur, accessibilité et compatibilité des services | 3 jours |
| 5 | Mesures de performance, documentation et intégration finale | 1 à 2 jours |

Estimations indicatives à réviser après examen des fabriques de couches et conventions du dépôt OpenLayers. Aucune estimation ne couvre une modification de cartes.gouv.fr en Vue 3.

## 8. Modèle de données

### 8.1 Champs du catalogue utilisés

| Champ | Usage |
|---|---|
| `name`, `title` | Identification et affichage |
| `hidden` | Les couches cachées n'ont pas de déclencheur |
| `globalConstraint.bbox`, `globalConstraint.crs` | Emprise dans le CRS indiqué, ou en EPSG:4326 par défaut, convertie en degrés (PRV-FUN-030 à 034) |
| `globalConstraint.minScaleDenominator`, `maxScaleDenominator` | Plage d'échelles |
| `serviceParams.id` | Type de service (WMTS, WMS, TMS) ; la fabrique de couche en dépend |
| `thumbnail` | Donnée de vignette existante ; lecture seule pour cette fonctionnalité, aucun traitement spécifique |

### 8.2 Extension de `edito.json` (optionnelle)

```json
{
  "layers": {
    "BDTOPO_V3:batiment$GEOPORTAIL:OGC:WFS": {
      "preview": {
        "zone": { "center": [6.1, 45.2], "scaleDenominator": 50000 },
        "disabled": false
      }
    }
  }
}
```

| Clé | Type | Sens |
|---|---|---|
| `preview.zone.center` | `[lon, lat]` | Centre imposé, en degrés EPSG:4326, s'il est dans l'emprise (PRV-FUN-036) |
| `preview.zone.scaleDenominator` | nombre | Échelle forcée, bornée à la plage de la couche |
| `preview.disabled` | booléen | Si `true`, désactive l'aperçu au survol, au clavier et dans le détail ; `false` ou absent laisse l'aperçu actif (PRV-FUN-037) |

La clé de couche doit correspondre à celle du catalogue. Une désactivation s'applique même
si `preview.zone` est renseigné ; les autres couches restent prévisualisables.

---

## 9. Gestion des erreurs

| Code | Cause | Comportement |
|---|---|---|
| `no-view` | Emprise absente ou invalide | Erreur affichée ; événement `error` |
| `invalid-preview` | Centre ou échelle de la zone imposée invalide | Erreur affichée ; événement `error` |
| `preview-outside-bbox` | Centre imposé hors de l'emprise | Choix automatique ; événement `warning` |
| `unknown-layer` | Clé introuvable dans le catalogue | Erreur affichée ; journalisation |
| `layer-factory` | La fabrique lève une exception | Erreur affichée ; aucune propagation |
| `no-host` | Conteneur de carte absent au rendu | Erreur affichée |
| `load` | Requêtes échouées sans succès, ou délai de 6 s | Erreur affichée ; « Réessayer » en mode intégré |

Aucune erreur d'aperçu NE DOIT empêcher d'ajouter la couche ni perturber la carte principale.

---

## 10. Instrumentation

| Id | Exigence |
|---|---|
| PRV-OBS-001 | L'extension DOIT émettre des événements structurés `open`, `ready`, `error` et `add` via son callback public. L'hôte PEUT les transmettre à Matomo ou à un autre outil. |
| PRV-OBS-002 | Verbes : `open` (aperçu ouvert), `ready` (rendu terminé), `error` (échec), `add` (couche ajoutée dans les 10 s suivant un aperçu). Déclencheurs : `pointer`, `focus`, `inline`. |
| PRV-OBS-003 | Les événements `ready` et `error` DOIVENT porter la durée en millisecondes comme valeur. |
| PRV-OBS-004 | Aucune donnée personnelle NE DOIT être transmise (PRV-SEC-004). |

Ce contrat est indépendant de l'outil de mesure choisi par l'hôte. Les indicateurs recommandés sont le taux `add` / `open` par déclencheur, la part d'erreurs et la durée au 75e centile.

---

## 11. Vérification et traçabilité

Méthodes : **T** test automatisé, **D** démonstration, **I** inspection, **A** analyse.

| Exigences | Méthode | Vérification |
|---|---|---|
| PRV-FUN-030 à 034 | T | `test/unit/computePreviewView.test.mjs` (existant, 9 tests) |
| PRV-DES-010, 011 ; PRV-FUN-050, 051 | T | `test/machine-lru.test.ts` (existant, 7 tests) |
| PRV-PERF-021 | T | Test du cache LRU (existant) |
| PRV-DES-023 | T | Test d'aller-retour résolution/échelle (existant) |
| PRV-FUN-010, 011, 012, 013, 014, 034, 042, 050, 051, 052 ; PRV-PERF-030 (erreur au délai) ; PRV-OBS-002 (`add`) | T | `test/useLayerPreview.test.ts` (nouveau, 11 tests, minuteries simulées) |
| PRV-PERF-001 | T | À écrire : bout en bout avec comptage des requêtes |
| PRV-ACC-001 à 004 | T, D | À écrire : bout en bout clavier ; axe-core ; essai avec lecteur d'écran |
| PRV-FUN-012, 040 à 043 | T | À écrire : bout en bout en émulation tactile |
| PRV-PERF-020, 022, 030, 031, 032, 060 | A, T | Plan de mesure (6.4) |
| PRV-PERF-012 | A | Analyse du bundle |
| PRV-SEC-001 à 003 | I | Revue de code et de la politique de sécurité du contenu |
| PRV-UI-010 à 041 | I, D | Comparaison aux maquettes MAQ-01 et MAQ-02 |
| PRV-OBS-001 à 004 | T | À écrire : test des événements structurés émis par l'extension |

Les tests de logique pure et d'intégration navigateur sont à réaliser dans le dépôt des extensions OpenLayers. Les tests d'intégration de l'interface et des déclencheurs relèvent du widget hôte.

---

## 12. Risques, hypothèses et questions ouvertes

### 12.1 Risques

| Id | Risque | Gravité | Parade |
|---|---|---|---|
| R1 | La fabrique de couche dépend de la carte principale (gestionnaires, état partagé) et ne se prête pas à une carte isolée | Haute | Définir un adaptateur injectable et vérifier que la couche peut être construite indépendamment |
| R2 | Rafales de requêtes en parcourant la liste, charge sur les services de tuiles | Moyenne | Intention de 350 ms, un seul aperçu, cache ; mesurer avec les exploitants des services |
| R3 | Aperçu vide pour une couche très ponctuelle | Moyenne | Zones de référence, `preview.zone` éditorial, vérification sur un échantillon |
| R4 | Couches vectorielles stylées (TMS) : chargement du style avant affichage | Moyenne | Traiter après la v1, ou désactiver via `preview.disabled` |
| R5 | Le survol reste invisible pour qui ne le tente pas | Faible | Le widget hôte rend un déclencheur accessible et explicite |
| R6 | Écarts de rendu entre la mini-carte et la carte principale (fond, projection) | Faible | Même fabrique, vérification visuelle sur 20 couches |

### 12.2 Hypothèses non vérifiées

Le squelette n'a pas été exécuté contre les vrais services de tuiles ni dans un navigateur. Les hypothèses H1 à H5 (section 2.3), les cibles de performance (section 6.2) et le comportement du rendu pour les couches WMS et TMS restent à valider.

### 12.3 Questions ouvertes

| Id | Question |
|---|---|
| Q1 | Fond neutre : le Plan IGN passé en niveaux de gris par style CSS, ou une couche dédiée ? |
| Q2 | ~~Valeurs réelles de `thematic` pour établir la correspondance des icônes (annexe A.3)~~ |
| Q3 | Les services de tuiles imposent-ils des quotas ou des limites de débit à prendre en compte ? |
| Q4 | Souhaite-t-on, en v1, un lien « Voir en grand » vers un aperçu temporaire sur la carte principale ? |
| Q5 | Libellés définitifs en français et besoin d'autres langues |

### 12.4 Extensions envisagées (non normatif)

Aucune évolution liée aux légendes n'est retenue dans cette spécification. Toute évolution future devra faire l'objet d'un besoin et d'une spécification distincts.

---

## 13. Annexes

### A.1 Zones de référence (ordre de priorité)

| Ordre | Id | Nom | Longitude, latitude |
|---|---|---|---|
| 1 | paris | Paris | 2,3522 ; 48,8566 |
| 2 | lyon | Lyon | 4,8357 ; 45,7640 |
| 3 | marseille | Marseille | 5,3698 ; 43,2965 |
| 4 | bordeaux | Bordeaux | -0,5792 ; 44,8378 |
| 5 | strasbourg | Strasbourg | 7,7521 ; 48,5734 |
| 6 | brest | Brest | -4,4861 ; 48,3904 |
| 7 | grenoble | Grenoble | 5,7245 ; 45,1885 |
| 8 | fort-de-france | Fort-de-France | -61,0588 ; 14,6161 |
| 9 | pointe-a-pitre | Pointe-à-Pitre | -61,5510 ; 16,2410 |
| 10 | cayenne | Cayenne | -52,3135 ; 4,9224 |
| 11 | saint-denis | Saint-Denis (La Réunion) | 55,4504 ; -20,8789 |
| 12 | mamoudzou | Mamoudzou | 45,2279 ; -12,7871 |

Échelle de référence : 1:50 000, bornée à la plage de la couche.

### A.2 Algorithme de choix de vue (`computePreviewView`)

```
entrée : contrainte de la couche (emprise, plage d'échelles), vue courante (ou absente), zones
1. convertir l'emprise en EPSG:4326 ; si elle est invalide : retourner aucune vue    (PRV-FUN-034)
2. si le centre imposé est dans l'emprise : mode editorial, centre imposé et échelle bornée (PRV-FUN-036)
3. si la vue courante existe et son centre est dans l'emprise :
     échelle ∈ plage  : mode current, centre et échelle courants                       (PRV-FUN-030)
     sinon            : mode scale-clamped, centre courant, échelle bornée             (PRV-FUN-031)
4. échelle_ref = borner(50 000, plage)
5. si une zone a son point dans l'emprise : mode reference-zone, première zone         (PRV-FUN-032)
6. sinon : mode bbox-center, centre de l'emprise, échelle_ref                          (PRV-FUN-033)
```

Une plage d'échelles inversée dans le catalogue est tolérée (les bornes sont réordonnées).

### A.3 Présentation des vignettes

Les vignettes du catalogue sont hors responsabilité de l'extension. Elles restent affichées et gérées exclusivement par le widget Catalogue.

### A.4 Écarts avec l'esquisse initiale

L'esquisse de code présentée pendant la discussion utilisait un appel `setLayers` sur la carte, qui n'existe pas dans OpenLayers. Le squelette fourni utilise à la place `getLayers()` (collection) et a été validé par le typage strict.

### A.5 Glossaire des abréviations

| Sigle | Sens |
|---|---|
| CSP | Politique de sécurité du contenu |
| CORS | Partage de ressources entre origines |
| LRU | Moins récemment utilisé |
| WMTS, WMS, TMS | Services de tuiles et de cartes OGC et tuiles vectorielles |
| RGAA, WCAG | Référentiels d'accessibilité |
