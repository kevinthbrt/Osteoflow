# Essayer les consultations

La branche `feat/consultations-cabinet` est disponible dans les dépôts Osteoflow et osteoupgrade. L’application de bureau suffit pour découvrir le formulaire, la carte, les brouillons et la facturation. La section sur la dictée explique comment tester aussi le service IA modifié.

## Démarrer avec une base séparée

Dans un terminal avec Git, Node.js 20.19 ou plus récent et npm, exécuter les commandes suivantes dans un nouveau dossier de travail.

```sh
git clone --branch feat/consultations-cabinet --single-branch https://github.com/kevinthbrt/Osteoflow.git Osteoflow-essai
cd Osteoflow-essai
npm ci
npm run dev:consultations
```

Le lancement ouvre Electron et démarre Next.js sur le port local 3466. Pour essayer l’interface dans un navigateur, utiliser à la place `npm run dev:consultations -- --web`, puis ouvrir <http://127.0.0.1:3466>. Un seul serveur de développement Next.js peut fonctionner à la fois dans cette copie du dépôt.

La commande crée une base SQLite vide et un profil Electron dans **Osteoflow-Essai**. Les données persistent entre les essais. L’activation et la connexion habituelles s’appliquent. Vérifier la présence de la bannière **Essai consultations** avant de créer un dossier fictif. Garder le dossier de stockage par défaut de ce profil. Les commandes de développement habituelles peuvent ouvrir la base courante et y ajouter les colonnes de la branche.

Les services configurés restent actifs, notamment la licence, la dictée et les e-mails. Utiliser uniquement des informations fictives et une adresse de test maîtrisée. Ne pas configurer le serveur de messagerie du cabinet pour cet essai. Pour arrêter le serveur, fermer l’application et utiliser Ctrl+C dans le terminal.

## Parcours d’essai

1. Créer un patient fictif et une première consultation. Saisir un motif, un objectif, une douleur lombaire droite à 6/10 et un traitement. Dans **Conseils**, générer et corriger la synthèse, puis finaliser sans envoi.
2. Ouvrir une nouvelle séance pour ce patient. Vérifier la date, le motif et l’objectif de la séance précédente. Choisir **Amélioration**, placer une douleur à 4/10 et activer **Comparer**. Passer à **Nouveau motif** pour masquer la comparaison. Les notes du jour restent en place.
3. Saisir une phrase manuellement puis démarrer l’écoute. Pendant la dictée, dessiner un point, une zone ou une irradiation sur une silhouette. Vérifier la région, le côté du patient et l’intensité. Les libellés anatomiques sont proposés d’après la position du tracé et restent modifiables.
4. Arrêter, puis structurer. Relire le texte et les repères avant de choisir **Ajouter à ma note**. Corriger une rubrique et dicter une précision. La première note doit rester intacte. Une discordance de côté demande une vérification. Le dépistage reste indéterminé sans confirmation explicite du praticien.
5. Tester **Fermer** puis **Reprendre** depuis la fiche patient. La suppression d’un brouillon nécessite une confirmation. Les segments de dictée en attente sont liés au patient et à la séance sur le poste, avec une durée de reprise de 24 heures. Arrêter le micro avant de changer de dossier. Terminer la relecture pour conserver les corrections.
6. Dans **Finaliser**, saisir 60 € d’honoraires et 20 € encaissés. Revenir à la note, corriger le motif, puis rouvrir le récapitulatif. Vérifier les 40 € dus et la date du suivi. Après enregistrement, ouvrir la facture complète et encaisser le solde. Une facture partiellement réglée est émise sans envoi automatique.

## Dictée avec le service compagnon

Les secrets restent dans les fichiers locaux non suivis par Git. Utiliser un secret de test identique dans les deux dépôts pour `OSTEOFLOW_PROXY_SECRET`. Les clés `GROQ_API_KEY` et `ANTHROPIC_API_KEY` sont nécessaires côté osteoupgrade pour la transcription et la structuration. Utiliser les paramètres habituels de ce projet pour les autres services.

Dans un deuxième terminal, depuis le dossier parent du premier dépôt, préparer la branche compagnon.

```sh
git clone --branch feat/consultations-cabinet --single-branch https://github.com/kevinthbrt/osteoupgrade.git osteoupgrade-essai
cd osteoupgrade-essai
npm ci
npm run dev -- -H 127.0.0.1 -p 3000
```

Dans `.env.local` du dépôt Osteoflow, définir `OSTEOUPGRADE_PROXY_URL=http://127.0.0.1:3000` en plus du secret partagé, puis relancer l’application. Ce réglage concerne les deux routes de dictée. Sans cette variable, l’application utilise le service hébergé habituel, dont les fonctionnalités dépendent de la version déployée.

Sur Electron, le service de transcription reçoit l’audio. Le service de structuration reçoit le texte, le contexte clinique et les annotations textuelles de la carte. Les coordonnées du dessin restent locales. Les rapprochements entre paroles et gestes sont approximatifs. Dans un navigateur, la reconnaissance vocale dépend du moteur disponible et peut utiliser un service externe. Les propositions restent soumises à la relecture du praticien.
