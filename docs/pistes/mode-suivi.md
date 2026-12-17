# Piste : séance de suivi ou nouveau motif

Statut : idée validée sur le principe, à faire plus tard (décembre 2026).

## Besoin

Voir l'évolution d'une séance à l'autre sans ouvrir l'ancienne fiche, sans
enfermer la séance : un patient vu en suivi parle parfois d'un autre motif.

## Proposition

Un seul écran, un interrupteur en haut : « Suivi de [motif précédent] » ou
« Nouveau motif ». Préréglé sur suivi si la dernière séance date de moins de
2 à 3 mois, modifiable en un clic.

En mode suivi :

1. Encart « Séance précédente » en tête de l'anamnèse : points clés, traitement
   fait, conseils donnés.
2. Questions d'évolution proposées à partir de ce qui avait été noté (« EVA le
   matin, était à 7/10 », « irradiation toujours présente ? », « conseils
   suivis ? »), cochables ou dictables comme les points « à compléter ».
3. Synthèse IA orientée évolution (« EVA 7 → 3, plus d'irradiation ») et
   points clés fléchés ↗ ↘ = par rapport à la séance précédente.
4. Réponse au questionnaire J+7 (table `survey_responses` : EVA, évolution,
   commentaire) affichée dans l'encart.

Autre motif évoqué pendant un suivi : la dictée le range dans un bloc séparé
« Autre motif évoqué », et on peut basculer en « Nouveau motif » à tout moment.

## Travail estimé

- Une colonne de type de séance sur `consultations`.
- Consigne IA côté OsteoUpgrade (`app/api/osteoflow/ai/route.ts`) qui reçoit
  la synthèse précédente.
- Encart et questions côté MyOsteoflow, sur le modèle de
  `components/consultations/anamnesis-summary.tsx`.

Les comparaisons s'appuient sur la synthèse par points clés : elles ne
fonctionnent qu'à partir des séances enregistrées avec ce format.
