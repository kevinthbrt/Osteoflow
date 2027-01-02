export interface ChangelogEntry {
  version: string
  date: string
  title: string
  changes: {
    type: 'feature' | 'fix' | 'improvement'
    text: string
  }[]
}

/**
 * Application changelog.
 *
 * Add new entries at the TOP of the array when releasing a new version.
 * This data is used by:
 * - The "What's New" dialog shown after an update
 * - The /changelog page
 * - The update banner (to show what's coming)
 */
export const changelog: ChangelogEntry[] = [
  {
    version: '1.29.0',
    date: '2027-01-02',
    title: 'Comparez avec l’année précédente',
    changes: [
      { type: 'feature', text: "Objectifs et Comptabilité, « Recettes » : votre chiffre d’affaires face à l’année précédente, à la même période. Le graphique mensuel d’Objectifs et le bloc « Objectif » du tableau de bord montrent aussi l’an dernier en gris, et « Recettes » compare le nombre de consultations et le panier moyen." },
      { type: 'feature', text: "Nouvelle année : à l’accueil, en janvier, une fenêtre vous mène à votre bilan 2026 et vous laisse fixer votre objectif 2027 en un instant." },
      { type: 'feature', text: "« Compléter 2026 » : saisissez le chiffre d’affaires des mois réalisés hors du logiciel, ou 0 si vous étiez fermé. Un mois sans facture ni correction est signalé et laissé hors du calcul, pour ne pas fausser l’écart. Une correction est comptée au prorata des jours travaillés quand le mois n’est pas entier." },
      { type: 'fix', text: "Restaurer une sauvegarde fonctionne de nouveau : l’opération échouait, quel que soit le fichier choisi. Vos sauvegardes, elles, étaient bonnes. Redémarrez l’application une fois la restauration terminée." },
      { type: 'fix', text: "Messagerie : l’envoi d’un email avec une pièce jointe fonctionne de nouveau." },
      { type: 'fix', text: "L’import d’un export OsteoTools lit de nouveau l’archive envoyée." },
      { type: 'improvement', text: "Avant une restauration, la copie de secours de votre base actuelle inclut aussi vos toutes dernières saisies." },
      { type: 'fix', text: "Fenêtre « Quoi de neuf ? » : le bouton « Compris » ne dépasse plus du cadre." },
    ],
  },
  {
    version: '1.28.0',
    date: '2026-12-31',
    title: 'Votre année 2026, et cap sur 2027',
    changes: [
      { type: 'feature', text: "« Mon année 2026 » : votre bilan en plein écran, page après page. Séances, patients, calendrier de l’année, motifs, retours des questionnaires, chiffre d’affaires face à l’objectif, et un titre pour résumer le tout. À ouvrir depuis l’accueil jusqu’au 31 janvier, puis depuis Statistiques." },
      { type: 'feature', text: "Vous avez commencé en cours d’année ? Séances et patients sont comptés depuis votre première séance enregistrée, et le chiffre d’affaires inclut vos saisies manuelles de Comptabilité. Rien n’est inventé pour les mois d’avant." },
      { type: 'feature', text: "Une image à partager, à télécharger à la fin du bilan : seulement des totaux, aucun nom de patient, et votre chiffre d’affaires uniquement si vous cochez la case. Tout est calculé sur votre ordinateur." },
      { type: 'feature', text: "Comptabilité : choisissez l’année affichée dans « Charges » et « Ma rémunération », pour retrouver 2026 au moment de votre déclaration. « Recettes » propose aussi « Année dernière »." },
      { type: 'improvement', text: "« Ma rémunération » projette chaque charge selon sa récurrence : une assurance annuelle payée en janvier compte une seule fois, un loyer mensuel est projeté jusqu’en décembre. Vérifiez la récurrence de vos charges : « Ponctuelle » est le choix par défaut." },
      { type: 'improvement', text: "Votre objectif de chiffre d’affaires est gardé année par année : fixer celui de 2027 n’efface plus celui de 2026." },
      { type: 'fix', text: "Collaborateurs : une rétrocession pas encore clôturée est maintenant déduite en entier dans « Ma rémunération ». Les cotisations et l’impôt estimés étaient trop élevés." },
      { type: 'fix', text: "Statistiques : le montant moyen par consultation ne tient plus compte des recettes saisies à la main, qui le gonflaient." },
    ],
  },
  {
    version: '1.27.0',
    date: '2026-12-18',
    title: 'Un collaborateur sur votre poste',
    changes: [
      { type: 'feature', text: "Accueillez un collaborateur ou un assistant sur votre ordinateur : Paramètres, Mon cabinet, « Collaborateurs ». Il a son propre profil (ses patients, ses factures à son nom avec sa propre numérotation, sa comptabilité), avec l’abonnement du poste. Vous lui donnez un mot de passe provisoire : il choisit le sien à sa première connexion." },
      { type: 'feature', text: "Partage des dossiers patients, au choix et modifiable à tout moment : chacun voit les patients de l’autre et l’historique de leurs séances. Une séance faite par l’autre praticien se lit mais ne se modifie pas. Factures, comptabilité, messagerie et courriers restent propres à chacun." },
      { type: 'feature', text: "Rétrocession calculée chaque mois sur les encaissements du collaborateur, au taux que vous fixez, avec ou sans TVA. Vous clôturez le mois (le relevé PDF est prêt à remettre), puis vous le marquez « Réglé ». C’est une recette chez vous et une charge chez lui, et « Ma rémunération » en tient compte des deux côtés." },
      { type: 'feature', text: "Départ d’un collaborateur : son profil s’archive sans rien effacer. Il ne se connecte plus, ses dossiers restent sur le poste, et vous pouvez le réactiver. Avant de partir, il exporte ses dossiers depuis son profil : l’export ne contient que ses patients." },
      { type: 'improvement', text: "Sur un ordinateur partagé, chaque profil a son code de secours pour réinitialiser un mot de passe oublié, le vôtre compris : le code PIN ne le permet plus. Verrouiller ferme la session, et chacun revient avec son propre mot de passe." },
      { type: 'improvement', text: "Sur un ordinateur partagé, l’extension Doctolib se relie avec le code d’appairage de chaque praticien, dans son propre profil Chrome : l’agenda de chacun arrive dans son profil. La sauvegarde, sa restauration et le code PIN restent l’affaire du titulaire." },
      { type: 'improvement', text: "L’export pour le comptable propose « Rétrocessions perçues » au titulaire, et les objectifs du collaborateur indiquent ce qu’il lui reste après rétrocession." },
    ],
  },
  {
    version: '1.26.0',
    date: '2026-12-07',
    title: 'Une séance qui se lit d’un coup d’œil',
    changes: [
      { type: 'feature', text: "Nouvel écran de consultation : un bandeau patient en haut (âge, métier, sport, dernière séance, antécédents, ceux à surveiller en tête), ce que dit le patient à gauche, ce que vous faites à droite. Le reste du dossier (pièces jointes, fiches d’exercices, séances passées) s’ouvre avec le bouton « Dossier »." },
      { type: 'feature', text: "La synthèse de l’anamnèse dictée va à l’essentiel : une phrase, l’état des drapeaux rouges et jaunes, quatre à six points clés, et seulement les oublis importants pour ce motif, sous « À compléter avant l’examen ». Répondez juste en dessous, au clavier ou au micro : la réponse rejoint l’anamnèse. Le détail complet reste dans « Détaillé »." },
      { type: 'feature', text: "La douleur se situe sur une silhouette, face et dos, et jusqu’à trois chiffres clés (EVA, ancienneté, nombre d’épisodes) s’affichent dans le bandeau patient. Tout vient de ce que vous avez dicté, rien n’est deviné, et tout se corrige d’un clic : vos corrections sont gardées même si vous dictez à nouveau." },
      { type: 'feature', text: "« Dicter le traitement et les conseils » : dites ce que vous avez fait, zone par zone, le texte est remis au propre avec votre vocabulaire (vos techniques et tests enregistrés aident la transcription), sans rien ajouter. Les conseils dictés rejoignent directement « Conseils donnés »." },
      { type: 'feature', text: "Les conseils se donnent en un clic, en pastilles, vos plus fréquents en premier. « Ajouter un conseil personnalisé » l’enregistre pour les séances suivantes ; la petite croix au survol le retire." },
      { type: 'feature', text: "Nouvel accueil : le prochain patient et « Démarrer la séance » en haut, quatre chiffres clés que vous choisissez parmi quinze (« Choisir mes chiffres »), Ma journée en frise et « À traiter » en tuiles." },
      { type: 'feature', text: "L’agenda de la semaine passe en grille horaire : chaque rendez-vous à son heure, le trait rouge de l’heure actuelle, une jauge de remplissage par jour, et « Ouvrir en onglets » comme dans Ma journée." },
      { type: 'feature', text: "Le bloc « Objectif » remplace « Progression » : semaine, mois et année avec le repère « attendu à ce jour », jours de congé d’avance, et la courbe de l’année avec sa projection au 31 décembre. Trois nouveaux blocs à afficher avec « Organiser » : l’activité des 6 derniers mois, les motifs du mois et les retours des questionnaires J+7." },
      { type: 'fix', text: "Un patient marqué absent (même excusé) ou annulé sur Doctolib disparaît de l’agenda et du nombre de rendez-vous, et sort de Ma journée s’il n’a pas été vu. Avec l’extension 1.3, l’accueil se met à jour dans la minute qui suit une modification de l’agenda Doctolib." },
      { type: 'fix', text: "Une douleur apparue « au réveil » n’est plus signalée à tort comme douleur nocturne à vérifier." },
      { type: 'feature', text: "Nouveau bouton « Examens guidés » dans la séance, à côté des tests orthopédiques (abonnés OsteoUpgrade) : l’examen neurologique lombaire se remplit d’un clic, racine par racine (force, réflexes, sensibilité, tests neurodynamiques), avec des boutons « Tout normal » pour aller vite. Seul ce que vous renseignez passe dans le compte rendu inséré dans l’examen, et il se relit d’un coup d’œil : la conclusion en tête, une ligne par anomalie, ce qui est normal résumé en une ligne." },
      { type: 'feature', text: "L’examen guidé vous alerte pendant que vous remplissez : drapeaux rouges qui imposent les urgences le jour même, signes qui demandent un avis médical rapide (dont une force cotée 3 ou moins), signes centraux (Babinski, clonus). Il indique aussi la racine la plus probable quand la topographie, les tests neurodynamiques et le déficit concordent." },
      { type: 'feature', text: "Remplissage depuis le téléphone (bêta) : « Remplir sur le téléphone » affiche un QR code. Vous examinez le patient téléphone en main, « Envoyer à l’ordinateur », et l’examen s’affiche à l’écran pour relecture avant insertion. Chiffré, par le Wi-Fi du cabinet, sans passer par internet." },
    ],
  },
  {
    version: '1.25.1',
    date: '2026-12-01',
    title: 'MyOsteoflow se met à l’heure des fêtes',
    changes: [
      { type: 'feature', text: "Jusqu’au 6 janvier, MyOsteoflow s’habille pour les fêtes : neige, guirlande lumineuse, bonnet sur le logo et compte à rebours jusqu’à Noël sur l’accueil. Tout disparaît seul après l’Épiphanie." },
      { type: 'improvement', text: "Les décorations ne vous plaisent pas ? Le flocon en haut à droite les masque d’un clic, et les réaffiche quand vous voulez. La neige ne tombe pas si votre ordinateur est réglé pour réduire les animations." },
    ],
  },
  {
    version: '1.25.0',
    date: '2026-11-30',
    title: 'Vos retours nous font avancer',
    changes: [
      { type: 'feature', text: "Envoi depuis le téléphone (bêta) : dans l’encart « Pièces jointes » de la séance, « Depuis le téléphone » affiche un QR code. Scannez-le, photographiez la radio, l’IRM ou le compte rendu : le document arrive en quelques secondes dans la séance. Le transfert est chiffré et se fait directement par le Wi-Fi du cabinet, sans passer par internet. Le téléphone doit être connecté au même Wi-Fi que l’ordinateur." },
      { type: 'improvement', text: "Les tests cochés dans la carte « Hypothèses cliniques » s’ajoutent désormais à l’examen, sous « Tests réalisés » : ils apparaissent dans l’historique du patient, vos comptes rendus et vos courriers, sans les réécrire. Changer un résultat met la ligne à jour, décocher un test la retire." },
      { type: 'improvement', text: "Pièces jointes : chaque fichier se renomme d’un clic sur le crayon, avant comme après l’enregistrement de la séance, et s’ouvre en aperçu avant même la validation." },
      { type: 'fix', text: "Les pièces jointes d’une séance en cours sont gardées avec le brouillon : elles ne disparaissent plus si MyOsteoflow se verrouille ou se ferme avant la validation." },
    ],
  },
  {
    version: '1.24.0',
    date: '2026-11-28',
    title: 'Votre anamnèse relue en un coup d’œil',
    changes: [
      { type: 'feature', text: "Nouvelle vue « Synthèse » de l’anamnèse : un interrupteur « Détaillé / Synthèse » à côté du titre Anamnèse, en consultation comme sur les séances passées. Votre choix est retenu : MyOsteoflow s’ouvre ensuite toujours dans la vue que vous préférez." },
      { type: 'feature', text: "La synthèse rassemble le résumé de la dictée en une phrase, les drapeaux rouges bien en vue, les points clés de la douleur (localisation, intensité, type, irradiations), chaque rubrique sur une ligne, et la liste de ce qui n’a pas été abordé : pratique pour vérifier qu’il ne manque rien avant de passer à l’examen." },
      { type: 'feature', text: "Double vérification des drapeaux rouges : même quand l’IA n’en signale aucun, la synthèse relève dans le reste de l’anamnèse les éléments qui peuvent en évoquer un (douleur nocturne, amaigrissement, fièvre, antécédent de cancer…) et vous les montre « À vérifier »." },
      { type: 'improvement', text: "La synthèse ne consomme aucune requête IA : elle est calculée sur votre ordinateur, s’affiche instantanément et fonctionne aussi hors connexion et sur vos anciennes consultations. Le résumé en une phrase est conservé pour les nouvelles séances." },
    ],
  },
  {
    version: '1.23.0',
    date: '2026-11-10',
    title: 'Vous venez d’OsteoTools ? Tout votre cabinet en un import',
    changes: [
      { type: 'feature', text: "Import OsteoTools (Paramètres, Import de données) : déposez l’archive .zip reçue d’OsteoTools telle quelle avec son mot de passe, sans la décompresser ni faire correspondre de colonnes. Patients, antécédents, séances, factures, règlements et documents joints sont repris." },
      { type: 'feature', text: "Une analyse vous montre tout ce qui va être importé avant d’enregistrer quoi que ce soit, et vous confirmez la correspondance des modes de règlement OsteoTools (carte, chèque, espèces…) pour que votre comptabilité soit juste." },
      { type: 'improvement', text: "Antécédents rangés dans la bonne catégorie (traumatiques, médicaux, chirurgicaux, familiaux), fiche de naissance des nourrissons reprise, et heure réelle des séances retrouvée dans votre agenda OsteoTools." },
      { type: 'improvement', text: "Vous aviez déjà importé des patients ? Ils sont complétés et corrigés (sexe, date de naissance, téléphone), sans doublon, et ce que vous avez saisi vous-même est conservé. Une copie de sécurité de votre base est faite juste avant l’import, et vous pouvez le relancer sans risque." },
    ],
  },
  {
    version: '1.22.1',
    date: '2026-11-09',
    title: 'Votre journée depuis l’agenda Doctolib',
    changes: [
      { type: 'feature', text: "L’agenda de la semaine devient votre poste de travail : un clic sur un rendez-vous propose « Démarrer la séance », « Ouvrir le dossier » ou « Marquer vu ». Un rendez-vous vu est barré, et le compteur de la journée avance." },
      { type: 'feature', text: "Un rendez-vous à vérifier (patient inconnu ou homonyme) se règle depuis l’accueil : choisissez le bon dossier ou créez le patient avec les informations Doctolib, sans passer par Ma journée." },
      { type: 'feature', text: "Repère « 1re consultation » dans l’agenda et dans Ma journée : il reste affiché tant que le patient n’est jamais venu, même une fois son dossier créé." },
      { type: 'improvement', text: "Agenda plus lisible : une carte par rendez-vous avec l’heure de début et de fin, un liseré vert (dans Ma journée) ou orange (à vérifier), le jour même mis en avant et un trait « maintenant »." },
      { type: 'improvement', text: "Avec Doctolib, Ma journée suit l’agenda : l’heure de chaque rendez-vous, un bouton « Séance » sur chaque ligne, et « Ajouter un patient hors agenda » pour les urgences." },
      { type: 'feature', text: "Examen clinique : @test suivi d’une région propose vos tests personnalisés (Paramètres, Contenu clinique), avec leur résultat." },
      { type: 'fix', text: "Ma journée suit enfin l’ordre des rendez-vous Doctolib : les patients ajoutés automatiquement ou validés prennent leur place au lieu d’arriver en bas de la liste. Les journées déjà mélangées sont remises en ordre." },
      { type: 'fix', text: "Vos techniques @tech les plus utilisées remontent bien en tête de liste." },
      { type: 'fix', text: "Objectifs : « Paramétrer » ouvre directement le réglage des objectifs." },
    ],
  },
  {
    version: '1.22.0',
    date: '2026-11-07',
    title: 'Tous les tutoriels en vidéo, dans l’application',
    changes: [
      { type: 'feature', text: "Nouvelle section « Tutoriels » dans le menu (rubrique Formation) : chaque fonction de MyOsteoflow en courte vidéo, puis pas à pas avec les captures et les questions fréquentes. Recherche par mot-clé et classement par rubrique." },
      { type: 'feature', text: "Les nouveaux tutoriels arrivent sans mise à jour de l’application, marqués « Nouveau » pendant quelques semaines. La liste reste consultable hors connexion ; les vidéos demandent internet." },
      { type: 'improvement', text: "Les liens « Voir le tutoriel » (exercices, Doctolib, tableau de bord, fenêtre des nouveautés) ouvrent désormais le tutoriel dans l’application au lieu du navigateur." },
    ],
  },
  {
    version: '1.21.1',
    date: '2026-11-07',
    title: 'Votre agenda Doctolib synchronisé, et une interface à votre main',
    changes: [
      { type: 'feature', text: "Agenda Doctolib synchronisé : avec l'extension MyOsteoFlow pour Chrome (Réglages, Intégrations, Doctolib), votre semaine se synchronise toute seule quand votre agenda Doctolib est ouvert. Les patients reconnus arrivent dans Ma journée, les homonymes et nouveaux patients restent à valider en un clic. Rien ne passe par un serveur : tout reste sur votre ordinateur." },
      { type: 'feature', text: "Nouveau bloc « Agenda de la semaine » sur le tableau de bord : vos rendez-vous du lundi au samedi, ceux déjà dans Ma journée et ceux à vérifier." },
      { type: 'feature', text: "Programmes d'exercices pour tous : dans le dossier patient, onglet « Exercices », l'IA vous suggère des exercices adaptés, vous choisissez ceux que vous conseillez, et le patient reçoit un lien vers une séance guidée sur son téléphone. Son bilan rejoint votre dossier d'un scan." },
      { type: 'feature', text: "Tableau de bord à votre façon : cliquez sur « Organiser » pour déplacer les blocs, choisir leur largeur et masquer ceux qui ne vous servent pas. La météo s'affiche à côté de votre prénom." },
      { type: 'feature', text: "Onglets patients : ouvrez plusieurs dossiers et passez de l'un à l'autre sans rien perdre (Ctrl + Tab). Depuis le tableau de bord, « Ouvrir en onglets » ouvre d'un coup tous les patients du jour. Chaque patient garde son brouillon de consultation." },
      { type: 'feature', text: "Recherche universelle (Ctrl + K) : un patient, une action ou une page en quelques lettres. Le bouton « Nouveau » en haut de l'écran crée une consultation ou un patient de n'importe où." },
      { type: 'improvement', text: "Consultation épurée : tout tient sur une seule feuille, sans étapes numérotées. Enregistrement automatique, Ctrl + S pour enregistrer, Ctrl + Entrée pour terminer, et un mode plein écran pour se concentrer." },
      { type: 'improvement', text: "Nouvelle apparence : menu regroupé par usage (Cabinet, Suivi, Gestion, Formation), couleurs plus douces, titres de cartes et de tableaux en bleu, thème sombre retravaillé." },
      { type: 'fix', text: "Anamnèse : la première lettre tapée ne fait plus sortir du champ." },
    ],
  },
  {
    version: '1.20.0',
    date: '2026-10-13',
    title: 'Des programmes d\'exercices que vos patients font vraiment',
    changes: [
      { type: 'improvement', text: "Génération par IA : vous choisissez désormais le nombre exact d'exercices (de 1 à 6) au lieu d'une durée de séance. L'IA s'y tient, et vous rappelle qu'au-delà de 3 exercices les patients en font souvent moins, voire aucun." },
      { type: 'improvement', text: "Les protocoles de rééducation utilisés par l'IA ont été mis à jour selon les recommandations actuelles (tendinopathies, lombalgie, cervicalgie, arthrose, épaule, cheville...), avec des dosages précis et une justification EBP plus claire. L'IA prend aussi plus de temps pour raisonner sur le dossier avant de proposer." },
      { type: 'improvement', text: "Nouveau PDF patient, plus lisible et plus élégant : un mot d'introduction, la routine de la semaine, chaque exercice dans sa carte avec son dosage, un tableau pour cocher les séances et les signes qui doivent faire arrêter." },
      { type: 'fix', text: "Dans les emails de programme d'exercices, l'en-tête coloré restait blanc sur Outlook et Hotmail : il garde maintenant la couleur de votre cabinet." },
    ],
  },
  {
    version: '1.19.1',
    date: '2026-10-06',
    title: 'La suppression des patients et des consultations fonctionne à nouveau',
    changes: [
      { type: 'fix', text: "Supprimer un patient échouait avec le message « Impossible de supprimer le patient » dès qu'il avait un historique (consultation, antécédent, message, questionnaire, recommandation d'un autre patient...). La suppression fonctionne désormais depuis la liste des patients comme depuis Paramètres (droit à l'oubli) : le patient et toutes ses données sont effacés d'un seul geste, pièces jointes comprises. Les patients qu'il vous avait recommandés sont conservés, simplement sans lien de recommandation." },
      { type: 'fix', text: "Supprimer une consultation liée à un message, un programme d'exercices ou un courrier affichait « Consultation supprimée » alors que la consultation restait en place. Elle est maintenant réellement supprimée avec sa facture, ses relances et ses pièces jointes. Les messages, programmes d'exercices et courriers du patient sont conservés." },
      { type: 'improvement', text: "Ces suppressions se font en une seule opération : en cas d'erreur, rien n'est effacé à moitié." },
    ],
  },
  {
    version: '1.19.0',
    date: '2026-09-07',
    title: 'Vos canaux d\'acquisition, à votre main',
    changes: [
      { type: 'feature', text: "Nouvelle carte « Canaux d'acquisition » dans Statistiques > Patients : le champ « Recommandé par » de la fiche patient est enfin compté. Vous voyez, en nombre et en pourcentage, ce que pèsent le médecin, Internet, les réseaux sociaux, le bouche à oreille, vos propres catégories et la recommandation d'un autre patient. Jusqu'ici seules les recommandations entre patients étaient mesurées, tout le reste était saisi sans jamais être exploité." },
      { type: 'feature', text: "Vous créez vos propres catégories de recommandation : une salle de sport, un confrère, une mutuelle, un cabinet partenaire. Le bouton « Nouvelle catégorie » du bloc « Recommandé par » les enregistre à la volée pendant la création d'un patient, et elles réapparaissent ensuite pour tous les suivants." },
      { type: 'improvement', text: "Paramètres > Cabinet : un bloc « Catégories Recommandé par » liste vos catégories, les renomme et les supprime. Renommer une catégorie met à jour les fiches patients qui la portaient, pour que les statistiques restent d'un seul tenant. Supprimer une catégorie la retire des propositions sans toucher aux fiches déjà remplies." },
      { type: 'improvement', text: "Les patients sans source renseignée apparaissent en fin de liste dans les statistiques : vous mesurez d'un coup d'œil la part de vos dossiers qui reste à documenter." },
    ],
  },
  {
    version: '1.18.2',
    date: '2026-09-02',
    title: 'La date de la facture se corrige enfin',
    changes: [
      { type: 'fix', text: "Modifier la date d'une consultation déjà facturée laissait la facture, son règlement et son encaissement sur l'ancienne date. Une consultation antidatée à la demande d'un patient puis remise à sa vraie date continuait donc d'alimenter le mauvais mois en comptabilité, comme si une facture supplémentaire y était restée. La facture et le paiement suivent désormais la nouvelle date de la consultation." },
      { type: 'feature', text: "Nouveau champ « Date de la facture » dans le bloc « Modifier le paiement » (modale de facture, fiche consultation) : vous corrigez à la main la date d'une facture déjà émise. Date d'émission, date de règlement et journée d'encaissement comptable sont mises à jour d'un seul geste." },
      { type: 'fix', text: "La journée d'encaissement d'un paiement est calculée dans votre fuseau horaire : une consultation de tout début ou de toute fin de journée pouvait être comptabilisée la veille." },
    ],
  },
  {
    version: '1.18.1',
    date: '2026-09-01',
    title: 'Correctif du changement de tampon',
    changes: [
      { type: 'fix', text: "Tampon / signature : changer de tampon était impossible, l'ancien revenait systématiquement — à l'écran comme sur vos factures et vos courriers. Deux causes se cumulaient : aucun bouton ne permettait de remplacer un tampon déjà enregistré, et la nouvelle image était sauvegardée sous le même nom que l'ancienne, si bien que l'application continuait d'afficher la précédente, gardée en mémoire pendant une heure. Votre nouveau tampon s'affiche désormais immédiatement, partout." },
      { type: 'improvement', text: "Le bouton d'ajout du tampon reste visible même lorsqu'un tampon est déjà en place, et affiche alors « Remplacer le tampon » : plus besoin de supprimer l'ancien avant d'en déposer un nouveau. Supprimer un tampon efface aussi l'image du disque, au lieu de la laisser traîner." },
    ],
  },
  {
    version: '1.18.0',
    date: '2026-08-19',
    title: 'Votre application s\'adapte à votre offre',
    changes: [
      { type: 'feature', text: "OsteoUpgrade propose désormais trois formules : MyOsteoFlow seul, OsteoUpgrade seul, ou les deux réunis. L'application sait à laquelle vous avez souscrit et n'affiche plus que ce à quoi vous avez réellement accès." },
      { type: 'improvement', text: "Si votre formule ne comprend pas OsteoUpgrade, le tableau de bord ne montre plus la revue de littérature, la formation mise en avant, la vidéo du moment ni OsteoFlash. Jusqu'ici ces encarts s'affichaient pour tout le monde et restaient désespérément vides. Un encart les remplace et détaille ce que la formule complète ajoute." },
      { type: 'improvement', text: "L'onglet E-Learning affiche désormais un écran clair si votre formule ne comprend pas OsteoUpgrade. Jusqu'ici la page s'ouvrait quand même et ne listait que les rares formations en accès libre, sans dire pourquoi — ce qui ressemblait davantage à une panne qu'à une limite d'offre." },
      { type: 'improvement', text: "Le bouton « Tests orthos » du formulaire de consultation n'apparaît que si votre formule donne accès à la bibliothèque OsteoUpgrade. L'aide au raisonnement clinique, elle, continue de vous proposer des tests quelle que soit votre formule — vous savez quel test faire, le descriptif détaillé restant réservé à OsteoUpgrade." },
      { type: 'improvement', text: "Vos droits se mettent à jour tout seuls : si vous changez de formule depuis votre espace abonnement, l'application s'aligne dans la demi-heure sans que vous ayez à vous déconnecter et vous reconnecter." },
      { type: 'fix', text: "Message de connexion plus juste : un compte abonné à OsteoUpgrade seul se voyait annoncer un abonnement expiré alors qu'il est bien actif. L'application explique désormais que c'est la formule qui ne couvre pas MyOsteoFlow, et comment y remédier." },
    ],
  },
  {
    version: '1.17.0',
    date: '2026-08-18',
    title: 'Extraire vos données en CSV, à la carte',
    changes: [
      { type: 'feature', text: "Nouvel onglet Paramètres > Données & sécurité > « Export de données » : vos patients, consultations, factures, paiements, charges et immobilisations s'extraient en CSV, ouvrable dans Excel, Numbers ou LibreOffice. Jusqu'ici seule la comptabilité savait s'exporter — le reste de votre base restait prisonnier de l'application." },
      { type: 'feature', text: "Vous cochez exactement ce que vous voulez : d'abord les types de données, puis colonne par colonne. Un fichier CSV par type de données, avec les colonnes utiles déjà cochées pour ne pas repartir d'une page blanche." },
      { type: 'feature', text: "Filtre de période commun à tout l'export, appliqué à la date qui a du sens pour chaque type de données : date de consultation, d'émission de facture, d'encaissement, de dépense. Les dossiers archivés sont exclus sauf si vous demandez à les inclure." },
      { type: 'improvement', text: "Les colonnes contenant des données de santé (anamnèse, examen, antécédents, conseils) portent une pastille « santé » et sont décochées par défaut : un export destiné au comptable ou à un tableur de suivi n'a aucune raison de les embarquer. Si vous en cochez une, l'application rappelle qu'un CSV n'est ni chiffré ni protégé par mot de passe." },
      { type: 'improvement', text: "Les fichiers sont formatés pour Excel en configuration française — séparateur point-virgule, virgule décimale, accents corrects — et les contenus libres ne peuvent pas y être réinterprétés comme des formules." },
    ],
  },
  {
    version: '1.16.0',
    date: '2026-07-30',
    title: 'Savoir enfin combien vous pouvez vous verser',
    changes: [
      { type: 'feature', text: "La page Comptabilité s'organise en trois onglets : « Recettes » (votre analyse de chiffre d'affaires, inchangée), « Charges » et « Ma rémunération ». Jusqu'ici l'application ne connaissait que vos recettes — sans charges, impossible de calculer un bénéfice, donc impossible de vous dire ce que vous pouvez vous verser." },
      { type: 'feature', text: "Onglet Charges : enregistrez vos dépenses professionnelles (loyer, rétrocession, RCP, matériel, comptable, véhicule, télécom, formation…) avec la quote-part réellement professionnelle pour les postes à usage mixte. Deux modes au choix — « Simplifié » pour saisir vos grandes masses annuelles comme sur un prévisionnel comptable, ou « Détaillé » pour la saisie ligne par ligne." },
      { type: 'feature', text: "Onglet Ma rémunération : l'application estime vos cotisations sociales, votre impôt et votre TVA, puis en déduit ce que vous pouvez vous verser. La vue « Ce mois-ci » suit le circuit réel de votre argent — l'Urssaf et la TVA restent provisionnées sur le compte professionnel, l'impôt part avec le virement vers votre compte personnel — et affiche donc le virement brut, la part d'impôt à garder de côté, et le net qui reste vraiment. La vue « Année » donne la projection complète." },
      { type: 'feature', text: "Deux régimes couverts : micro-BNC (cotisations sur le chiffre d'affaires, abattement de 34 %, option pour le versement libératoire) et déclaration contrôlée (cotisations sur le bénéfice réel, avec la nouvelle assiette 2026 et son abattement de 26 %). Le choix de la caisse — régime des indépendants ou Cipav selon votre date d'installation — et l'Acre sont pris en compte. L'impôt suit le barème 2026 complet avec votre foyer fiscal : parts, plafonnement du quotient familial, décote et majoration du parent isolé." },
      { type: 'feature', text: "Frais de véhicule au barème kilométrique officiel (voitures, motos, cyclomoteurs, majoration de 20 % pour l'électrique), avec le montant déductible affiché en direct pendant la saisie. Un garde-fou vous alerte si vous cumulez le barème et des charges de véhicule : le barème couvre déjà carburant, entretien, assurance et dépréciation." },
      { type: 'feature', text: "Immobilisations et amortissements : table de soin, matériel, mobilier, informatique, agencements. Chaque bien est étalé sur sa durée d'usage, au prorata depuis la mise en service, avec sa progression et le montant restant à amortir. L'achat sort de votre trésorerie l'année de l'acquisition, alors que la déduction s'étale — les deux mouvements sont traités séparément." },
      { type: 'feature', text: "Cotisations facultatives Madelin et PER : plafond de déduction calculé, fraction éventuellement non déductible signalée, et économie d'impôt réellement obtenue — donc le coût net de votre effort d'épargne. Point important rendu explicite : ces versements réduisent votre impôt, mais pas vos cotisations Urssaf." },
      { type: 'feature', text: "Simulateur « Et si mon activité changeait ? » : faites varier votre chiffre d'affaires ou votre nombre de consultations par semaine et voyez instantanément l'effet sur votre rémunération, vos cotisations et votre impôt — effets de seuil compris. L'application indique combien vous conservez réellement sur chaque euro gagné en plus. La conversion consultations → recettes s'appuie sur votre panier moyen réel, pas sur un tarif théorique." },
      { type: 'improvement', text: "La TVA est traitée correctement pour les praticiens qui y sont soumis : la TVA collectée n'est plus comptée comme un revenu, la TVA sur les charges est récupérée, et vous êtes alerté à l'approche puis au franchissement des seuils de franchise en base. Le régime utilisé est celui déjà défini dans vos paramètres de facturation : aucune double saisie, et aucun risque que vos factures et vos estimations se contredisent." },
      { type: 'improvement', text: "Nouveau champ « Régularisation Urssaf payée cette année », pour les reliquats d'une année antérieure : ils se déduisent de votre impôt mais pas de l'assiette de vos cotisations. Les forfaits sans décaissement (blanchissage, barème kilométrique) réduisent votre bénéfice sans sortir de votre trésorerie. Des infobulles expliquent chaque notion." },
      { type: 'improvement', text: "La projection annuelle de Ma rémunération est alignée sur celle de la page Objectifs : le rythme est mesuré en jours travaillés écoulés selon vos jours configurés, et non en mois calendaires. Si vos jours travaillés ne sont pas renseignés, l'application vous le signale — toute la projection en dépend." },
    ],
  },
  {
    version: '1.15.2',
    date: '2026-07-23',
    title: 'Correctif d\'affichage dans la messagerie',
    changes: [
      { type: 'fix', text: "Messagerie : sur certaines conversations, l'en-tête débordait horizontalement et il fallait glisser latéralement pour atteindre le bouton « Supprimer la conversation ». La mise en page ne déborde plus." },
    ],
  },
  {
    version: '1.15.1',
    date: '2026-07-22',
    title: 'Correctif du widget Progression en début de semaine',
    changes: [
      { type: 'fix', text: "Widget Progression et page Objectifs : le montant « attendu à ce jour » affichait 0 € le premier jour travaillé d'une semaine, d'un mois ou de l'année (par exemple le lundi, si vous travaillez du lundi au vendredi), car cette journée en cours n'était pas comptée dans le calcul. Elle est désormais bien prise en compte." },
    ],
  },
  {
    version: '1.15.0',
    date: '2026-07-18',
    title: 'MyOsteoFlow arrive au Québec',
    changes: [
      { type: 'feature', text: "Nouveau sélecteur de pays de facturation (🇫🇷 France / 🇨🇦 Québec) dans l'en-tête et dans Paramètres > Profil. Il pilote automatiquement la devise (€/$), le régime de taxes des factures (TVA ou TPS/TVQ) et les identifiants affichés (SIRET → NEQ, RPPS/RPE/RNE → numéro de membre d'association)." },
      { type: 'feature', text: "Facturation Québec : calcul automatique de la TPS (5 %) et de la TVQ (9,975 %) pour les praticiens inscrits, avec ajout des numéros de TPS/TVQ dans les paramètres. Les mentions légales propres à la France (art. 293 B / 261 du CGI, pénalités de retard) n'apparaissent plus sur les factures québécoises." },
      { type: 'improvement', text: "Le téléphone accepte désormais aussi le format nord-américain (ex : 514 123 4567) pour le praticien comme pour les patients, en plus du format français." },
      { type: 'improvement', text: "Les courriers générés par IA (adressage, attestation de consultation) affichent le bon numéro de membre d'association pour les praticiens québécois, au lieu d'un champ RPPS vide." },
      { type: 'improvement', text: "Le widget de complétude du profil s'adapte au pays choisi (NEQ, numéro de membre, N° TPS/TVQ)." },
    ],
  },
  {
    version: '1.14.12',
    date: '2026-07-15',
    title: 'Recherche par date de naissance',
    changes: [
      { type: 'feature', text: "La barre de recherche du haut permet désormais de retrouver un patient par sa date de naissance, au format JJ/MM/AAAA (ex : 12/06/1980), en plus du nom, du téléphone, de l'e-mail et de la profession. La date de naissance s'affiche aussi dans les résultats." },
    ],
  },
  {
    version: '1.14.11',
    date: '2026-07-15',
    title: 'Fiabilisation des accès Premium',
    changes: [
      { type: 'fix', text: "Le widget « Pratique du jour » vérifie désormais correctement votre abonnement avant d'afficher une vidéo." },
      { type: 'improvement', text: "Message plus clair lorsqu'un article de la revue de littérature n'est pas accessible avec votre formule actuelle." },
    ],
  },
  {
    version: '1.14.10',
    date: '2026-07-10',
    title: 'Recherche par profession et fiabilisation des notifications',
    changes: [
      { type: 'feature', text: "La barre de recherche du haut permet désormais de retrouver un patient par sa profession, en plus du nom, du téléphone et de l'e-mail. La profession s'affiche aussi dans les résultats." },
      { type: 'fix', text: "En cliquant sur une notification de message dans la cloche, la conversation concernée s'ouvre directement et la notification se retire à chaque fois (elle est marquée comme lue de façon fiable)." },
    ],
  },
  {
    version: '1.14.9',
    date: '2026-07-10',
    title: 'Fiabilisation de la détection IA et de l’ajout rapide de patient',
    changes: [
      { type: 'fix', text: "Correction d'une erreur intermittente « Erreur lors de la mise à jour » lors de l'ajout au dossier des informations patient détectées depuis l'anamnèse dictée : lorsque l'IA renvoyait plusieurs antécédents sous forme de liste, l'enregistrement échouait." },
      { type: 'improvement', text: "Chaque antécédent détecté par l'IA (médical, chirurgical, traumatique, familial) crée désormais sa propre entrée dans le dossier patient, au lieu d'être regroupé en une seule ligne." },
      { type: 'fix', text: "Lors de l'ajout rapide d'un patient, l'adresse e-mail — ainsi que la profession et le médecin traitant — collée depuis Doctolib est désormais bien enregistrée. Un champ E-mail a été ajouté au formulaire d'ajout rapide." },
    ],
  },
  {
    version: '1.14.8',
    date: '2026-07-09',
    title: 'Clic droit « Coller » dans les champs',
    changes: [
      { type: 'fix', text: "Le clic droit affiche désormais un menu Couper / Copier / Coller / Tout sélectionner dans les champs de saisie (notamment lors de l'import d'une fiche depuis Doctolib). Il n'est plus nécessaire d'utiliser obligatoirement le raccourci clavier Cmd/Ctrl+V pour coller." },
    ],
  },
  {
    version: '1.14.7',
    date: '2026-07-08',
    title: 'Correction de la visite guidée (suite)',
    changes: [
      { type: 'fix', text: "La fenêtre « Quoi de neuf ? » ne s'affiche plus par-dessus la visite guidée lors de la création d'un nouveau cabinet — elle ne se déclenche désormais que pour un cabinet ayant déjà terminé la visite." },
    ],
  },
  {
    version: '1.14.6',
    date: '2026-07-08',
    title: 'Correction de la visite guidée',
    changes: [
      { type: 'fix', text: "La fenêtre de rappel de sauvegarde ne s'affiche plus par-dessus la visite guidée lors de la création d'un nouveau cabinet." },
      { type: 'improvement', text: "Mise à jour du contenu de la visite guidée pour refléter les fonctionnalités actuelles de l'application (tableau de bord, patients, messagerie, sondages, objectifs, paramètres) et ajout de l'étape « Ma journée »." },
    ],
  },
  {
    version: '1.14.5',
    date: '2026-07-08',
    title: 'Renforcement de la sécurité de la messagerie support',
    changes: [
      { type: 'improvement', text: "La messagerie support utilise désormais systématiquement l'authentification par session, en complément du secret partagé existant." },
    ],
  },
  {
    version: '1.14.4',
    date: '2026-07-08',
    title: 'Renforcement de la sécurité des données locales',
    changes: [
      { type: 'improvement', text: "Protection renforcée de la base de données locale contre tout accès depuis un autre programme ou une page web ouverte pendant l'utilisation de l'application." },
      { type: 'fix', text: "Validation renforcée des fichiers joints aux consultations et des tampons de signature." },
    ],
  },
  {
    version: '1.14.3',
    date: '2026-07-08',
    title: 'Renforcement de la sécurité des échanges avec OsteoUpgrade',
    changes: [
      { type: 'improvement', text: "Renforcement de l'authentification entre MyOsteoflow et les serveurs OsteoUpgrade (dictée, aide au raisonnement clinique, contenus premium) : la clé de communication n'est plus intégrée en clair dans le code, et son absence bloque désormais proprement la requête au lieu de se rabattre sur une valeur par défaut." },
      { type: 'fix', text: "Suppression d'un endpoint de configuration de clé OpenAI inutilisé et sans effet." },
    ],
  },
  {
    version: '1.14.2',
    date: '2026-07-07',
    title: 'Correction des mises à jour automatiques sur Windows',
    changes: [
      { type: 'fix', text: "Correction des mises à jour automatiques sur Windows, cassées depuis la v1.13.2 : la mise à jour était détectée mais son téléchargement échouait silencieusement, laissant le bandeau bloqué sur « mise à jour en cours »." },
      { type: 'improvement', text: "En cas d'échec de téléchargement d'une mise à jour, un message d'erreur s'affiche désormais (avec nouvel essai automatique) au lieu d'un bandeau de téléchargement figé." },
      { type: 'fix', text: "Correction de la visibilité des cartes Antécédents (types et points de vigilance) en mode sombre." },
    ],
  },
  {
    version: '1.14.1',
    date: '2026-07-07',
    title: 'Complétude du profil plus visible et patients marqués vus automatiquement',
    changes: [
      { type: 'improvement', text: "Le panneau « Complétez votre profil » s'affiche désormais tout en haut du dashboard, pour ne plus passer inaperçu." },
      { type: 'feature', text: "Dans « Ma journée » (page dédiée et widget du dashboard), cliquer sur le nom d'un patient pour ouvrir sa fiche le marque désormais automatiquement comme vu." },
    ],
  },
  {
    version: '1.14.0',
    date: '2026-07-07',
    title: 'Nouvelle fonctionnalité « Ma journée » et suivi des objectifs par jours travaillés',
    changes: [
      { type: 'feature', text: "Nouvelle fonctionnalité « Ma journée » : préparez l'ordre des patients à voir dans la journée, réorganisez-les à tout moment, marquez un passage vu/à revoir, et accédez directement à la fiche de chaque patient. Un widget dans le bandeau du dashboard affiche la liste avec l'âge et la date/motif de la dernière consultation de chaque patient, en centrant automatiquement le prochain à voir." },
      { type: 'feature', text: "Création rapide de patient directement depuis « Ma journée », avec import par copier-coller depuis Doctolib pour éviter la ressaisie." },
      { type: 'improvement', text: "Widget Progression : affiche désormais le montant réalisé et l'objectif (pas seulement le %), ainsi que le montant attendu à ce jour et l'écart, calculé sur les jours réellement travaillés plutôt que sur les jours calendaires (les week-ends n'inflatent plus artificiellement le retard)." },
      { type: 'feature', text: "Paramètres > Objectifs : sélection précise des jours travaillés (au lieu d'un simple nombre), utilisée pour un calcul plus fidèle de « où vous devriez en être » sur la page Objectifs et le widget dashboard." },
      { type: 'fix', text: "Correction d'un bug d'import Doctolib : le copier-coller ratait le nom et le prénom pour les patientes mariées lorsque Doctolib insère une ligne « né(e) NOM » (nom de naissance) entre le prénom et la ligne sexe/date de naissance." },
      { type: 'fix', text: "Correction de la visibilité en mode sombre des modèles de courrier de la page Communication (texte peu lisible sur fond trop clair)." },
      { type: 'fix', text: "Correction d'un bug d'affichage de la « dernière consultation » dans « Ma journée » qui pouvait indiquer « aujourd'hui » pour une consultation de la veille." },
      { type: 'improvement', text: "Renommage de « Messagerie » en « Messagerie et relances » dans le menu pour rendre plus visible la fonctionnalité de relance des patients inactifs, jusqu'ici difficile à découvrir." },
    ],
  },
  {
    version: '1.13.3',
    date: '2026-07-05',
    title: 'Visibilité et relance des diffusions en échec',
    changes: [
      { type: 'feature', text: "Une diffusion/relance terminée avec des échecs reste maintenant visible dans la messagerie (jusqu'à 3 jours) au lieu de disparaître silencieusement, avec le détail envoyés/échecs et un bouton pour la masquer une fois traitée." },
      { type: 'feature', text: "Bouton « Réessayer » quand une partie des échecs semble due à un problème réseau ou au quota d'envoi quotidien de Gmail — remet ces patients en attente et relance l'envoi immédiatement, sans passer par la base de données." },
      { type: 'improvement', text: "Les emails qui échouent à cause de la limite d'envoi quotidienne de Gmail (« Daily user sending limit exceeded ») sont désormais retentés automatiquement comme les problèmes réseau, au lieu d'être abandonnés définitivement." },
    ],
  },
  {
    version: '1.13.2',
    date: '2026-07-04',
    title: 'Fiabilité de la diffusion en masse',
    changes: [
      { type: 'fix', text: "Diffusion/relance en masse : un email qui échouait à cause d'un problème réseau temporaire (ordinateur endormi, Wi-Fi coupé...) était jusqu'ici abandonné définitivement, sans être renvoyé — au point qu'une diffusion pouvait se terminer avec la majorité des patients jamais contactés, sans avertissement. Ces échecs réseau sont désormais retentés automatiquement (jusqu'à 15 fois, avec un délai croissant), les vrais échecs restant identifiés comme tels." },
      { type: 'fix', text: "Correction d'un cas rare où le lancement immédiat d'une diffusion/relance à la création pouvait se dérouler en même temps qu'un passage du cron automatique, menant à un même lot de patients traité deux fois (compteurs faussés, email envoyé en double)." },
    ],
  },
  {
    version: '1.13.0',
    date: '2026-07-03',
    title: 'Finalisation de consultation par étapes et conseils post-séance personnalisés',
    changes: [
      // Assistant de finalisation
      { type: 'feature', text: 'Le modal « Finaliser la consultation » devient un assistant par étapes : facturation, mode de réception de la facture (email / impression / téléchargement — mémorisé pour chaque patient), conseils post-séance, suivi à J+x, puis relance à venir. Rien à oublier, et la facture est transmise automatiquement selon le mode choisi.' },
      { type: 'feature', text: 'Nouvelle étape « Relance à venir » en fin de consultation : proposez de relancer le patient dans 3, 6 ou 12 mois pour une prochaine consultation, sans passer par la messagerie.' },
      { type: 'feature', text: 'Nouvel onglet « Programmées » dans le panneau de relance : visualisez toutes les relances à venir avec leur échéance, annulez-les ou déclenchez-les immédiatement si besoin.' },
      { type: 'fix', text: 'Une relance programmée devenait obsolète si le patient revenait consulter avant l\'échéance sans que le praticien ne la retouche : elle continuait de courir et pouvait déclencher un email de relance à un patient pourtant revu récemment. Elle est désormais annulée automatiquement dès l\'enregistrement de la nouvelle consultation, sauf reprogrammation explicite.' },
      // Conseils post-séance
      { type: 'feature', text: 'Email de conseils post-séance personnalisable : au lieu d\'un contenu fixe, cochez les conseils adaptés à ce patient parmi une liste organisée par situation (général, douleur aiguë/récente, douleur chronique, signes d\'alerte à surveiller) — seuls les conseils cochés apparaissent dans l\'email envoyé.' },
      { type: 'improvement', text: 'Contenu des conseils post-séance revu pour ne retenir que des recommandations reconnues (rester actif plutôt que repos prolongé, douleur ne veut pas dire dommage, sommeil et stress, signes nécessitant de consulter rapidement…), en retirant les idées reçues sans fondement clinique.' },
    ],
  },
  {
    version: '1.12.0',
    date: '2026-07-03',
    title: 'Relance des patients non vus et diffusion fiabilisée',
    changes: [
      // Relance patients
      { type: 'feature', text: 'Nouveau panneau « Patients inactifs » dans la Messagerie : liste les patients non revus depuis une période choisie (1 mois à 1 an), avec relance en un clic pour un patient précis ou envoi groupé pour tous. Email dédié et personnalisé ; les patients relancés apparaissent ensuite dans une liste « Déjà relancés » jusqu\'à leur retour, avec possibilité de les relancer à nouveau.' },
      { type: 'feature', text: 'Lien de prise de rendez-vous configurable dans les paramètres : proposé dans les emails de relance et, en option, dans la diffusion à tous les patients. Signalé sur le tableau de bord tant qu\'il n\'est pas renseigné.' },
      { type: 'improvement', text: 'Filtre « patients actifs depuis telle date » pour la relance et la diffusion — utile après un changement de cabinet pour ne pas relancer d\'anciens patients d\'une adresse précédente. Réglage mémorisé pour la relance.' },
      { type: 'improvement', text: 'Recherche par nom dans le panneau de relance pour retrouver rapidement un patient précis.' },
      { type: 'feature', text: 'Nouveau widget « Relances patients » sur le tableau de bord, avec accès direct au panneau de relance.' },
      // Diffusion à tous les patients
      { type: 'improvement', text: 'Diffusion à tous les patients : le nombre exact d\'emails qui seront envoyés s\'affiche avant l\'envoi (mis à jour avec les filtres), avec un champ objet personnalisable et un bouton optionnel « Prendre rendez-vous ».' },
      { type: 'improvement', text: 'Les patients partageant la même adresse email (par exemple plusieurs enfants avec l\'email d\'un parent) ne reçoivent plus qu\'un seul email au lieu d\'un par patient, pour la diffusion comme pour la relance.' },
      { type: 'fix', text: 'Correction d\'un bug empêchant l\'envoi d\'email (individuel et diffusion) pour tout praticien ayant configuré ses paramètres SMTP : le mot de passe, chiffré en base, n\'était jamais déchiffré avant l\'envoi, ce qui faisait systématiquement échouer l\'authentification.' },
      // Fiabilité de l'envoi en masse
      { type: 'improvement', text: 'Diffusion et relance en masse : l\'envoi se fait désormais en arrière-plan par lots, avec une connexion SMTP réutilisée au lieu d\'une par email — fini les blocages sur les listes de plusieurs milliers de patients.' },
      { type: 'feature', text: 'Limite d\'envoi de 450 emails par jour (sous le plafond de Gmail) pour préserver l\'envoi des factures et suivis du jour même. Au-delà, l\'envoi reprend automatiquement le lendemain jusqu\'à épuisement de la liste, avec un message clair indiquant le délai estimé et l\'importance de garder l\'application ouverte.' },
      { type: 'improvement', text: 'Une diffusion ou relance en cours, même étalée sur plusieurs jours, est retrouvée à la réouverture de l\'application avec sa progression exacte — évite de la relancer par erreur en double.' },
      { type: 'improvement', text: 'Correction d\'un débordement de la fenêtre de composition (diffusion et nouveau message) pour les messages longs : le contenu défile désormais à l\'intérieur de la fenêtre au lieu de la pousser hors de l\'écran.' },
      // Divers
      { type: 'improvement', text: 'Vérification des mises à jour de l\'application toutes les 15 minutes au lieu de 4 heures — les correctifs arrivent plus vite.' },
    ],
  },
  {
    version: '1.11.9',
    date: '2026-07-02',
    title: 'Revue de littérature en modale, thème modernisé et correctif facturation',
    changes: [
      { type: 'improvement', text: 'Revue de littérature (tableau de bord) : cliquer sur l\'article l\'ouvre désormais directement dans une fenêtre, avec le contenu complet (contexte, méthodologie, résultats, implications, points clés) et l\'indice de confiance T(H)rust Score — plus besoin de repasser par OsteoUpgrade.' },
      { type: 'fix', text: 'Modifier le montant d\'un paiement depuis la fiche patient ou consultation ne mettait à jour que le total de la facture, pas le paiement associé : la comptabilité et les statistiques (réparties par mode de paiement) restaient sur l\'ancien montant. Les deux sont désormais synchronisés.' },
      { type: 'improvement', text: 'Thème visuel modernisé : moins de blanc, couleurs plus présentes, bandeau du haut avec un dégradé bleu/violet, et un vrai bouton pour activer le mode sombre (clair / sombre / système) — le mode sombre a lui aussi été revu pour ne plus tirer sur le noir.' },
    ],
  },
  {
    version: '1.11.8',
    date: '2026-07-01',
    title: 'Fiche d\'exercices IA simplifiée & correctif injection des antécédents',
    changes: [
      { type: 'improvement', text: 'Fiche d\'exercices générée par IA : les trois boutons de fin (Sauvegarder, Télécharger et sauvegarder, Envoyer par mail) sont remplacés par deux boutons clairs — Imprimer et Envoyer par mail. Dans les deux cas, le programme est automatiquement sauvegardé dans le dossier du patient avant l\'action.' },
      { type: 'fix', text: 'Anamnèse — détection IA des antécédents : cliquer sur "Valider tout" pouvait n\'injecter qu\'une partie des antécédents détectés (chirurgical, traumatique, médical, familial) avec un message d\'erreur générique, sans possibilité de réessayer les éléments manquants. Chaque antécédent est désormais traité indépendamment et les éléments en échec restent affichés pour être revalidés.' },
    ],
  },
  {
    version: '1.11.7',
    date: '2026-06-29',
    title: 'Import de patients conforme RGPD',
    changes: [
      { type: 'improvement', text: 'Import de données : l\'import de vos patients depuis un ancien logiciel se fait désormais entièrement sur votre poste. Votre fichier est lu et analysé dans votre navigateur, puis les patients et consultations sont enregistrés directement dans votre base — plus aucune donnée de santé n\'est envoyée par email à notre équipe. Vous restez seul responsable de traitement, conformément au RGPD.' },
      { type: 'improvement', text: 'Import de données : nouvelle correspondance automatique des colonnes (nom, prénom, date de naissance, antécédents, consultations…) avec ajustement manuel et aperçu avant import.' },
    ],
  },
  {
    version: '1.11.6',
    date: '2026-06-24',
    title: 'Suivi en édition de consultation et mises à jour Windows plus fluides',
    changes: [
      { type: 'fix', text: 'Suivi automatisé : il est désormais correctement programmé — ou annulé — lorsque vous l\'activez ou le modifiez en éditant une consultation déjà enregistrée. Auparavant, activer le suivi après coup restait sans effet (aucun email programmé). Le délai part de la date de la consultation.' },
      { type: 'improvement', text: 'Windows : les mises à jour s\'installent désormais en silence et l\'application redémarre toute seule, comme sur Mac — fini l\'assistant d\'installation à dérouler à chaque mise à jour.' },
    ],
  },
  {
    version: '1.11.5',
    date: '2026-06-24',
    title: 'Correctif tampon sur les factures et courriers',
    changes: [
      { type: 'fix', text: 'Le tampon (cachet et signature) configuré dans les paramètres réapparaît correctement en bas des factures et des courriers PDF — il avait disparu suite à la mise à jour précédente.' },
    ],
  },
  {
    version: '1.11.4',
    date: '2026-06-24',
    title: 'Sécurité renforcée',
    changes: [
      { type: 'improvement', text: 'Confidentialité renforcée : l\'accès à vos données de cabinet est désormais strictement limité à votre ordinateur et n\'est plus joignable depuis le réseau local.' },
      { type: 'improvement', text: 'Sécurité : durcissement du service interne de l\'application (protection contre les accès non autorisés aux fichiers).' },
      { type: 'improvement', text: 'Sécurité : les échanges avec votre compte OsteoUpgrade (e-learning, flashcards, support…) utilisent désormais une authentification par session personnelle.' },
    ],
  },
  {
    version: '1.11.1',
    date: '2026-06-23',
    title: 'Correctif dictée vocale sur Mac',
    changes: [
      { type: 'fix', text: 'Dictée vocale : correction d\'un entitlement macOS incorrect qui rendait le microphone silencieux après la mise à jour v1.11.0 sur Mac (l\'application recevait un flux audio vide au lieu d\'une erreur explicite).' },
    ],
  },
  {
    version: '1.11.0',
    date: '2026-06-23',
    title: 'Aide au diagnostic, amélioration interface consultation et mises à jour macOS',
    changes: [
      { type: 'feature', text: 'Aide au diagnostic : après la transcription de l\'anamnèse, l\'application propose de générer des hypothèses de diagnostic, des questions complémentaires et des tests cliniques suggérés. La génération se lance en parallèle de la structuration pour minimiser l\'attente.' },
      { type: 'improvement', text: 'Interface consultation : refonte visuelle complète — mise en page fluide, encarts thématiques, en-tête allégé, fiche patient enrichie, pièces jointes en colonne latérale et suivi/facturation regroupés dans une modale de fin de séance.' },
      { type: 'improvement', text: 'Brouillon enrichi : les cartes d\'anamnèse structurées et les hypothèses cliniques sont maintenant sauvegardées dans le brouillon — plus de perte après mise en veille de l\'ordinateur.' },
      { type: 'fix', text: 'Le loader « Génération des hypothèses en cours… » ne restait plus bloqué à l\'écran après réception des résultats.' },
      { type: 'improvement', text: 'Mises à jour macOS : signature du code et notarisation Apple activées — les mises à jour automatiques fonctionnent désormais sur Mac Apple Silicon (ARM64) et Intel, au même titre que Windows.' },
    ],
  },
  {
    version: '1.10.0',
    date: '2026-06-19',
    title: 'Comptabilité repensée, objectifs en couleurs et tampon sur les courriers',
    changes: [
      // Comptabilité
      { type: 'feature', text: 'Comptabilité : la page adopte le même style moderne que les objectifs — une grande carte dégradée met en avant le chiffre d\'affaires, les consultations et le panier moyen, avec une ventilation par mode de paiement illustrée par des barres proportionnelles.' },
      { type: 'improvement', text: 'Comptabilité : la barre de filtres (Période, Date début, Date fin, Mode de paiement) est compacte et regroupée. Le bouton « Corrections » y est intégré et ouvre l\'éditeur des corrections manuelles juste en dessous.' },
      { type: 'improvement', text: 'Comptabilité — corrections manuelles : l\'ancien grand bloc est remplacé par un éditeur compact. Chaque mois de la période s\'affiche en petite tuile cliquable que l\'on édite sur place, sans encombrer la page.' },
      { type: 'fix', text: 'Comptabilité : sélectionner « Cette année » démarrait par erreur au 31 décembre de l\'année précédente sur certains fuseaux horaires. La période commence désormais correctement au 1er janvier.' },
      // Objectifs
      { type: 'improvement', text: 'Objectifs : les badges de pourcentage et les barres de progression suivent un code couleur clair — vert dès 100 % atteint, ambre à partir de 75 %, neutre en dessous — pour repérer d\'un coup d\'œil les objectifs en avance ou en retard.' },
      // Courriers
      { type: 'improvement', text: 'Courriers générés : votre tampon (configuré dans les paramètres, comme sur les factures) est désormais apposé en bas à droite du PDF. Le pied de page texte qui faisait doublon a été retiré.' },
      { type: 'fix', text: 'Courriers générés : le corps justifié ne déborde plus de la page sur la droite et l\'alignement du bloc destinataire à droite est fiabilisé.' },
      // Anamnèse
      { type: 'improvement', text: 'Anamnèse structurée : une fois la dictée injectée, le contenu s\'affiche directement dans le champ Anamnèse sous forme de cartes thématiques claires (motif, antécédents, histoire de la plainte…) au lieu d\'un bloc de texte brut. Les sections sont conservées et réapparaissent sur les consultations enregistrées et passées.' },
      { type: 'improvement', text: 'Anamnèse structurée : nouveau code couleur sémantique — le rouge et le vert sont désormais réservés aux drapeaux (red flags), le reste des sections adopte des teintes neutres pour ne pas noyer l\'information importante.' },
    ],
  },
  {
    version: '1.9.0',
    date: '2026-06-19',
    title: 'Multi-cabinet, navigation repensée et consultation sans quitter la fiche patient',
    changes: [
      // Multi-cabinet
      { type: 'feature', text: 'Multi-cabinet : créez autant de cabinets que vous souhaitez depuis le menu « Changer de cabinet » (en-tête). Chaque cabinet dispose de ses propres coordonnées, données patients, consultations et comptabilité. Basculez d\'un cabinet à l\'autre en un clic ; vos données sont strictement cloisonnées par défaut.' },
      { type: 'feature', text: 'Multi-cabinet — partage sélectif : activez la mise en commun des données par catégorie (Patients → Consultations → Comptabilité). Un partage partiel est possible : par exemple partager le carnet de patients tout en gardant les consultations et la comptabilité séparées.' },
      { type: 'feature', text: 'Multi-cabinet — suppression : supprimez un cabinet secondaire vide depuis le même dialog. Par sécurité, la suppression est refusée si le cabinet contient des dossiers patients ou s\'il s\'agit du dernier cabinet ou du cabinet actif.' },
      // Navigation patient
      { type: 'feature', text: 'Fiche patient : la page est restructurée en trois onglets — Dossier (coordonnées, antécédents, exercices, statistiques), Consultations (historique complet) et Factures (toutes les factures du patient avec téléchargement PDF). Plus besoin de faire défiler un écran surchargé.' },
      { type: 'feature', text: 'Consultation sans navigation : cliquer sur « Voir » dans la timeline d\'un patient ouvre désormais un modal complet — contenu clinique (anamnèse, examen, conseils), exercices conseillés, résultat du questionnaire J+7 et éditeur de paiement. Vous ne quittez plus la fiche patient.' },
      { type: 'feature', text: 'Facture sans navigation : cliquer sur une facture (depuis la fiche patient ou depuis l\'onglet global Consultations) ouvre un modal complet — détails, statut modifiable en place, paiements modifiables, impression, téléchargement PDF et envoi par email.' },
      // UX improvements
      { type: 'improvement', text: 'Patientes : le badge de genre « Femme » passe en violet pour le distinguer du bleu « Homme » au premier coup d\'œil (fiche patient, tableau des patients, consultations, factures).' },
      { type: 'improvement', text: 'Anamnèse dictée : un bouton « Effacer » permet de repartir de zéro sans rechargement. Le brouillon est maintenant rattaché à chaque patient séparément — changer de patient efface le brouillon du patient précédent plutôt que de le contaminer.' },
      { type: 'improvement', text: 'Rappels de sauvegarde : un bouton dédié apparaît à côté de la cloche dans l\'en-tête pour ouvrir la fenêtre de sauvegarde à tout moment. Une notification desktop peut être envoyée chaque jour à l\'heure de votre choix (configurable dans Paramètres → Données & sécurité).' },
      { type: 'improvement', text: 'Paramètres : la navigation passe à deux niveaux dans un panneau latéral inspiré de macOS — Compte, Cabinet, Pratique, Données & sécurité. Plus de sous-onglets empilés : chaque section est clairement identifiée et accessible en un clic.' },
      { type: 'improvement', text: 'Paramètres : « Import de données » est déplacé dans la section « Données & sécurité », aux côtés de la sauvegarde et de la restauration.' },
      { type: 'improvement', text: 'Interface : le bouton « Déconnexion » quitte la barre latérale et rejoint le menu déroulant du cabinet dans l\'en-tête. La barre reste ainsi centrée sur la navigation clinique.' },
      { type: 'improvement', text: 'Courriers générés : le corps de la lettre est maintenant justifié et le bloc destinataire est aligné à droite, conformément aux standards du courrier médical.' },
      // Fixes
      { type: 'fix', text: 'Consultation : le brouillon ne ressurgissait plus après validation — une sauvegarde automatique différée pouvait écraser la suppression du brouillon si elle s\'exécutait après l\'enregistrement final.' },
      { type: 'fix', text: 'Widget support : la pastille rouge de notification ne disparaissait pas quand l\'admin marquait un ticket comme résolu. Elle s\'efface maintenant correctement dès la prochaine synchronisation.' },
      { type: 'fix', text: 'Tour d\'accueil : les zones mises en évidence apparaissaient en noir au lieu de laisser passer le contenu en dessous. Problème de z-index entre Driver.js et les composants de l\'interface, corrigé.' },
    ],
  },
  {
    version: '1.8.0',
    date: '2026-06-12',
    title: 'Mentions @ec / @tech, antécédents assouplis, démarrage fiabilisé — merci les bêta-testeurs !',
    changes: [
      { type: 'feature', text: 'Mentions intelligentes dans l\'examen clinique : tapez @ec suivi d\'une région (ex: @ecgenou, @ecepaule) pour faire apparaître une liste déroulante des tests orthopédiques de cette zone. Cliquez un test, indiquez Positif / Négatif / Incertain, et le résultat s\'insère automatiquement dans le champ. Navigation au clavier (flèches, Entrée, Échap).' },
      { type: 'feature', text: 'Mes techniques : tapez @tech suivi d\'une région pour insérer vos techniques personnelles en un clic. Créez et gérez votre bibliothèque de techniques (et de tests personnalisés) dans Paramètres → Contenu clinique. Les listes sont triées par fréquence d\'utilisation : vos techniques favorites remontent en premier.' },
      { type: 'feature', text: 'Recommandé par : en plus de la recherche d\'un patient référent, vous pouvez maintenant indiquer une source — Médecin, Internet, Réseaux sociaux, Bouche à oreille, ou Autre avec un champ libre pour préciser.' },
      { type: 'improvement', text: 'Antécédents — âge de début : l\'âge peut désormais être saisi en années, en mois ou en jours, indispensable pour les nourrissons (ex: « depuis l\'âge de 3 mois »).' },
      { type: 'improvement', text: 'Antécédents — date de début : plus besoin de saisir une date complète. Une année seule (2019), un mois et une année (05/2019) ou une date complète (12/05/2019) sont acceptés.' },
      { type: 'improvement', text: 'Antécédents : les boutons de catégorie (Médicaux, Traumatiques, Chirurgicaux, Familiaux) sont visibles dès l\'ouverture de la fiche patient, même sans antécédent existant.' },
      { type: 'improvement', text: 'Le champ « Examen clinique et manipulations » est renommé « Examen clinique et traitement ».' },
      { type: 'improvement', text: 'Tableau de bord : le widget de progression des objectifs remonte juste sous la bannière d\'accueil pour une visibilité immédiate.' },
      { type: 'improvement', text: 'OsteoFlash : la question reste affichée quand vous révélez la réponse — fini la gymnastique mentale pour se souvenir de ce qui était demandé.' },
      { type: 'fix', text: 'Messagerie : suppression du « Bonjour prénom nom » ajouté automatiquement au début des emails — votre message part désormais exactement tel que vous l\'avez écrit (envoi individuel et diffusion).' },
      { type: 'fix', text: 'E-learning : la progression des cours suivis dans MyOsteoFlow est désormais correctement synchronisée avec OsteoUpgrade quand vous marquez une sous-partie comme terminée.' },
      { type: 'fix', text: 'Paramètres cabinet : le champ SIRET accepte maintenant les numéros SIREN (9 chiffres) et SIRET (14 chiffres) avec un contrôle de format clair.' },
      { type: 'fix', text: 'Téléphone patient : validation stricte du format français — 10 chiffres (06 12 34 56 78) ou format international (+33 6 12 34 56 78).' },
      { type: 'improvement', text: 'Messagerie : les libellés « adresse email personnelle » deviennent « adresse email dédiée » pour mieux refléter l\'usage professionnel recommandé.' },
      { type: 'fix', text: 'Mises à jour Windows : le raccourci bureau est recréé à chaque mise à jour — fini l\'erreur « l\'élément auquel ce raccourci renvoie a été modifié ou déplacé ».' },
      { type: 'improvement', text: 'Mises à jour : après avoir cliqué « Redémarrer et mettre à jour », l\'application se relance automatiquement une fois l\'installation terminée.' },
      { type: 'fix', text: 'Démarrage : si le port de l\'application est occupé (processus précédent mal fermé, autre logiciel), MyOsteoFlow bascule automatiquement sur un port libre au lieu de ne pas démarrer.' },
      { type: 'improvement', text: 'Démarrage : en cas de problème, un message d\'erreur clair s\'affiche avec des suggestions (redémarrer, vérifier l\'antivirus) au lieu d\'une fermeture silencieuse. L\'écran de chargement affiche aussi des messages de patience lors des démarrages longs (migration de données, analyse antivirus après mise à jour).' },
    ],
  },
  {
    version: '1.7.0',
    date: '2026-06-07',
    title: 'OsteoFlash — Flashcards spaced repetition & justification EBP des fiches',
    changes: [
      { type: 'feature', text: 'OsteoFlash : nouveau widget de révision par flashcards sur le tableau de bord. Révisez les thèmes cliniques (Lombalgie, Épaule…) avec un système de répétition espacée (algorithme SM-2) — 4 niveaux de difficulté (Oublié, Difficile, Bien, Facile), barre de progression, et re-queue automatique des cartes oubliées en session. Réservé aux abonnés Premium.' },
      { type: 'feature', text: 'OsteoFlash — Deck Épaule : 121 questions-réponses réparties en 21 modules (épidémiologie, anatomie, diagnostic différentiel, tests cliniques EBP, imagerie, tendinopathie de la coiffe, capsulite rétractile, instabilité, SLAP, arthrose GH, syndrome myofascial, thérapie manuelle, pharmacologie, cas cliniques intégratifs…).' },
      { type: 'feature', text: 'Justification EBP des fiches d\'exercices : un bouton (icône flacon) apparaît désormais sur chaque fiche générée par IA. Il affiche la justification clinique complète rédigée par l\'IA à l\'attention du praticien (protocole choisi, bases scientifiques, niveau de preuve).' },
      { type: 'fix', text: 'Fiches d\'exercices IA : correction du champ de sauvegarde de la justification EBP — les fiches créées avant cette version n\'affichaient pas le bouton de justification, ce qui est désormais corrigé.' },
      { type: 'improvement', text: 'OsteoFlash : redesign visuel complet du widget — thème violet, boutons d\'évaluation avec emojis, barre de progression, écran de fin de session, et skeleton de chargement.' },
    ],
  },
  {
    version: '1.6.2',
    date: '2026-06-04',
    title: 'Ressources PDF dans les cours, noms en majuscules & mise à jour macOS',
    changes: [
      { type: 'fix', text: 'E-learning : les ressources PDF attachées aux sous-parties des cours s\'affichent désormais correctement et sont téléchargeables depuis le lecteur de cours.' },
      { type: 'improvement', text: 'Patients : les noms de famille sont automatiquement mis en majuscules lors de la saisie (création et modification). Les patients déjà enregistrés sont mis à jour rétroactivement.' },
      { type: 'improvement', text: 'Structuration de l\'anamnèse : libellé d\'attente neutralisé en « Structuration de l\'anamnèse en cours… ».' },
      { type: 'fix', text: 'Mise à jour macOS (Apple Silicon) : le flux d\'installation ferme désormais l\'application avant que vous ne remplaciez la nouvelle version dans Applications, ce qui évite le blocage du remplacement quand l\'ancienne version est encore ouverte.' },
    ],
  },
  {
    version: '1.6.1',
    date: '2026-06-03',
    title: 'Correctif : génération de fiches d\'exercices par IA (erreur 502)',
    changes: [
      { type: 'fix', text: 'Génération de fiches d\'exercices par IA : correction d\'une erreur 502 qui pouvait survenir sur les programmes les plus complets. Le délai d\'attente du service était trop court pour les générations longues ; il a été allongé pour laisser le temps à l\'IA de répondre.' },
    ],
  },
  {
    version: '1.6.0',
    date: '2026-06-03',
    title: 'Génération de fiches d\'exercices par IA & bibliothèque de tests orthopédiques',
    changes: [
      { type: 'feature', text: 'Génération de fiches d\'exercices par IA : nouveau bouton "Exercices par IA" dans le formulaire de consultation. L\'IA sélectionne et justifie des exercices de rééducation adaptés au profil du patient (âge, genre, activité sportive, antécédents, diagnostic, niveau) à partir de la base OsteoUpgrade. Export PDF et envoi par email directement depuis la fenêtre de prévisualisation.' },
      { type: 'feature', text: 'PDF d\'exercices : photos agrandies, retour à la ligne automatique sur toutes les zones de texte (description, justification IA, notes), signature "MyOsteoFlow".' },
      { type: 'feature', text: 'Bibliothèque de tests orthopédiques : nouveau bouton "Tests orthos" à côté du champ Examen clinique. Parcourez les 116 tests de la base OsteoUpgrade par région (Épaule, Genou, Lombaire…) ou par cluster EBP validé (Laslett, Wainner, Cook, Sutlive…). Sélectionnez les tests effectués, indiquez Positif / Négatif / Incertain, puis injectez automatiquement les résultats dans le champ Examen.' },
      { type: 'feature', text: 'Clusters de tests : mode "Clusters" dans le picker — sélectionnez tous les tests d\'un cluster en un clic. À l\'injection, les tests sont regroupés sous leur cluster ("Cluster réalisé : Cluster de Laslett") pour une traçabilité EBP claire.' },
      { type: 'improvement', text: 'Recherche de tests insensible aux accents et à la casse : "epaule" trouve "Épaule", "cephalee" trouve "Céphalées".' },
      { type: 'improvement', text: 'Boutons d\'action clinique mis en valeur avec des couleurs distinctives : Topographie (bleu), Tests orthos (vert), Exercices (violet), Exercices par IA (fuchsia).' },
    ],
  },
  {
    version: '1.5.3',
    date: '2026-06-01',
    title: 'Correctif : diffusions bloquantes au premier login',
    changes: [
      { type: 'fix', text: 'Premier login : les diffusions n\'apparaissent plus par-dessus les CGU et la visite guidée. Elles s\'affichent désormais uniquement une fois l\'onboarding terminé.' },
    ],
  },
  {
    version: '1.5.2',
    date: '2026-05-31',
    title: 'Correctif : envoi du récapitulatif comptable',
    changes: [
      { type: 'fix', text: 'Envoi du récapitulatif comptable : correction d\'une erreur d\'authentification SMTP qui empêchait l\'envoi du PDF comptable pour les utilisateurs ayant configuré un mot de passe d\'application Gmail.' },
    ],
  },
  {
    version: '1.5.1',
    date: '2026-05-30',
    title: 'Correctifs : page d\'accueil, diffusions & affichage des annonces',
    changes: [
      { type: 'fix', text: 'Page d\'accueil au lancement : l\'application ouvre désormais le Dashboard au lieu de la liste des patients.' },
      { type: 'fix', text: 'Synchronisation des diffusions : les annonces supprimées disparaissent correctement et les nouvelles apparaissent immédiatement (correction d\'un cache qui figeait la liste).' },
      { type: 'fix', text: 'Affichage des annonces : la fenêtre d\'une diffusion ouverte depuis la cloche de notifications ne dépasse plus de l\'écran.' },
    ],
  },
  {
    version: '1.5.0',
    date: '2026-05-30',
    title: 'E-Learning intégré, Communication IA, Tests orthos, Étiopathes & refonte interface',
    changes: [
      { type: 'feature', text: 'Module E-Learning : retrouvez toutes vos formations OsteoUpgrade directement dans MyOsteoFlow — liste complète des cours avec votre progression, lecteur intégré chapitre par chapitre et barre de progression synchronisée dans le widget du tableau de bord.' },
      { type: 'feature', text: 'Module Communication — Génération de courriers par IA : rédigez des courriers patients en quelques secondes (compte-rendu, courrier médecin traitant…) grâce à un panel dédié. Sélecteur de patient et de consultation, templates prédéfinis, IA génère le contenu, mise en page structurée (expéditeur/destinataire/objet/formule de clôture) et export PDF.' },
      { type: 'feature', text: 'Suggestions de tests orthopédiques par IA : nouveau bouton "Tests orthos" dans le formulaire de consultation — entrez le motif et l\'IA propose les tests cliniques les plus adaptés, avec leur interprétation et leur pertinence, directement insérables dans la consultation.' },
      { type: 'feature', text: 'Support complet des Étiopathes : nouveaux champs RPE et RNE dans les paramètres (remplacent le numéro RPPS) ; le titre professionnel s\'adapte automatiquement à la profession sélectionnée ; les numéros RPE et RNE apparaissent sur toutes les factures, ordonnances d\'exercices, emails de suivi et courriers générés.' },
      { type: 'feature', text: 'Tableau de bord OsteoUpgrade : widget "Revue de littérature" (dernier article) + widget "Nouveauté" (formation mise en avant avec progression) encadrent la vidéo de pratique du jour.' },
      { type: 'feature', text: 'Alerte anniversaire : une bannière apparaît automatiquement sur la fiche patient et lors de la création d\'une consultation le jour de l\'anniversaire du patient.' },
      { type: 'feature', text: 'Broadcasts en temps réel : les annonces publiées par l\'équipe OsteoUpgrade s\'affichent dans la cloche de notifications avec mise à jour automatique.' },
      { type: 'feature', text: 'Widget support flottant : bouton d\'aide déplaçable accessible depuis toutes les pages pour envoyer un ticket directement depuis l\'application.' },
      { type: 'feature', text: 'Widget « Complétez votre profil » sur le tableau de bord : barre de progression et liste des informations manquantes (profil, cabinet, facturation, email, objectifs) avec accès direct à chaque section. Disparaît automatiquement une fois le profil complet à 100%.' },
      { type: 'improvement', text: 'Interface unifiée : Patients et Consultations regroupés sur une seule page avec onglets ; Sondages et Messagerie fusionnés en une section Communication.' },
      { type: 'improvement', text: 'Import CSV : nouvelle étape 2 pour envoyer le fichier brut au support pour transformation et réimport propre.' },
      { type: 'improvement', text: 'Montants et modes de paiement éditables inline dans la ligne de consultation (icône crayon + pill cliquable).' },
      { type: 'improvement', text: 'Âge du patient affiché à côté de la date de naissance dans la fiche de consultation (ex : "12 mars 1990 · 35 ans").' },
      { type: 'fix', text: 'Recherche patient insensible aux accents : "epaule" trouve désormais "épaule" et inversement.' },
      { type: 'fix', text: 'Synchronisation de la progression OsteoUpgrade : utilise l\'email de licence en priorité pour un suivi correct même si l\'email praticien diffère.' },
    ],
  },
  {
    version: '1.4.0',
    date: '2026-05-30',
    title: 'Complétude du profil, motifs intelligents & nouveautés',
    changes: [
      { type: 'feature', text: 'Nouveau widget « Complétez votre profil » sur le tableau de bord : barre de progression et liste des informations manquantes (profil, cabinet, facturation, email, objectifs) avec accès direct à chaque section. Il disparaît une fois le profil complet à 100%.' },
      { type: 'feature', text: 'Statistiques : détection des motifs de consultation par mots-clés. Un motif comme « Lombalgie + Cervicalgie » est désormais comptabilisé dans les deux catégories, avec 22 catégories cliniques reconnues automatiquement.' },
      { type: 'feature', text: 'Comptabilité : nouvelle section « Corrections manuelles (CA corrigé) » pour ajouter un chiffre d\'affaires non facturé par mois. Les corrections se propagent au total de la comptabilité, aux objectifs et aux statistiques.' },
      { type: 'feature', text: 'Cloche de notifications : nouvelle rubrique « Nouveautés » qui vous signale les dernières fonctionnalités dès leur sortie.' },
      { type: 'feature', text: 'Patients archivés : possibilité de désarchiver un patient (réactivation) depuis la liste et la fiche patient.' },
      { type: 'improvement', text: 'Visite guidée enrichie et mise à jour avec les nouveaux modules (Communication, E-Learning, widget de complétude, support).' },
      { type: 'fix', text: 'Factures étiopathes : correction de l\'affichage des numéros RPE et RNE qui débordaient sous le bandeau de couleur.' },
      { type: 'fix', text: 'Statistiques : correction de l\'affichage des barres du diagramme de chiffre d\'affaires mensuel.' },
    ],
  },
  {
    version: '1.3.4',
    date: '2026-05-28',
    title: 'Factures multi-professions & corrections',
    changes: [
      { type: 'feature', text: 'Nouveau champ Profession dans les paramètres (Ostéopathe, Chiropracteur, Étiopathe, Autre) avec sélection du régime TVA — la mention légale en pied de facture s\'adapte automatiquement (art. 261-4-1° CGI, art. 293 B CGI ou TVA 20% avec détail HT/TVA/TTC).' },
      { type: 'fix', text: 'Suppression du libellé "Consultation ostéopathique" codé en dur dans les factures PDF et la page détail — le type de séance défini par le praticien s\'affiche à la place.' },
      { type: 'fix', text: 'Correction du débordement du nom de ville dans l\'en-tête du PDF lorsque la ville est longue (ex. Saint-Germain-en-Laye).' },
      { type: 'fix', text: 'Onglet Sondages : le délai affiché (J+7, J+14…) reflète désormais le paramètre configuré par le praticien au lieu d\'être fixé à J+7.' },
    ],
  },
  {
    version: '1.3.3',
    date: '2026-05-27',
    title: 'Import CSV enrichi',
    changes: [
      { type: 'feature', text: 'Import CSV : support des colonnes Notes et Activité sportive lors de l\'import de patients.' },
    ],
  },
  {
    version: '1.3.2',
    date: '2026-05-26',
    title: 'Refonte dashboard & météo',
    changes: [
      { type: 'feature', text: 'Refonte complète du tableau de bord avec widgets personnalisables (chiffre d\'affaires, prochain rendez-vous, statistiques clés).' },
      { type: 'feature', text: 'Météo dans l\'en-tête avec prévisions 6 jours et recherche de ville par code postal.' },
      { type: 'improvement', text: 'Bouton "Nouvelle consultation" repositionné sous le message d\'accueil du dashboard.' },
      { type: 'fix', text: 'Correction de boucles infinies de re-render dans le Header et le module de messagerie.' },
      { type: 'fix', text: 'Correction de l\'affichage des pièces jointes Resend et du clignotement de la liste patients.' },
      { type: 'fix', text: 'Correction du hook useDebounceCallback qui générait une nouvelle référence à chaque render.' },
    ],
  },
  {
    version: '1.3.1',
    date: '2026-05-26',
    title: 'Correctif programme d\'exercices',
    changes: [
      { type: 'fix', text: 'Correction de l\'erreur au clic sur "Nouveau programme d\'exercices" quand des exercices n\'ont pas de région ou de type défini.' },
    ],
  },
  {
    version: '1.3.0',
    date: '2026-05-26',
    title: 'Détection IA des antécédents et module exercices',
    changes: [
      { type: 'feature', text: 'La dictée de l\'anamnèse détecte automatiquement les antécédents chirurgicaux, traumatiques, médicaux (traitements inclus) et familiaux, en plus des champs patient (métier, sport, médecin traitant, grossesse).' },
      { type: 'feature', text: 'Chaque information détectée par l\'IA s\'affiche avec un bouton ✓ (accepter) et ✕ (ignorer) individuel, plus "Valider tout" et "Tout ignorer" quand plusieurs champs sont en attente.' },
      { type: 'feature', text: 'Le bouton d\'injection applique désormais aussi les antécédents et champs patient détectés, pas uniquement l\'anamnèse structurée.' },
      { type: 'feature', text: 'Les antécédents acceptés s\'affichent immédiatement dans la colonne gauche de la consultation, sans recharger la page.' },
      { type: 'feature', text: 'Les cartes d\'antécédents utilisent un code couleur par type (chirurgical, traumatique, médical, familial), identique aux boutons de création.' },
      { type: 'feature', text: 'Module exercices : ajout des champs cible nerveuse et progression/régression dans le programme ; envoi par email PDF et téléchargement direct.' },
      { type: 'improvement', text: 'Limite d\'enregistrement de la dictée portée à 10 minutes (alerte à 9 min).' },
      { type: 'improvement', text: 'Viewer PDF affiché en ligne dans l\'application (plus de téléchargement forcé).' },
      { type: 'fix', text: 'Correction de l\'erreur dans le programme d\'exercices lors de l\'ouverture du sélecteur de fréquence.' },
    ],
  },
  {
    version: '1.1.7',
    date: '2026-05-20',
    title: 'Dictée vocale gratuite via Whisper local',
    changes: [
      { type: 'fix', text: 'Dictée dans l\'app bureau : remplacement de webkitSpeechRecognition (incompatible Electron) par Whisper Base via Transformers.js — fonctionne 100 % en local, sans clé API ni abonnement.' },
      { type: 'improvement', text: 'Premier lancement : téléchargement automatique du modèle Whisper (~77 Mo). Ensuite tout reste en cache local, pas de connexion requise.' },
    ],
  },
  {
    version: '1.1.6',
    date: '2026-05-20',
    title: 'Correctifs images et dictée vocale',
    changes: [
      { type: 'fix', text: 'Images (logos) : désactivation de l\'optimisation Next.js pour les servir directement depuis les fichiers statiques — résout les images cassées dans l\'app packagée.' },
      { type: 'fix', text: 'Dictée vocale : ajout du gestionnaire de vérification de permission (setPermissionCheckHandler) en plus de la demande, et déclaration NSSpeechRecognitionUsageDescription sur macOS.' },
    ],
  },
  {
    version: '1.1.5',
    date: '2026-05-20',
    title: 'Correctif dictée vocale et logo',
    changes: [
      { type: 'fix', text: 'Dictée vocale : correction de la boucle infinie "reconnexion en cours" dans l\'app packagée — Electron n\'accordait pas l\'accès au microphone silencieusement.' },
      { type: 'fix', text: 'Logo bundlé directement dans le build Next.js — résout définitivement l\'image cassée sur macOS ARM64.' },
    ],
  },
  {
    version: '1.1.4',
    date: '2026-05-20',
    title: 'Correctif définitif du logo sur macOS',
    changes: [
      { type: 'fix', text: 'Logo bundlé directement dans le build Next.js (import statique) — résout définitivement l\'image cassée dans la sidebar, l\'écran de connexion et l\'écran PIN sur macOS ARM64.' },
    ],
  },
  {
    version: '1.1.3',
    date: '2026-05-20',
    title: 'Correctif logo dans la sidebar et écrans de connexion',
    changes: [
      { type: 'fix', text: 'Le logo s\'affiche correctement dans la sidebar, l\'écran de connexion et l\'écran PIN sur macOS (le serveur Electron sert maintenant les fichiers statiques directement).' },
    ],
  },
  {
    version: '1.1.2',
    date: '2026-05-20',
    title: 'Correctifs logo, fenêtre et icône Mac',
    changes: [
      { type: 'fix', text: 'Logo de l\'application affiché correctement sur l\'écran de connexion et l\'écran PIN (remplace l\'icône cœur générique).' },
      { type: 'fix', text: 'Image du logo visible dans la sidebar (le dossier public/ est maintenant inclus dans le build Electron).' },
      { type: 'improvement', text: 'La fenêtre peut être déplacée en cliquant-glissant depuis la zone du logo dans la sidebar sur macOS.' },
    ],
  },
  {
    version: '1.1.1',
    date: '2026-05-20',
    title: 'Correctifs icône, mise à jour Mac et build',
    changes: [
      { type: 'fix', text: 'Icône de l\'application corrigée sur macOS (logo Osteoflow au lieu de l\'icône Electron par défaut).' },
      { type: 'improvement', text: 'Sur macOS, la notification de mise à jour propose désormais un lien de téléchargement direct du DMG au lieu d\'un bouton de redémarrage non fonctionnel.' },
      { type: 'fix', text: 'Correction du script d\'installation Gatekeeper (.command) absent du DMG dans la version précédente.' },
    ],
  },
  {
    version: '1.1.0',
    date: '2026-05-20',
    title: 'Dictée IA, arbres décisionnels, pièces jointes et refonte identité',
    changes: [
      // ── Nouvelles fonctionnalités ──
      { type: 'feature', text: 'Dictée intelligente de l\'anamnèse : enregistrez vocalement et laissez Claude structurer le texte automatiquement (motif + anamnèse en Markdown). Reconnexion automatique en cas de coupure réseau.' },
      { type: 'feature', text: 'Pièces jointes dans la messagerie : joignez des fichiers (PDF, images, documents) à vos emails patients ; visualisez et téléchargez les pièces jointes reçues directement dans la conversation.' },
      { type: 'feature', text: 'Arbre décisionnel cervicalgie : algorithme clinique complet (myélopathie, radiculopathie, tension musculaire, spondylarthrite) avec tests interactifs et conseils exportables.' },
      { type: 'feature', text: 'Arbre décisionnel lombalgie v2 : algorithme enrichi avec tests cliniques interactifs, recommandations basées sur les données probantes (AAFP 2025), conseils exportables et insertion directe dans la consultation.' },
      { type: 'feature', text: 'Délai de relance configurable par consultation : choisissez le nombre de jours avant l\'email de suivi J+X directement dans le formulaire (plus seulement le réglage global J+7).' },
      { type: 'feature', text: 'Visite guidée interactive au premier démarrage : 15 étapes couvrant toutes les fonctionnalités, relançable à tout moment via le bouton ? dans l\'en-tête.' },
      { type: 'feature', text: 'Rappel de sauvegarde intelligent : notification automatique si aucune sauvegarde n\'a été effectuée depuis 14 jours, avec téléchargement en un clic.' },
      { type: 'feature', text: 'Flux d\'acceptation des CGU et politique de confidentialité au premier lancement, avec onglet légal dédié dans les paramètres.' },
      // ── Améliorations ──
      { type: 'improvement', text: 'Rendu Markdown dans toutes les vues de consultation : le texte structuré par l\'IA (gras, paragraphes) s\'affiche correctement dans la fiche, le panneau des consultations précédentes et la timeline patient.' },
      { type: 'improvement', text: 'Notes du patient visibles pendant la consultation : les notes personnelles sont affichées dans le panneau latéral lors de la saisie d\'une séance.' },
      { type: 'improvement', text: 'Premiers démarrages : CGU → visite guidée → rappel sauvegarde s\'affichent dans l\'ordre sans se superposer.' },
      { type: 'improvement', text: 'Installation Mac Apple Silicon : le DMG inclut "Ouvrir Osteoflow.command" — double-cliquez pour retirer automatiquement le blocage Gatekeeper.' },
      { type: 'improvement', text: 'Redimensionnement automatique des zones de texte lors de l\'insertion programmatique (arbres décisionnels, dictée IA).' },
      { type: 'improvement', text: 'CGU v1.1 : section ajoutée sur la dictée IA et le traitement des données vocales via le proxy Osteoupgrade / Anthropic.' },
      { type: 'improvement', text: 'Identité visuelle : renommage MyOsteoFlow, police calligraphique dans la sidebar, icône de l\'application sur la page de connexion.' },
      // ── Correctifs ──
      { type: 'fix', text: 'Restauration de sauvegarde : corrige l\'erreur "database disk image is malformed" — la connexion est fermée et les fichiers WAL/SHM supprimés avant d\'écrire le fichier restauré.' },
      { type: 'fix', text: 'Messagerie : les caractères accentués français (é, è, à, ê, ë…) s\'affichent correctement dans les emails reçus en ISO-8859-1 / Windows-1252. Bouton Resync pour corriger les messages déjà importés.' },
      { type: 'fix', text: 'Dictée vocale : le transcript n\'est plus effacé lors d\'une reconnexion automatique après coupure réseau (réécriture avec refs stables).' },
      { type: 'fix', text: 'Arbre lombalgie : la durée aiguë ne remplace plus le diagnostic spécifique déjà établi.' },
      { type: 'fix', text: 'Dropdown "adressé par" : s\'affiche correctement via un portal React (n\'était plus visible dans les formulaires imbriqués).' },
      { type: 'fix', text: 'Proxy d\'authentification Osteoupgrade routé via l\'API Next.js pour éviter les erreurs CORS en développement.' },
    ],
  },
  {
    version: '1.0.53',
    date: '2026-05-04',
    title: 'Correction suppression des types de séance',
    changes: [
      { type: 'fix', text: 'La suppression d\'un type de séance fonctionnait pas à cause d\'une contrainte SQLite (foreign key) — remplacée par une désactivation douce qui préserve l\'historique des consultations existantes' },
    ],
  },
  {
    version: '1.0.52',
    date: '2026-05-04',
    title: 'Gestion des types de séance et facturation améliorée',
    changes: [
      { type: 'improvement', text: 'Paramètres > Facturation : les types de séance peuvent maintenant être modifiés (édition inline) et supprimés' },
      { type: 'improvement', text: 'Formulaire de consultation : le type de séance est désormais sélectionnable directement dans l\'encart Facturation, avec le montant et le mode de paiement' },
    ],
  },
  {
    version: '1.0.51',
    date: '2026-04-23',
    title: 'Correctifs brouillon, import patient et recherche multi-mots',
    changes: [
      { type: 'fix', text: 'Le brouillon de consultation est bien supprimé après enregistrement : plus de bannière "Consultation en cours" proposant de reprendre une séance déjà facturée' },
      { type: 'fix', text: 'Import patient : détection du nom, prénom et genre même quand "Mme" ou "Mr" est absent, en se basant sur le marqueur "F," ou "H," qui précède la date de naissance' },
      { type: 'improvement', text: 'Recherche multi-mots dans les barres de recherche patient (dashboard, liste patients, picker "adressé par", nouvelle conversation) : "Martin Dupont" trouve désormais un patient dont le prénom est Martin et le nom Dupont' },
    ],
  },
  {
    version: '1.0.50',
    date: '2026-04-18',
    title: 'Topographie Osteoupgrade, saisie PIN clavier et reprise de consultation',
    changes: [
      { type: 'feature', text: 'Panneau Topographie dans les consultations : affiche les vraies données Osteoupgrade (22 vues, 10 régions, images et descriptions cliniques complètes)' },
      { type: 'feature', text: 'Bannière "Consultation en cours" sur le dossier patient : reprend automatiquement un brouillon non terminé' },
      { type: 'improvement', text: 'Saisie du code PIN possible au clavier physique (chiffres 0–9 et Backspace)' },
      { type: 'fix', text: 'Correction des caractères accentués affichés en unicode brut dans la sidebar et l\'écran PIN (Déconnexion, verrouillée, etc.)' },
    ],
  },
  {
    version: '1.0.49',
    date: '2026-04-18',
    title: 'Sécurité session et sauvegarde automatique des consultations',
    changes: [
      { type: 'feature', text: 'Bouton "Verrouiller" dans la sidebar : verrouille la session sans déconnecter le compte Osteoupgrade' },
      { type: 'feature', text: 'Déverrouillage par code PIN avec retour automatique à la consultation en cours si applicable' },
      { type: 'feature', text: 'Verrouillage automatique après 30 minutes d\'inactivité' },
      { type: 'feature', text: 'Sauvegarde automatique du brouillon de consultation toutes les 30 secondes' },
      { type: 'feature', text: 'Restauration du brouillon après déverrouillage si une consultation était en cours' },
      { type: 'improvement', text: 'La déconnexion affiche un avertissement avant de supprimer le compte Osteoupgrade lié' },
      { type: 'fix', text: 'Correction de l\'enregistrement du code PIN (bug silencieux dans l\'accès base de données)' },
      { type: 'fix', text: 'Correction de la connexion au compte Osteoupgrade (table de sessions manquante côté serveur)' },
    ],
  },
  {
    version: '1.0.48',
    date: '2026-04-13',
    title: 'Frise des objectifs améliorée',
    changes: [
      { type: 'improvement', text: 'Séparateurs de mois sur la frise annuelle en noir pour une meilleure lisibilité' },
      { type: 'feature', text: 'Quand on est en avance sur le prévisionnel, affichage du nombre de jours de congés équivalents à l\'avance' },
    ],
  },
  {
    version: '1.0.47',
    date: '2026-03-13',
    title: 'Statut juridique, améliorations factures et mises à jour',
    changes: [
      { type: 'feature', text: 'Ajout du statut juridique du praticien (ex: EI) dans les paramètres, affiché sur les factures après le nom' },
      { type: 'fix', text: 'Correction du centrage du texte dans le badge du mode de paiement sur les factures PDF' },
      { type: 'improvement', text: 'Le bloc de modification du paiement dans les consultations est maintenant mis en évidence avec une bordure colorée et une icône' },
      { type: 'improvement', text: 'Notification de mise à jour impossible à fermer quand elle est prête, avec instructions étape par étape' },
      { type: 'improvement', text: 'Indicateur vert pulsant dans la sidebar quand une mise à jour est disponible' },
    ],
  },
  {
    version: '1.0.46',
    date: '2026-03-06',
    title: 'Import rapide depuis Doctolib',
    changes: [
      { type: 'feature', text: 'Bouton "Importer depuis Doctolib" sur le formulaire de création de patient' },
      { type: 'feature', text: 'Détection automatique du nom, prénom, date de naissance, téléphone, email et genre depuis un copier-coller Doctolib' },
      { type: 'improvement', text: 'Support du format multi-lignes Doctolib (labels et valeurs sur des lignes séparées)' },
      { type: 'improvement', text: 'Détection intelligente des labels avec parenthèses (ex: "Tél (portable)")' },
    ],
  },
  {
    version: '1.0.44',
    date: '2026-03-02',
    title: 'Page consultations unifiée et améliorations sondages',
    changes: [
      { type: 'feature', text: 'Fusion des pages Consultations et Factures en une seule page avec filtre par période' },
      { type: 'feature', text: 'Modification du mode de paiement directement depuis la ligne de consultation' },
      { type: 'feature', text: 'Marquer les réponses aux sondages comme traitées pour les archiver' },
      { type: 'fix', text: 'Correction des notifications de sondages qui ne s\'affichaient pas' },
      { type: 'improvement', text: 'Affichage compact des sondages traités et en attente de réponse' },
      { type: 'fix', text: 'Correction du timeout au démarrage en mode développement' },
    ],
  },
  {
    version: '1.0.43',
    date: '2025-02-25',
    title: 'Cloche de notifications et envoi d\'email depuis les sondages',
    changes: [
      { type: 'feature', text: 'Cloche de notifications avec menu déroulant regroupant sondages, messages et mises à jour' },
      { type: 'feature', text: 'Popup éphémère sous la cloche lors de la réception d\'une nouvelle notification' },
      { type: 'feature', text: 'Bouton "Envoyer un mail" sur chaque réponse de sondage pour contacter directement le patient' },
      { type: 'feature', text: 'Les mises à jour apparaissent dans la cloche avec barre de progression et bouton de redémarrage' },
      { type: 'improvement', text: 'Rafraîchissement en temps réel des notifications lors de la synchronisation des sondages et emails' },
    ],
  },
  {
    version: '1.0.42',
    date: '2026-02-25',
    title: 'Correction du blocage au démarrage',
    changes: [
      { type: 'fix', text: 'Correction de l\'application bloquée sur "Chargement en cours…" au démarrage' },
      { type: 'fix', text: 'Correction du démarrage si le port 3456 est déjà occupé (ex: instance précédente mal fermée)' },
      { type: 'improvement', text: 'Ajout d\'un mécanisme de reconnexion automatique si le chargement de la page échoue' },
      { type: 'improvement', text: 'En mode développement, attente active du serveur avant d\'afficher l\'application' },
    ],
  },
  {
    version: '1.0.41',
    date: '2026-02-23',
    title: 'Notifications de mise à jour et changelog',
    changes: [
      { type: 'feature', text: 'Bannière in-app lors du téléchargement d\'une mise à jour avec bouton "Redémarrer maintenant"' },
      { type: 'feature', text: 'Dialog "Quoi de neuf ?" affichée après chaque mise à jour' },
      { type: 'feature', text: 'Page changelog accessible depuis la sidebar' },
      { type: 'fix', text: 'Correction de l\'envoi en double des emails de suivi J+7' },
      { type: 'fix', text: 'Correction des sondages dupliqués par consultation' },
    ],
  },
  {
    version: '1.0.40',
    date: '2026-02-23',
    title: 'Correctifs emails J+7 et améliorations sondages',
    changes: [
      { type: 'fix', text: 'Correction de l\'envoi en double des emails de suivi J+7' },
      { type: 'fix', text: 'Correction des sondages dupliqués par consultation' },
      { type: 'improvement', text: 'Ajout de l\'identité patient dans les réponses aux sondages' },
      { type: 'feature', text: 'Nouveau champ "adressé par" et statistiques d\'adressage' },
    ],
  },
  {
    version: '1.0.39',
    date: '2026-02-20',
    title: 'Sondages de satisfaction J+7',
    changes: [
      { type: 'feature', text: 'Envoi automatique de sondages de satisfaction à J+7' },
      { type: 'feature', text: 'Tableau de bord des réponses aux sondages' },
      { type: 'feature', text: 'Synchronisation des réponses depuis le formulaire en ligne' },
      { type: 'improvement', text: 'Amélioration du template HTML des emails de suivi' },
    ],
  },
  {
    version: '1.0.38',
    date: '2026-02-15',
    title: 'Emails programmés et messagerie',
    changes: [
      { type: 'feature', text: 'Système d\'emails programmés avec suivi du statut' },
      { type: 'feature', text: 'Synchronisation de la boîte de réception (IMAP)' },
      { type: 'improvement', text: 'Amélioration de la configuration SMTP dans les paramètres' },
    ],
  },
  {
    version: '1.0.37',
    date: '2026-02-10',
    title: 'Pièces jointes et améliorations facturation',
    changes: [
      { type: 'feature', text: 'Pièces jointes aux consultations (PDF, images, documents)' },
      { type: 'feature', text: 'Glisser-déposer de fichiers' },
      { type: 'improvement', text: 'Amélioration du formulaire de facturation' },
      { type: 'fix', text: 'Corrections mineures d\'affichage' },
    ],
  },
]
