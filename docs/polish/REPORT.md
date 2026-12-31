# Rove · Audit local du 31 décembre 2026

**Branche `final-polish`** · Base `6a21b30` · Application vérifiée `eaeb85b`

[Galerie interactive](index.html) · [Inventaire, parcours et décisions visuelles](CHECKLIST.md) · [Mesures locales](measurements.json) · [Protocole de reproduction](../../TESTING.md)

## Ce qui change pour l’agence

- **Caisse.** En français, le sélecteur pouvait afficher « Paiements de location » pendant que le graphique présentait les cautions. La valeur interne reste maintenant identique dans les deux langues. Le test contrôle le filtre et le libellé des montants.
- **Planning.** La bande disponible au-dessus des réservations passe de 13–14 à 27 px sur les captures testées. Le passage automatique entre le jour et la semaine garde la date de référence. Un choix manuel reste prioritaire. La semaine demandée explicitement peut défiler dans son propre cadre sur petit écran.
- **Navigation.** Retour, avance et actualisation rétablissent l’onglet. Aucun accès supplémentaire pour un employé qui ouvre directement l’URL de l’équipe. Les droits de chaque opération restent contrôlés sur le serveur.
- **Saisie.** Messages liés aux champs, noms composés uniquement d’espaces refusés, visibilité du mot de passe au choix et prévention des doubles soumissions. Avec Entrée, le déplacement du focus vers le premier champ incorrect conserve les autres messages. Les erreurs du serveur sont ramenées à l’écran dans les fenêtres longues.
- **Actions sensibles.** Confirmation avant remplacement ou révocation d’un lien client, abandon d’une photo en attente et retrait d’une demande d’horaire. L’éditeur avertit avant une fermeture ou un retour par son lien avec des modifications en cours. Le navigateur détermine l’affichage de son avertissement de fermeture.
- **Identité.** La route côtière et le repère départ–arrivée relient accueil, connexion, attentes et états vides. Le thème suit les préférences de l’utilisateur. Les transitions respectent la réduction des animations. Une page introuvable offre un chemin vers l’accueil et une erreur de chargement propose de réessayer.

| Écran | Avant | Après | Nuit |
| --- | --- | --- | --- |
| Accueil | [Ordinateur](before/home-1440.jpg) | [Ordinateur](after/home-1440.jpg) | [Mobile](night/home-390.jpg) |
| Connexion | [Ordinateur](before/login-1440.jpg) | [Ordinateur](after/login-1440.jpg) | [Mobile](night/login-390.jpg) |
| Planning | [Mobile](before/calendar-390.jpg) | [Mobile](after/calendar-390.jpg) | [Ordinateur](night/calendar-1440.jpg) |
| Devis | [Mobile](before/quote-form-390.jpg) | [Mobile](after/quote-form-390.jpg) | [Ordinateur](night/quote-form-1440.jpg) |

## Mesures

Lighthouse 13.9.1 en mode mobile simulé sur Chromium, compilation optimisée locale, une mesure par page et par état. Les temps et scores dépendent de la machine. Les captures sont des données fictives, susceptibles de changer selon la date ou l’heure de l’essai.

| Page | Performance | Accessibilité | Bonnes pratiques | SEO | Affichage principal | Transfert |
| --- | --- | --- | --- | --- | --- | --- |
| Accueil | 60 → 97 | 100 → 100 | 88 → 100 | 100 → 100 | 6,96 → 2,33 s | 2 346 → 428 ko |
| Vitrine exemple | 92 → 99 | 100 → 100 | 96 → 100 | 63 → 69 | 1,89 → 1,81 s | 2 328 → 408 ko |

Le catalogue exemple reste volontairement exclu de l’indexation. Le sitemap contient l’accueil et les seules agences publiées. Une publication et son retrait ont été contrôlés. Le nom de domaine dépend de `APP_BASE_URL`. L’icône et l’aperçu de partage de Rove sont servis localement.

Le fichier des neuf miniatures passe de 1 947 288 à 105 414 octets. La page publique évite de charger les calculs du planning pour afficher le logo et les véhicules. Les images principales ont une priorité de chargement haute. Les photos de la flotte restent privées jusqu’à la création et la publication d’une copie dédiée.

### Base de données

Le test local utilise 25 voitures, 3 600 réservations clôturées et 10 800 écritures. La lecture de la flotte et de l’éditeur récupère maintenant l’identifiant de la photo par une jointure sur l’agence et le véhicule, sans charger ses octets. L’évolution des temps ne permet pas d’isoler à elle seule l’effet de cette modification.

| Médiane locale | Avant | Après |
| --- | --- | --- |
| Lecture complète | 349,3 ms | 344,0 ms |
| Lecture du bureau | 43,5 ms | 40,4 ms |
| Recherche dans l’historique | 27,5 ms | 23,5 ms |
| Quatre lectures simultanées du bureau | 97,8 ms | 59,1 ms |
| Actualisation sans changement | 5,1 ms | 4,0 ms |

## Contrôles exécutés

- `npm run verify` a exécuté lint, contrôle TypeScript, 34 tests unitaires et d’intégration, compilation, 38 scénarios Chromium, répétition HTTPS locale et restauration de deux agences fictives. Parmi les parcours figurent la concurrence entre employés, les dépôts, les échanges de véhicules, la reprise des photos, le changement de langue, l’accès locataire et la révocation.
- Le [contrôle des interactions](../../scripts/review-interactions.mjs) a ouvert 25 liens internes visibles dans les pages parcourues et 147 fenêtres de détail. Il a parcouru 54 options de listes, 17 filtres et 5 raccourcis du graphique. Les clics incluent les différentes lignes et dates du même composant.
- Le [contrôle des champs](../../scripts/review-forms.mjs) couvre 15 groupes. Il utilise notamment des textes de 5 000 caractères, un retour antérieur au départ, un montant nul, un délai de 1 441 minutes, une jauge à 101 % et un code client erroné. La suite principale a enregistré 89 événements de soumission et 609 clics sur des boutons, liens ou volets. Les sondes supplémentaires sur des copies des champs évaluent les seules contraintes HTML.
- Les tests couvrent les erreurs de saisie, un serveur indisponible au démarrage, la perte de réseau, une réponse perdue après enregistrement, une inscription ralentie et le double clic. Les erreurs intentionnelles attendues sont vérifiées séparément. Les 20 écrans capturés n’ont signalé ni exception JavaScript, ni avertissement console inattendu, ni requête en erreur inexpliquée.
- [1 088 vérifications de mise en page](../../scripts/review-layout.mjs) sur 17 vues, 16 dimensions, deux langues et deux thèmes. [120 configurations complémentaires](../../scripts/polish-audit.mjs) sur 20 écrans aux largeurs 360, 390, 768, 1 024, 1 440 et 1 920 px. Aucun débordement détecté par les contrôles. Les zones de défilement prévues sont exclues.
- 80 passages axe sur les 20 écrans en clair et en nuit, à 390 et 1 440 px. Les deux alertes initiales de [taille des cibles](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) ne se reproduisent plus. Aucune violation des règles testées sur ces 80 passages. Navigation au clavier, retour du focus, fermeture avec Échap et formulaires ont aussi des tests spécifiques. Les 120 fichiers de la galerie ont été décodés et leurs liens vérifiés dans Chromium.

### Sécurité et confidentialité

Les limites s’appliquent aux octets réellement lus, y compris quand la longueur JSON n’est pas annoncée. La création de compte et l’acceptation d’une invitation ont des compteurs séparés par adresse. Le navigateur interdit l’intégration dans une frame et les formulaires hors origine. La caméra reste utilisable sur l’origine de Rove. Les décisions s’appuient sur les recommandations OWASP relatives aux [en-têtes](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html) et aux [fichiers](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html).

Contrôles réalisés sur le code et les scénarios locaux pour l’isolation entre agences, les sessions, les jetons, les corps malformés, les téléchargements privés, les requêtes hors origine et les comptes révoqués. Les interpolations SQL recensées utilisent des fragments internes. Une chaîne contenant du balisage et une apostrophe reste du texte dans la flotte. Le [contrôle des sources et de l’historique](../../scripts/source-review.mjs) ne relève aucun des motifs de secrets recherchés. `npm audit` ne signale aucune vulnérabilité connue parmi les 542 dépendances recensées. Ces vérifications ont une portée limitée.

## Améliorations par priorité

| Priorité | Amélioration | Valeur | Effort | Décision |
| --- | --- | --- | --- | --- |
| 1 | Éviter les erreurs de caisse et protéger les opérations sensibles | Très élevée | Faible | Réalisé |
| 2 | Garder la date et l’onglet, améliorer les cibles tactiles et la saisie | Très élevée | Faible | Réalisé |
| 3 | Accélérer l’accueil, rendre les pages introuvables utiles, faciliter la découverte des vitrines | Élevée | Faible | Réalisé |
| 4 | Synchroniser les brouillons d’état des lieux entre plusieurs appareils | Élevée | Élevé | Proposition. Résoudre les conflits et la conservation des photos avant tout changement |
| 5 | Prévoir des alertes opérationnelles et une limitation de trafic globale chez l’hébergeur | Élevée | Moyen | Proposition. Dépend du choix d’hébergement |
| 6 | Ajouter rappels clients et paiements intégrés | Variable selon l’agence | Élevé | Proposition. Nécessite un prestataire et des règles commerciales |

## Limites et décisions réservées

La revue a associé inventaire automatisé des fichiers suivis, lecture ciblée du code, captures et parcours interactifs. Elle ne démontre pas que chaque combinaison de bouton, rôle, état et valeur a été rejouée. Les mesures Lighthouse portent sur les deux pages publiques testées. Les contrôles axe ne certifient pas la conformité WCAG 2.2 AA. Les tests ne couvrent pas les caméras physiques, les lecteurs d’écran réels, Safari, Firefox, les communications externes ou une charge de production.

Aucune mise en ligne, migration sur base réelle, modification de vrais identifiants, suppression de données d’agence, dépense ou publication Git distante. Avant une ouverture publique, les décisions restantes concernent l’hébergement, le domaine, les secrets de production, les sauvegardes et la politique de conservation. Une recette sur les téléphones réellement utilisés reste à organiser.
