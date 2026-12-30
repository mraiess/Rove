# Rove · Revue de l’interface et des parcours

Revue du 30 décembre 2026 sur la version locale avec des données fictives. La langue initiale est le français et le thème initial est clair. Le sélecteur **FR / EN** et le bouton lune ou soleil sont accessibles avant et après connexion. Le navigateur mémorise les choix pendant un an. Le locataire et l’agence peuvent utiliser des langues différentes.

## Ajout de véhicule avec photo

Les images des voitures de démonstration avaient masqué un manque dans le parcours d’une agence vide. Le [formulaire commun](components/vehicle-photo.tsx) permet au propriétaire de choisir une photo pendant la création ou de la gérer ensuite dans la fiche. La photo est facultative. L’équipe voit l’image privée. Le site public et le devis du locataire utilisent uniquement la copie sélectionnée et publiée dans la vitrine.

| Étape | Capture et point à vérifier |
| --- | --- |
| Création | [Aperçu avant enregistrement](docs/review/ajout-vehicule.png) avec choix du fichier, accès à l’appareil photo et contrôle du format |
| Recherche | [Résultat par plaque](docs/review/flotte-photo.png) avec photo, catégorie et disponibilité |
| Fiche | [Détail du véhicule](docs/review/fiche-vehicule.png) avec image complète, réservation et entretien |
| Modification | [Remplacement ou retrait](docs/review/modifier-photo.png) avec validation explicite |

Les [scénarios de création](tests/vehicle-photos.spec.ts) utilisent de nouveaux comptes fictifs. Ils vérifient aussi le refus d’une image illisible, la conservation de la saisie après une plaque en double, une réponse perdue après enregistrement, le rechargement et la séparation entre la photo interne et sa copie publiée. Les captures utilisent le visuel existant du véhicule de démonstration comme fichier d’essai.

## Défauts observés et corrections

| Priorité | Observation | Correction et contrôle |
| --- | --- | --- |
| Haute | Le formulaire proposait uniquement modèle, plaque et catégorie. | La création avec photo est atomique. Une erreur de décodage annule la création. Une nouvelle tentative avec le même formulaire récupère le résultat. |
| Haute | Le jour choisi dans le planning pouvait changer en passant de la semaine à la journée. | Le sélecteur, la recherche et la nouvelle réservation utilisent le jour choisi. Le passage du 31 janvier de la semaine à la journée fait partie des tests. |
| Moyenne | Un filtre actif pouvait cacher le véhicule venant d’être ajouté. Deux libellés de catégorie identiques pouvaient désigner des groupes différents. | Les filtres se réinitialisent après l’ajout. Les catégories standards en français et en anglais partagent une clé de filtre. Les textes personnalisés sont conservés. |
| Moyenne | À 375 px, la liste cachait les miniatures. Sur téléphone, le libellé « Toutes les catégories » pouvait être coupé. | La photo reste visible dès 320 px et les deux listes de choix occupent chacune leur ligne jusqu’à 440 px. |
| Haute | À 390 px, la création de réservation recouvrait le titre français du planning. Sur un petit téléphone, les derniers onglets étaient hors champ. | [En-tête mobile](app/appearance.css), lignes 365 à 449. Le bouton dispose de sa propre ligne et les six destinations restent accessibles. [Le scénario mobile](tests/appearance.spec.ts) compare les positions réelles du bouton et du titre. |
| Haute | En mode nuit, le contraste de certains compteurs tombait à 1,65 pour 1. | [Surfaces partagées](app/desk.css), ligne 3 et [palette](app/appearance.css), lignes 1 à 64. Les fonds d’état, compteurs, champs, alertes et graphiques suivent désormais le thème. Les photos d’inspection restent inchangées. |
| Haute | Les filtres et les montants pouvaient prêter à confusion lors du passage d’une langue à l’autre. | Les valeurs envoyées au serveur restent indépendantes des textes affichés. Le test change de langue après sélection de la boîte automatique et durant la lecture d’un devis de 1 080,25 MAD. Le montant, les conditions et le véhicule doivent rester les mêmes. |
| Moyenne | Le nom accessible du changement de langue omettait le texte visible FR ou EN. | [Commande de langue](components/appearance.tsx), ligne 54. Son nom indique la langue visible et la langue cible. Le thème expose son état aux aides techniques. |
| Moyenne | Plusieurs libellés de graphiques, erreurs, raccourcis photo et champs de prix restaient en anglais. | Les [messages](lib/i18n.ts) couvrent aussi les erreurs de conflit et les numéros de ligne des imports. Les [angles de prise de vue](components/inspection.tsx), ligne 590, suivent la langue de l’interface. |
| Moyenne | La recherche du planning dépendait d’une prise de focus automatique au montage. | [Recherche](components/calendar.tsx), lignes 127 à 130. Le champ reçoit le focus à l’ouverture de la recherche demandée par l’utilisateur. |

## Parcours examinés

| Zone | Vérifications |
| --- | --- |
| Accueil, connexion, inscription, récupération | Présentation sans session, navigation, connexion après déconnexion, code à usage unique, saisie conservée pendant le changement de langue |
| Vitrine, catalogue et éditeur | Démo fictive, filtres, dates invalides, message à transmettre, aperçu, brouillon privé, publication et retrait du catalogue et des photos |
| Vue d’ensemble et planning | Navigation au clavier, courbes et tableaux, disponibilités, échéances, occupation, affectations, créneaux de nettoyage et accès aux fiches |
| Réservations et flotte | Options, devis comparables, chevauchements, nouvelle réservation à partir d’une location terminée, prolongation, remplacement de voiture et validation du retour |
| Inspection et photos | Relevés, quatre vues extérieures, fichiers interrompus, reprise du brouillon, suppression locale, comparaison et accès du locataire |
| Cautions et caisse | Encaissements, corrections, décision du propriétaire, restitution, soldes par devise, registre journalier et export CSV |
| Équipe et paramètres | Invitation, accès employé, retrait d’accès, affectation, activité, import et export |
| Dossier locataire | Lien et code, comparaison des offres, acceptation, modification d’horaire, messages, calendrier privé et verrouillage sur appareil partagé |

## Résultats fonctionnels

Les contrôles de code, de types et de compilation ont réussi le 30 décembre 2026. Les 32 tests Vitest ont réussi. Lors du premier passage, un onglet Chromium s’est fermé pendant le chargement de l’accueil. J’ai relancé tous les scénarios séparément du contrôle de mise en page. Les 30 scénarios ont réussi lors de ce dernier passage, y compris les quatre nouveaux scénarios de gestion des photos de flotte.

| Parcours vérifié | Scénarios réussis |
| --- | ---: |
| [Préférences, devis bilingue et navigation](tests/appearance.spec.ts) | 3 |
| [Gestion de l’agence et dossier locataire](tests/desk.spec.ts) | 20 |
| [Création, accès, modification et publication de la photo](tests/vehicle-photos.spec.ts) | 4 |
| [Vitrines et inscription](tests/vitrines.spec.ts) | 3 |

Le test sous HTTPS local a vérifié la désactivation de la démo, la session du propriétaire, le départ guidé, les aperçus privés, la révocation du lien et la déconnexion. Après restauration de deux agences fictives, les réservations, les véhicules, les écritures de caisse, les inspections, la photo de flotte et sa miniature ont été retrouvés. Le test a comparé les fichiers avant et après restauration, puis vérifié le refus d’accès à l’image par l’autre agence.

## Méthode et limites

- Le [contrôle de mise en page](scripts/review-layout.mjs) ouvre 17 vues dans 12 dimensions de fenêtre, en français et en anglais, en mode clair et nuit. Les 816 combinaisons ont passé ce contrôle. Il signale les erreurs JavaScript et les débordements non prévus. Les zones de défilement internes du planning sont intentionnelles.
- Quinze fenêtres de travail ont aussi été ouvertes à 320, 390 et 1 300 px, dont les paramètres, les paiements, le retour, la prolongation et les invitations. Ces 45 vérifications de largeur ont permis de repérer des libellés d’angles en anglais, désormais traduits. Aucun débordement de ces fenêtres n’a été détecté.
- La revue statique 21st a analysé 37 fichiers dans `app` et `components`. Elle ne signale plus d’erreur ou d’avertissement. Elle conserve 137 suggestions concernant des valeurs de couleur, y compris celles de la palette centrale. Les tests axe sur les écrans et fenêtres sélectionnés complètent les parcours au clavier.
- Les titres des onglets suivent la langue choisie, même après rechargement. Les documents, conditions, messages libres et noms saisis par les utilisateurs demeurent dans leur langue d’origine. Les sélecteurs natifs et permissions de caméra dépendent du navigateur et du système.
- Les tests utilisent Chromium et des fichiers fictifs. La prise de vue physique sur iOS et Android, les lecteurs d’écran réels, les imprimantes, les autres navigateurs et une journée de location en agence restent à valider. Aucun envoi externe ni déploiement public.
