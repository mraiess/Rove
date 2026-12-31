# Quand le véhicule demandé est indisponible

Propositions du 31 décembre 2026 pour les petites agences. Ces idées prolongent les [parcours du bureau](006-operations-and-visual-design.md) et les [vitrines](007-vitrines.md). Elles ne modifient aucune règle de réservation ni les engagements de l’agence.

## 1. Donner une réponse utile au premier appel

Le [contrôle des disponibilités](../components/calendar.tsx) invite actuellement l’agent à changer les horaires ou la catégorie lorsque la recherche ne donne aucun résultat. Le client au téléphone attend une réponse. Rove peut calculer les solutions de repli et laisser l’agent choisir celle à proposer.

Une cliente souhaite une citadine du vendredi à 10 h au dimanche à 10 h. Elle est flexible de deux heures. Exemple fictif de réponse à l’écran du bureau.

| Choix | Départ | Retour | Ce qui change |
| --- | --- | --- | --- |
| Clio · Citadine | Ven. 11 h | Dim. 11 h | Une heure plus tard, même durée |
| i10 · Citadine | Ven. 12 h | Dim. 12 h | Deux heures plus tard, même durée |
| Golf · Compacte | Ven. 10 h | Dim. 10 h | Autre catégorie, tarif à confirmer |

Le bouton **Préparer un devis** reprend le véhicule et les deux horaires sélectionnés. L’agent vérifie les conditions avant de partager le devis. La cliente peut refuser les alternatives et conserver sa demande initiale. L’affichage des propositions ne bloque aucun véhicule.

### Règles proposées pour R-01, R-02 et R-09

- Montrer d’abord les correspondances exactes. En leur absence, conserver la recherche originale et proposer une tolérance choisie par l’agent. Deux heures est un exemple.
- Chercher les départs au plus près de l’heure demandée, en conservant la durée. Distinguer clairement une autre catégorie aux heures initiales. Ne présumer aucune équivalence de prix, de capacité ou de boîte de vitesses.
- Inclure le nettoyage après la location précédente et après la nouvelle location. Réutiliser les [règles de disponibilité](../lib/dispatch.ts). Exclure des recommandations une voiture en retard ou en attente de validation. Une libération prévue reste une estimation.
- Indiquer chaque changement en toutes lettres, en français et en anglais. Afficher les deux dates dans le fuseau de l’agence. Écarter les heures inexistantes ou ambiguës et les départs déjà passés.
- Vérifier de nouveau la disponibilité côté serveur à la confirmation. En cas de réservation concurrente, garder la saisie et recalculer les propositions. Aucun envoi automatique ni exposition du planning privé sur la vitrine.

**Critère de réussite** — Sur un agenda fictif, l’agent trouve une alternative acceptable en un clic après la recherche. Tester aussi un retour tardif, un nettoyage jusqu’à 11 h, un conflit à la fin du nouveau créneau, un changement d’heure et l’absence de toute solution. Mesurer ensuite les recherches sans résultat suivies d’un devis accepté, en distinguant les simples consultations.

## 2. Priorités proposées

| Rang | Amélioration | Valeur attendue | Effort relatif | Premier scénario à tester |
| --- | --- | --- | --- | --- |
| 1 | Créneaux proches | Très élevée | Moyen | Une heure de décalage suffit pour conserver deux jours de location |
| 2 | Remplacement pour un départ menacé | Très élevée | Moyen | Depuis l’[alerte existante](../components/overview.tsx), montrer les véhicules prêts pour toute la période. Préparer le changement sans appliquer de modification automatique |
| 3 | Relance après annulation | Élevée | Moyen à élevé | Avec l’accord du client, conserver sa demande jusqu’à une date limite. Lorsqu’un véhicule se libère, proposer un rappel à l’agent et éviter les doublons entre collègues |
| 4 | Devis depuis la vitrine | Élevée | Élevé | Le client transmet ses dates et son modèle à une boîte de réception d’agence. Un employé reprend la demande, vérifie le planning et prépare le devis |
| 5 | Demande non satisfaite par catégorie | Élevée pour le propriétaire | Moyen après le rang 3 | Distinguer indisponibilité, tarif refusé et absence de réponse. Compter une seule demande par projet de location et séparer les devis des encaissements |

Pour les rangs 3 à 5, prévoir des droits par agence, une durée de conservation et une protection contre les demandes répétées. Les demandes publiques ne valent jamais confirmation. La priorité 1 peut être étudiée sans nouveau service externe, sans stocker de coordonnées supplémentaires et sans modifier le modèle de paiement.
