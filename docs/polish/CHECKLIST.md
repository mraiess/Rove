# Rove · Revue de bout en bout

Point de départ `6a21b30`. Branche locale `final-polish`. Périmètre R-01 à R-13. Les comptes, images et paiements des essais sont fictifs. Le serveur de test utilise un schéma éphémère distinct, son propre secret de session et le port 3310. Aucun changement de politique commerciale.

## Direction retenue avant les modifications

Conserver la route côtière et les deux traits du R de Rove. La signature sera un tracé de trajet ponctué d’un départ et d’une arrivée, repris sur les écrans d’accueil, les états vides et le chargement. Le planning reste prioritaire dès la connexion. La vitrine parle d’abord de gestion de location automobile. Les voyageurs voient en premier le véhicule, les dates et l’action à effectuer.

Garder DM Sans, les chiffres tabulaires pour les montants et horaires, le violet pour les actions, l’encre bleu nuit, le vert pétrole pour la disponibilité et l’ambre pour les attentes. Fonds mats, intervalles de 4, 8, 12, 16, 24 et 32 px. Limiter les déplacements à quelques pixels et les réserver aux changements d’état. Avec la réduction des animations, afficher immédiatement le contenu. Conserver le thème et les accents choisis par chaque agence.

## Inventaire

Rove aide le propriétaire d’une petite agence, ses employés et le locataire à suivre une location. Visiteur anonyme, propriétaire, employé et locataire détenteur d’un lien sont les quatre contextes d’accès. La démo locale est un propriétaire fictif. Aucun rôle d’administration interagences. Next.js App Router, React, TypeScript, PostgreSQL, sessions scellées, Argon2, Sharp, IndexedDB, Luxon et données de fuseaux horaires locales. Les formulaires n’envoient aucun paiement réel.

- [x] Lire l’inventaire des fichiers suivis, les fonctions, les appels SQL interpolés, les contrôles JSX et les commandes. Le [script](../../scripts/source-review.mjs) a parcouru 143 fichiers au départ et recensé 329 occurrences de contrôles dans les sources. Une occurrence peut générer plusieurs éléments ou n’apparaître que sous condition.
- [x] Lire les exigences, le plan, les contrats [API](../../API.md), [données](../../DATABASE.md), [rôles](../../AUTH.md) et les tests. Vérifier le dépôt, son historique et l’environnement local.
- [x] Mesurer sur Chromium local, 360, 390, 768, 1024, 1440 et 1920 px. Captures intégrales à 390 et 1440 px. Accès alternatif au planning étendu par défilement interne.

| Parcours | Pages, rôles et points de contrôle | Tests et revue |
| --- | --- | --- |
| Découverte | `/`, visiteur ou connecté. Menu, ancres, démonstration interactive, semaine, flotte, caution, FAQ, accès agence | vitrines, appearance, captures |
| Identité | `/login`, `/inscription`, `/app` sans session, `/app#invite=…`. Connexion, création, récupération, invitation, mot de passe, révocation et déconnexion | desk, vitrines, reservations |
| Pilotage | `/app#overview`. Responsable et équipe. Disponibilités, activité, alertes, affectation, graphiques, caisse, réglages, import et export propriétaire | desk, dispatch |
| Planning | `/app`. Jour, trois jours, semaine, date, recherche, filtres, réservations concurrentes, nettoyage et maintenance | desk, time, dispatch |
| Réservations | `/app#bookings`. Recherche et historique. Devis et alternatives, option, confirmation, modification, annulation, prolongation, nouvelle location et échange | desk, reservations |
| Flotte | `/app#fleet`. Premier véhicule, photo, recherche bilingue, copie publique, validation après retour, indisponibilité | vehicle-photos, desk |
| Remise et retour | Compteur, carburant, vues guidées, exception propriétaire, reprise, suppression locale et comparaison | desk, reservations |
| Cautions | `/app#deposits`. Chaque devise, avance, règlement, avoir, restitution, déduction avec validation, registre journalier et CSV | desk, reservations, dispatch |
| Équipe | `/app#team`. Propriétaire, invitation, affectation, retrait d’accès. Employé sans droits d’administration | desk, vehicle-photos |
| Publication | `/app/vitrine` propriétaire, brouillon, photos, aperçu, publication et retrait. Visiteur refusé | vitrines, vehicle-photos |
| Catalogue | `/agences/[slug]`, dont `exemple`. Filtre, tri, contact, dates, message préparé. `/agences/[slug]/photos/[id]` accessible seulement si publiée | vitrines, vehicle-photos |
| Locataire | `/trip` lien absent, code, offre, validation, modifications d’horaires, demande, reçus, photos, fichier calendrier, verrouillage | desk, appearance, vehicle-photos |
| Erreurs | Agence retirée, adresse inconnue, serveur indisponible, onglet hors ligne, nouvel essai, retour arrière | captures et vérifications ciblées |

### Serveur

Les cases désignent les familles de commandes parcourues dans le code et les tests. Le détail des observations et les limites de la couverture figurent dans le [rapport](REPORT.md).

- [x] `/api/v1/[action]` en lecture. workspace, site, photo, vehicle-photo, catalogue-image. Contrôle de session, identité, accès propriétaire et agence.
- [x] Accès et consultation. login, register, join, demo, logout, recover, account, history, trip, trip-photo.
- [x] Écritures. bookings, reschedule, transition, extend, terms, share, unshare, reply, decide, money, clearance, assign, vehicles, vehicle-photo, catalogue-image, catalogue-copy, photo, site, settings, import-preview, import, export, invite, disable, revoke-invite.
- [x] Vérifier les droits côté serveur, entrées invalides et trop longues, origine, formats d’images, requêtes paramétrées, révisions, soumissions répétées, perte de réponse et accès après révocation.
- [x] Vérifier les métadonnées publiques et privées, robots, sitemap, aperçu de partage, icône, erreurs et retour clavier.
- [x] Refaire les contrôles avec le build final. Distinguer les mesures locales, les vérifications automatisées et les essais physiques.

### Navigation publique et découverte

- [x] Contrôler les réponses de `/robots.txt`, `/sitemap.xml`, `/favicon.ico`, `/icon.svg` et `/rove-social.jpg`. Vérifier l’absence des données privées, la présence des seules vitrines publiées et leur retrait.
- [x] Ouvrir les écrans en clair et en nuit. [Comparer les captures](index.html) sur mobile et ordinateur.

## Critique des captures initiales

| Écran | Observation | Priorité |
| --- | --- | --- |
| Accueil | Le titre pourrait convenir à toute agence. Le paysage est comprimé sur mobile et la grille des véhicules pèse presque 2 Mo | Haute |
| Agence et catalogue | La photo et le tarif guident correctement. Les petits filtres et la fermeture du dialogue demandent un contrôle clavier | Moyenne |
| Connexion, inscription, code, lien absent | Beaucoup de fond vide, hiérarchie différente sur la connexion interne. Les erreurs reposent sur les messages natifs | Haute |
| Vue d’ensemble, planning | Les raccourcis sont utiles. Les cases sous une location ne laissent que 13 à 14 px accessibles. La semaine peut rester active après réduction de la fenêtre | Haute |
| Réservations, flotte, devis | Les listes sont lisibles. La navigation précédente perd l’onglet et les erreurs peuvent rester hors du champ visible dans un long dialogue | Haute |
| Cautions et équipe | Les montants ont besoin de chiffres stables. Les actions sensibles nécessitent un retour explicite | Haute |
| Éditeur et accès refusé | Barre d’enregistrement longue sur téléphone, modifications non enregistrées faciles à perdre et retour peu explicite | Haute |
| Offre et location confirmée | Statuts bien différenciés. Éviter de cacher la prochaine action pendant une requête lente | Moyenne |
| 404 et vitrine absente | 404 générique en anglais sans chemin de retour, aucune continuité visuelle | Haute |
