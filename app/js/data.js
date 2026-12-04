/*
 * Contenu de l'application « Le Médecin des pauvres ».
 * Fiches rédigées à partir des principes de la médecine familiale par les
 * plantes et l'hygiène de vie popularisés par l'ouvrage du Dr Beauvillard.
 * Textes reformulés et complétés de précautions actuelles : ce n'est pas
 * une reproduction du livre.
 */

const CATEGORIES = [
  { id: "respiratoire", nom: "Voies respiratoires", icone: "🫁" },
  { id: "digestif", nom: "Digestion", icone: "🍽️" },
  { id: "nerveux", nom: "Nerfs & sommeil", icone: "🌙" },
  { id: "peau", nom: "Peau & plaies", icone: "🩹" },
  { id: "articulations", nom: "Muscles & articulations", icone: "🦴" },
  { id: "circulation", nom: "Circulation", icone: "🩸" },
  { id: "urinaire", nom: "Reins & vessie", icone: "💧" },
  { id: "femme", nom: "Santé de la femme", icone: "🌸" },
  { id: "general", nom: "Fièvre & état général", icone: "🌡️" },
  { id: "bouche", nom: "Bouche, yeux, oreilles", icone: "👄" }
];

/* ---------- TECHNIQUES DE PRÉPARATION ---------- */
const TECHNIQUES = [
  {
    id: "infusion", nom: "Infusion", icone: "🫖", duree: 10,
    resume: "Pour les fleurs et les feuilles : l’eau chaude extrait les principes sans les détruire.",
    materiel: ["Théière ou bol avec couvercle", "Eau frémissante (90-95 °C)", "Passoire fine"],
    etapes: [
      "Mettre la plante sèche dans le récipient : en général 1 cuillère à soupe (1,5 à 2 g) par tasse de 150-200 ml.",
      "Verser l’eau frémissante, non bouillante à gros bouillons.",
      "Couvrir aussitôt pour garder les essences volatiles (menthe, thym, camomille…).",
      "Laisser infuser 5 à 10 minutes selon la fiche, puis filtrer.",
      "Boire chaud ou tiède, sucré au miel si souhaité, dans les 24 h."
    ],
    conseils: "Une infusion se prépare idéalement au moment de la boire. Elle se garde au plus 24 h au réfrigérateur."
  },
  {
    id: "decoction", nom: "Décoction", icone: "♨️", duree: 15,
    resume: "Pour les parties dures : racines, écorces, graines, tiges.",
    materiel: ["Casserole avec couvercle", "Eau froide", "Passoire"],
    etapes: [
      "Couper ou concasser la plante (racine, écorce, graines).",
      "La mettre dans l’eau froide : environ 1 cuillère à soupe pour 250 ml.",
      "Porter à ébullition puis laisser frémir à couvert 5 à 15 minutes.",
      "Retirer du feu, laisser reposer 10 minutes à couvert.",
      "Filtrer et compléter avec de l’eau chaude si le volume a trop réduit."
    ],
    conseils: "Les feuilles et fleurs fragiles ne se mettent pas en décoction : leurs arômes s’évaporent."
  },
  {
    id: "maceration", nom: "Macération à froid", icone: "🫙", duree: 0,
    resume: "Pour les plantes riches en mucilages (guimauve, mauve, lin) que la chaleur abîme.",
    materiel: ["Bocal en verre", "Eau froide ou tempérée", "Passoire"],
    etapes: [
      "Mettre la plante dans l’eau froide (1 cuillère à soupe pour 250 ml).",
      "Couvrir et laisser macérer 6 à 12 heures (une nuit) au frais.",
      "Remuer de temps en temps, puis filtrer.",
      "Boire tel quel ou tiédir légèrement, sans faire bouillir."
    ],
    conseils: "Une macération aqueuse se consomme dans la journée : elle s’altère vite."
  },
  {
    id: "cataplasme", nom: "Cataplasme", icone: "🟫", duree: 20,
    resume: "Une pâte appliquée sur la peau, chaude ou froide, pour apaiser, attirer ou dégonfler.",
    materiel: ["Farine de lin, argile, feuilles de chou ou plante fraîche", "Linge fin propre", "Bande ou linge sec"],
    etapes: [
      "Préparer la pâte : farine de lin délayée dans l’eau chaude, argile délayée dans l’eau froide, ou feuilles écrasées.",
      "Étaler sur un linge fin, épaisseur de 1 à 2 cm.",
      "Vérifier la température sur l’intérieur du poignet : jamais brûlant.",
      "Appliquer sur la zone, linge contre la peau, et couvrir d’un linge sec.",
      "Laisser en place 20 minutes à 1 heure (l’argile : retirer avant qu’elle sèche complètement).",
      "Rincer la peau à l’eau tiède."
    ],
    conseils: "Ne jamais appliquer un cataplasme chaud sur une zone enflammée et rouge sans avis, ni sur une plaie ouverte (sauf feuille de chou/plantain propres)."
  },
  {
    id: "compresse", nom: "Compresse", icone: "🧻", duree: 15,
    resume: "Un linge imbibé d’infusion ou d’eau, chaude ou froide, posé sur la zone à soulager.",
    materiel: ["Linge propre ou compresse", "Infusion ou eau à la température voulue"],
    etapes: [
      "Préparer l’infusion ou l’eau (chaude pour détendre, froide pour dégonfler).",
      "Tremper le linge, l’essorer pour qu’il ne goutte pas.",
      "Appliquer 10 à 15 minutes en renouvelant quand la température change.",
      "Sécher la peau ensuite."
    ],
    conseils: "Froid sur un choc récent (premières 48 h), chaud sur une contracture ou une douleur ancienne."
  },
  {
    id: "bain-pieds", nom: "Bain de pieds", icone: "🦶", duree: 15,
    resume: "Bain chaud des pieds et chevilles pour décongestionner la tête et réchauffer le corps.",
    materiel: ["Bassine", "Eau à 37-40 °C", "Serviette", "Facultatif : farine de moutarde, sel, plantes"],
    etapes: [
      "Remplir la bassine d’eau chaude jusqu’aux chevilles ou mi-mollets.",
      "Ajouter selon la fiche : 1 poignée de gros sel, une infusion de plantes, ou 1 cuillère à soupe de farine de moutarde.",
      "Plonger les pieds 10 à 15 minutes en ajoutant un peu d’eau chaude pour maintenir la température.",
      "Sécher soigneusement, enfiler des chaussettes chaudes, se reposer."
    ],
    conseils: "À éviter en cas de varices importantes, de diabète (sensibilité des pieds) ou de troubles circulatoires. Bain moutardé : pas chez l’enfant."
  },
  {
    id: "bain-siege", nom: "Bain de siège", icone: "🛁", duree: 10,
    resume: "Bain localisé du bassin, tiède ou frais, pour la sphère pelvienne et les hémorroïdes.",
    materiel: ["Bassine large ou baignoire peu remplie", "Infusion de plantes"],
    etapes: [
      "Préparer 2 à 3 litres d’infusion (camomille, hamamélis…) et la laisser tiédir.",
      "Verser dans la bassine, s’asseoir de façon que le bassin soit immergé.",
      "Rester 10 minutes, puis sécher en tamponnant."
    ],
    conseils: "Utiliser une eau tiède (30-35 °C) : ni trop chaude ni glacée."
  },
  {
    id: "inhalation", nom: "Inhalation", icone: "🌫️", duree: 10,
    resume: "Respirer la vapeur chargée d’essences pour dégager nez, sinus et bronches.",
    materiel: ["Grand bol", "Eau très chaude (pas bouillante)", "Serviette", "Plantes (thym, eucalyptus…)"],
    etapes: [
      "Mettre 2 cuillères à soupe de plantes dans le bol, verser l’eau très chaude.",
      "Se pencher à 25-30 cm au-dessus, tête couverte d’une serviette.",
      "Respirer calmement par le nez, yeux fermés, 5 à 10 minutes.",
      "Rester ensuite au chaud 30 minutes, sans sortir au froid."
    ],
    conseils: "Interdit chez l’enfant de moins de 7 ans (risque de brûlure) et déconseillé chez l’asthmatique. Bol posé bien stable."
  },
  {
    id: "gargarisme", nom: "Gargarisme", icone: "💦", duree: 10,
    resume: "Rincer la gorge et la bouche avec une préparation tiède, sans l’avaler.",
    materiel: ["Infusion concentrée tiède", "Verre"],
    etapes: [
      "Préparer une infusion deux fois plus concentrée que pour une tisane, laisser tiédir.",
      "Prendre une gorgée, tête renversée, faire gargouiller 20-30 secondes.",
      "Recracher. Recommencer jusqu’à épuisement du verre.",
      "Répéter 3 à 4 fois par jour."
    ],
    conseils: "Ne pas proposer aux jeunes enfants qui ne savent pas recracher."
  },
  {
    id: "sirop", nom: "Sirop maison", icone: "🍯", duree: 0,
    resume: "Plante ou légume associé au miel ou au sucre pour adoucir la gorge et calmer la toux.",
    materiel: ["Bocal", "Miel ou sucre", "Plante ou légume (oignon, thym…)"],
    etapes: [
      "Préparer une infusion très concentrée ou émincer finement le légume.",
      "Ajouter le miel (ou le sucre) : en général poids égal de liquide et de miel.",
      "Laisser macérer quelques heures ou tiédir doucement sans bouillir pour le miel.",
      "Filtrer et conserver au réfrigérateur 3 à 7 jours au maximum."
    ],
    conseils: "Jamais de miel avant l’âge de 1 an (risque de botulisme infantile). Diabétiques : avec prudence."
  },
  {
    id: "huile", nom: "Huile de macération", icone: "🫒", duree: 0,
    resume: "Plantes macérées dans une huile végétale pour un usage externe (massage, soin de peau).",
    materiel: ["Bocal en verre propre et sec", "Huile d’olive ou de tournesol", "Plantes sèches"],
    etapes: [
      "Remplir le bocal aux deux tiers de plantes bien sèches (fleurs de souci, lavande…).",
      "Couvrir entièrement d’huile, sans laisser de plante émerger.",
      "Fermer, laisser macérer 3 à 4 semaines, agiter tous les jours.",
      "Filtrer dans un linge, presser, mettre en flacon teinté étiqueté et daté."
    ],
    conseils: "N’utiliser que des plantes sèches pour éviter les moisissures. Se conserve environ 1 an à l’abri de la lumière."
  },
  {
    id: "friction", nom: "Friction & massage", icone: "👐", duree: 5,
    resume: "Frotter la peau pour réchauffer, activer la circulation et détendre les muscles.",
    materiel: ["Huile de macération ou huile végétale", "Gant de crin (friction sèche)"],
    etapes: [
      "Se placer dans une pièce chaude.",
      "Réchauffer un peu d’huile entre les mains.",
      "Masser en remontant vers le cœur, mouvements circulaires, 3 à 5 minutes par zone.",
      "Pour la friction sèche : gant de crin sur peau sèche, des extrémités vers le cœur."
    ],
    conseils: "Ne pas masser une zone gonflée, chaude, un mollet douloureux (risque de phlébite) ni une varice."
  },
  {
    id: "enveloppement", nom: "Enveloppement des mollets", icone: "🧦", duree: 10,
    resume: "Linges frais autour des mollets pour aider à faire baisser une fièvre bien supportée.",
    materiel: ["2 linges de coton", "Eau tempérée (2-3 °C sous la température du corps)", "2 serviettes sèches"],
    etapes: [
      "Vérifier que les pieds et les mains sont chauds (sinon, ne pas le faire).",
      "Tremper les linges dans l’eau tempérée, essorer.",
      "Envelopper chaque mollet, recouvrir d’une serviette sèche.",
      "Laisser 10 minutes, renouveler 2 à 3 fois au maximum.",
      "Arrêter si frissons ou sensation de froid."
    ],
    conseils: "Jamais d’eau glacée. Pas chez le nourrisson. Une fièvre mal tolérée ou chez un bébé de moins de 3 mois impose un avis médical."
  },
  {
    id: "lavage-nasal", nom: "Lavage du nez", icone: "👃", duree: 0,
    resume: "Rincer les fosses nasales à l’eau salée pour évacuer mucus et poussières.",
    materiel: ["Eau bouillie refroidie ou eau minérale", "Sel fin non iodé", "Seringue ou flacon nasal propre"],
    etapes: [
      "Préparer une eau salée à 9 g de sel par litre (1 cuillère à café rase pour 500 ml).",
      "Tête penchée au-dessus du lavabo, injecter doucement dans une narine.",
      "Laisser ressortir par l’autre narine ou par la bouche, se moucher.",
      "Recommencer de l’autre côté. Jeter la solution après 24 h."
    ],
    conseils: "Toujours utiliser une eau bouillie ou stérile, jamais l’eau du robinet directement."
  }
];

/* ---------- PLANTES & RESSOURCES DU FOYER ---------- */
/* flags: g = déconseillée enceinte/allaitante ; e = prudence enfant ; x = usage externe seulement */
const PLANTES = [
  { id: "camomille", nom: "Camomille matricaire", latin: "Matricaria chamomilla", emoji: "🌼", type: "plante",
    parties: "Capitules floraux", recolte: [5,6,7,8],
    proprietes: ["Calmante", "Digestive", "Anti-inflammatoire", "Antispasmodique"],
    usages: "Digestions difficiles, crampes d’estomac, nervosité, insomnie légère, yeux irrités (compresse), peau irritée.",
    preparation: "Infusion : 1 cuillère à soupe de fleurs par tasse, 10 min couvert. 2 à 4 tasses par jour.",
    precautions: "Allergie possible aux Astéracées (ambroisie, arnica, marguerite).", flags: [] },
  { id: "tilleul", nom: "Tilleul", latin: "Tilia cordata", emoji: "🌳", type: "plante",
    parties: "Inflorescences avec bractée", recolte: [6,7],
    proprietes: ["Sédatif doux", "Sudorifique", "Antispasmodique"],
    usages: "Nervosité, endormissement difficile, rhume et état grippal (fait transpirer).",
    preparation: "Infusion : 1 cuillère à soupe par tasse, 10 min. 1 tasse le soir, ou 3 par jour en cas de rhume.",
    precautions: "Bien toléré. Infusion trop longue : amertume.", flags: [] },
  { id: "menthe", nom: "Menthe poivrée", latin: "Mentha × piperita", emoji: "🌿", type: "plante",
    parties: "Feuilles", recolte: [6,7,8],
    proprietes: ["Digestive", "Antispasmodique", "Rafraîchissante", "Antinauséeuse"],
    usages: "Digestion lente, ballonnements, nausées, maux de tête digestifs.",
    preparation: "Infusion : 1 cuillère à café de feuilles par tasse, 5 à 10 min. 3 tasses par jour après les repas.",
    precautions: "Peut aggraver le reflux gastrique. Huile essentielle interdite chez l’enfant de moins de 6 ans.", flags: ["e"] },
  { id: "thym", nom: "Thym", latin: "Thymus vulgaris", emoji: "🌱", type: "plante",
    parties: "Sommités fleuries", recolte: [5,6,7],
    proprietes: ["Antiseptique", "Expectorant", "Antispasmodique bronchique", "Digestif"],
    usages: "Toux, rhume, mal de gorge, bronchite simple, digestion.",
    preparation: "Infusion : 1 cuillère à café par tasse, 10 min couvert. 3 tasses par jour, avec du miel.",
    precautions: "Infusion sans souci. Huile essentielle : irritante, réservée à l’adulte.", flags: [] },
  { id: "sauge", nom: "Sauge officinale", latin: "Salvia officinalis", emoji: "🍃", type: "plante",
    parties: "Feuilles", recolte: [5,6,7],
    proprietes: ["Antiseptique buccal", "Astringente", "Antisudorale", "Digestive"],
    usages: "Mal de gorge et aphtes (gargarisme), transpiration excessive, bouffées de chaleur, digestion.",
    preparation: "Infusion : 1 cuillère à café par tasse, 10 min. 2 tasses par jour, cure de 2 semaines maximum. Gargarisme : double dose.",
    precautions: "Contient de la thuyone : déconseillée enceinte, allaitante, épileptique, et en usage prolongé.", flags: ["g","e"] },
  { id: "romarin", nom: "Romarin", latin: "Salvia rosmarinus", emoji: "🌿", type: "plante",
    parties: "Feuilles, sommités fleuries", recolte: [3,4,5,6],
    proprietes: ["Stimulant hépatique", "Tonique", "Antispasmodique", "Circulatoire (externe)"],
    usages: "Foie paresseux, digestion des graisses, fatigue, douleurs musculaires en friction.",
    preparation: "Infusion : 1 cuillère à café par tasse, 10 min, après les repas. 2 à 3 tasses par jour.",
    precautions: "Éviter en cas de calculs biliaires, chez l’épileptique et à fortes doses pendant la grossesse.", flags: ["g"] },
  { id: "lavande", nom: "Lavande vraie", latin: "Lavandula angustifolia", emoji: "💜", type: "plante",
    parties: "Fleurs", recolte: [6,7,8],
    proprietes: ["Calmante", "Antiseptique", "Cicatrisante (externe)", "Antispasmodique"],
    usages: "Nervosité, sommeil, maux de tête de tension, petites brûlures et piqûres (huile).",
    preparation: "Infusion : 1 cuillère à café par tasse, 5 min. Huile de macération pour la peau.",
    precautions: "Huile essentielle pure : pas sur la peau des enfants, pas chez la femme enceinte au 1er trimestre.", flags: [] },
  { id: "melisse", nom: "Mélisse", latin: "Melissa officinalis", emoji: "🍋", type: "plante",
    parties: "Feuilles", recolte: [6,7,8],
    proprietes: ["Calmante", "Antispasmodique digestive", "Antivirale (externe)"],
    usages: "Anxiété, palpitations nerveuses, spasmes digestifs, troubles du sommeil.",
    preparation: "Infusion : 1 à 2 cuillères à café par tasse, 10 min. 2 à 3 tasses par jour.",
    precautions: "Prudence en cas d’hypothyroïdie traitée.", flags: [] },
  { id: "verveine", nom: "Verveine odorante", latin: "Aloysia citrodora", emoji: "🌿", type: "plante",
    parties: "Feuilles", recolte: [7,8,9],
    proprietes: ["Digestive", "Calmante légère"],
    usages: "Digestion du soir, ballonnements, nervosité, endormissement.",
    preparation: "Infusion : 1 cuillère à café par tasse, 5 min. 1 à 3 tasses par jour.",
    precautions: "Bien tolérée.", flags: [] },
  { id: "ortie", nom: "Ortie", latin: "Urtica dioica", emoji: "🌱", type: "plante",
    parties: "Feuilles (jeunes pousses), racine", recolte: [3,4,5,9],
    proprietes: ["Reminéralisante", "Diurétique", "Dépurative", "Anti-inflammatoire articulaire"],
    usages: "Fatigue, convalescence, rhumatismes, cheveux et ongles fragiles, cure de printemps.",
    preparation: "Infusion des feuilles : 1 cuillère à soupe par tasse, 10 min. 3 tasses par jour. Jeunes pousses en soupe.",
    precautions: "Cueillir avec des gants, loin des routes. Diurétique : avis médical si œdème cardiaque ou rénal.", flags: [] },
  { id: "pissenlit", nom: "Pissenlit", latin: "Taraxacum officinale", emoji: "🌼", type: "plante",
    parties: "Feuilles, racine", recolte: [3,4,5,9,10],
    proprietes: ["Cholérétique", "Diurétique", "Dépuratif", "Laxatif doux"],
    usages: "Foie et vésicule paresseux, constipation, rétention d’eau, peau terne, cure de printemps.",
    preparation: "Décoction de racine : 1 cuillère à soupe pour 250 ml, 10 min. 2 tasses par jour. Feuilles en salade.",
    precautions: "Contre-indiqué en cas d’obstruction des voies biliaires ou de calculs. Allergie Astéracées.", flags: [] },
  { id: "plantain", nom: "Plantain", latin: "Plantago major / lanceolata", emoji: "🍃", type: "plante",
    parties: "Feuilles", recolte: [4,5,6,7,8,9],
    proprietes: ["Anti-inflammatoire", "Cicatrisant", "Antiprurigineux", "Adoucissant"],
    usages: "Piqûres d’insectes et d’orties, petites plaies, toux irritative.",
    preparation: "Feuille fraîche froissée ou mâchée appliquée sur la piqûre. Infusion : 1 cuillère à soupe par tasse, 10 min.",
    precautions: "Bien toléré. Laver la feuille avant usage sur une plaie.", flags: [] },
  { id: "souci", nom: "Souci (Calendula)", latin: "Calendula officinalis", emoji: "🧡", type: "plante",
    parties: "Fleurs", recolte: [6,7,8,9,10],
    proprietes: ["Cicatrisant", "Anti-inflammatoire cutané", "Adoucissant"],
    usages: "Petites plaies, gerçures, peau irritée, érythème fessier, coups de soleil légers.",
    preparation: "Huile de macération ou compresse d’infusion (1 cuillère à soupe par tasse, 10 min).",
    precautions: "Allergie possible aux Astéracées.", flags: [] },
  { id: "sureau", nom: "Sureau noir (fleurs)", latin: "Sambucus nigra", emoji: "🤍", type: "plante",
    parties: "Fleurs ; baies bien mûres et cuites", recolte: [5,6,8,9],
    proprietes: ["Sudorifique", "Anti-catarrhal", "Diurétique"],
    usages: "Rhume, état grippal débutant, fièvre légère (faire transpirer).",
    preparation: "Infusion des fleurs : 1 cuillère à soupe par tasse, 10 min. 3 tasses chaudes par jour, au lit.",
    precautions: "Baies crues, feuilles, écorce et tiges toxiques. Ne pas confondre avec l’hièble (sureau yèble).", flags: [] },
  { id: "guimauve", nom: "Guimauve", latin: "Althaea officinalis", emoji: "🌸", type: "plante",
    parties: "Racine, feuilles, fleurs", recolte: [7,8,10],
    proprietes: ["Émolliente", "Adoucissante", "Antitussive"],
    usages: "Toux sèche, gorge irritée, inflammation de l’estomac, constipation légère.",
    preparation: "Macération à froid de racine : 1 cuillère à soupe pour 250 ml, une nuit. 2 à 3 tasses par jour.",
    precautions: "Espacer d’1 h avec les médicaments (ralentit leur absorption).", flags: [] },
  { id: "mauve", nom: "Mauve", latin: "Malva sylvestris", emoji: "🌺", type: "plante",
    parties: "Fleurs, feuilles", recolte: [6,7,8,9],
    proprietes: ["Émolliente", "Adoucissante", "Laxative douce"],
    usages: "Toux sèche, enrouement, constipation des enfants, inflammations de la bouche.",
    preparation: "Infusion : 1 cuillère à soupe par tasse, 10 min. 3 tasses par jour.",
    precautions: "Bien tolérée.", flags: [] },
  { id: "fenouil", nom: "Fenouil", latin: "Foeniculum vulgare", emoji: "🌾", type: "plante",
    parties: "Graines (fruits)", recolte: [9,10],
    proprietes: ["Carminatif", "Antispasmodique", "Galactogène"],
    usages: "Ballonnements, gaz, coliques, digestion lente.",
    preparation: "Infusion : 1 cuillère à café de graines écrasées par tasse, 10 min couvert. Après les repas.",
    precautions: "Usage prolongé déconseillé enceinte. Chez le nourrisson, seulement sur avis médical.", flags: ["g","e"] },
  { id: "anis", nom: "Anis vert", latin: "Pimpinella anisum", emoji: "⭐", type: "plante",
    parties: "Graines", recolte: [8,9],
    proprietes: ["Carminatif", "Expectorant léger", "Digestif"],
    usages: "Gaz, ballonnements, digestion, toux grasse.",
    preparation: "Infusion : 1 cuillère à café de graines écrasées par tasse, 10 min.",
    precautions: "Usage prolongé déconseillé enceinte. Huile essentielle à proscrire sans avis.", flags: ["g"] },
  { id: "gingembre", nom: "Gingembre", latin: "Zingiber officinale", emoji: "🫚", type: "plante",
    parties: "Rhizome", recolte: [],
    proprietes: ["Antinauséeux", "Réchauffant", "Digestif", "Anti-inflammatoire"],
    usages: "Nausées (transport), digestion, frilosité, refroidissement.",
    preparation: "Décoction : 3-4 rondelles fraîches pour 250 ml, 10 min. 2 à 3 tasses par jour.",
    precautions: "Prudence avec les anticoagulants, les calculs biliaires. Enceinte : petites doses et avis médical.", flags: [] },
  { id: "ail", nom: "Ail", latin: "Allium sativum", emoji: "🧄", type: "foyer",
    parties: "Gousses", recolte: [6,7],
    proprietes: ["Antiseptique", "Hypotenseur léger", "Vermifuge traditionnel", "Fluidifiant sanguin"],
    usages: "Prévention hivernale, circulation, petites infections.",
    preparation: "Cru, écrasé, dans l’alimentation : 1 à 2 gousses par jour.",
    precautions: "Interagit avec les anticoagulants : avis médical. Ne pas appliquer cru sur la peau (brûlure).", flags: [] },
  { id: "oignon", nom: "Oignon", latin: "Allium cepa", emoji: "🧅", type: "foyer",
    parties: "Bulbe", recolte: [7,8,9],
    proprietes: ["Expectorant", "Antiseptique", "Diurétique"],
    usages: "Toux, rhume (sirop), piqûres d’insectes (frotter une tranche).",
    preparation: "Sirop : oignon émincé recouvert de miel ou de sucre, 6 à 12 h, recueillir le jus.",
    precautions: "Sirop au miel : pas avant 1 an.", flags: [] },
  { id: "citron", nom: "Citron", latin: "Citrus limon", emoji: "🍋", type: "foyer",
    parties: "Jus, zeste", recolte: [],
    proprietes: ["Riche en vitamine C", "Antiseptique", "Tonique"],
    usages: "Rhume, mal de gorge (avec miel), fatigue hivernale.",
    preparation: "Jus d’un demi-citron dans une tasse d’eau chaude avec 1 cuillère de miel.",
    precautions: "Acide : rincer la bouche ensuite (émail). Éviter en cas de brûlures d’estomac.", flags: [] },
  { id: "miel", nom: "Miel", latin: "—", emoji: "🍯", type: "foyer",
    parties: "—", recolte: [],
    proprietes: ["Adoucissant", "Antiseptique", "Cicatrisant (externe)"],
    usages: "Toux, mal de gorge, petites brûlures et plaies superficielles (miel de qualité).",
    preparation: "1 cuillère à café pure ou dans une tisane tiède (pas bouillante).",
    precautions: "JAMAIS avant 1 an (botulisme infantile). Diabétiques : modération.", flags: ["e"] },
  { id: "argile", nom: "Argile verte", latin: "—", emoji: "🟢", type: "foyer",
    parties: "Poudre surfine", recolte: [],
    proprietes: ["Absorbante", "Anti-inflammatoire (externe)", "Décongestionnante"],
    usages: "Entorse, contusions, douleurs articulaires, piqûres, boutons (cataplasme).",
    preparation: "Délayer dans l’eau froide en pâte épaisse, sans ustensile métallique de préférence. Cataplasme 1 à 2 h.",
    precautions: "Usage interne : seulement sur avis (constipation, interaction avec les médicaments).", flags: ["x"] },
  { id: "lin", nom: "Lin (graines)", latin: "Linum usitatissimum", emoji: "🟤", type: "foyer",
    parties: "Graines, farine", recolte: [8],
    proprietes: ["Laxatif mécanique", "Émollient", "Maturatif (cataplasme)"],
    usages: "Constipation, irritation intestinale, cataplasme chaud sur la poitrine ou une douleur.",
    preparation: "Interne : 1 cuillère à soupe de graines entières avec un grand verre d’eau, 1 à 2 fois par jour. Externe : farine délayée à l’eau chaude.",
    precautions: "Toujours boire beaucoup d’eau. Contre-indiqué en cas d’occlusion intestinale. Espacer des médicaments.", flags: [] },
  { id: "chou", nom: "Chou vert", latin: "Brassica oleracea", emoji: "🥬", type: "foyer",
    parties: "Feuilles", recolte: [10,11,12,1,2,3],
    proprietes: ["Anti-inflammatoire (externe)", "Décongestionnant", "Cicatrisant"],
    usages: "Douleurs articulaires, engorgement mammaire, contusions, ulcères de jambe (sur avis).",
    preparation: "Feuille lavée, côte centrale retirée, aplatie au rouleau à pâtisserie, appliquée et maintenue par une bande, quelques heures ou la nuit.",
    precautions: "Retirer si démangeaisons.", flags: ["x"] },
  { id: "moutarde", nom: "Moutarde noire (farine)", latin: "Brassica nigra", emoji: "🟡", type: "foyer",
    parties: "Graines moulues", recolte: [],
    proprietes: ["Révulsive", "Réchauffante"],
    usages: "Bain de pieds moutardé (tête congestionnée, refroidissement), cataplasme sinapisé de la tradition.",
    preparation: "Bain de pieds : 1 à 2 cuillères à soupe de farine dans l’eau à 37 °C, 10 min maximum.",
    precautions: "Très irritante : jamais chez l’enfant, jamais sur peau lésée, surveiller la peau, retirer dès brûlure.", flags: ["x","e"] },
  { id: "eucalyptus", nom: "Eucalyptus globuleux", latin: "Eucalyptus globulus", emoji: "🌲", type: "plante",
    parties: "Feuilles", recolte: [],
    proprietes: ["Antiseptique respiratoire", "Expectorant", "Décongestionnant"],
    usages: "Rhume, sinusite, bronchite (inhalation, infusion).",
    preparation: "Inhalation : 2 cuillères à soupe de feuilles dans un bol d’eau très chaude. Infusion : 1 cuillère à café par tasse.",
    precautions: "Huile essentielle : interdite chez l’enfant de moins de 6 ans, l’asthmatique, l’épileptique.", flags: ["e"] },
  { id: "bouillon-blanc", nom: "Bouillon-blanc", latin: "Verbascum thapsus", emoji: "🌕", type: "plante",
    parties: "Fleurs", recolte: [7,8],
    proprietes: ["Adoucissant", "Expectorant", "Antitussif"],
    usages: "Toux sèche ou grasse, enrouement, bronchite.",
    preparation: "Infusion : 1 cuillère à soupe par tasse, 10 min. FILTRER dans un linge fin (poils irritants).",
    precautions: "Filtration soigneuse indispensable.", flags: [] },
  { id: "aubepine", nom: "Aubépine", latin: "Crataegus monogyna", emoji: "🤍", type: "plante",
    parties: "Sommités fleuries", recolte: [4,5],
    proprietes: ["Sédative cardiaque", "Régulatrice du rythme", "Calmante"],
    usages: "Palpitations nerveuses, nervosité, endormissement difficile.",
    preparation: "Infusion : 1 cuillère à café par tasse, 10 min. 2 à 3 tasses par jour.",
    precautions: "Toute palpitation ou douleur thoracique doit être vue par un médecin. Avis médical si traitement cardiaque.", flags: ["g"] },
  { id: "valeriane", nom: "Valériane", latin: "Valeriana officinalis", emoji: "🌙", type: "plante",
    parties: "Racine", recolte: [9,10],
    proprietes: ["Sédative", "Anxiolytique", "Antispasmodique"],
    usages: "Insomnie, anxiété, nervosité.",
    preparation: "Macération à froid ou décoction légère : 1 cuillère à café de racine pour 250 ml. 1 tasse 30 à 60 min avant le coucher.",
    precautions: "Somnolence : ne pas conduire. Pas avec alcool ou somnifères. Odeur forte.", flags: ["g","e"] },
  { id: "reine-des-pres", nom: "Reine-des-prés", latin: "Filipendula ulmaria", emoji: "🤍", type: "plante",
    parties: "Sommités fleuries", recolte: [6,7,8],
    proprietes: ["Anti-inflammatoire", "Antalgique", "Diurétique", "Sudorifique"],
    usages: "Douleurs articulaires, rhumatismes, état grippal, rétention d’eau.",
    preparation: "Infusion (eau frémissante, jamais bouillante) : 1 cuillère à soupe par tasse, 10 min. 3 tasses par jour.",
    precautions: "Contient des dérivés salicylés : contre-indiquée en cas d’allergie à l’aspirine, d’anticoagulants, d’ulcère, chez l’enfant.", flags: ["g","e"] },
  { id: "cassis", nom: "Cassis (feuilles)", latin: "Ribes nigrum", emoji: "🫐", type: "plante",
    parties: "Feuilles", recolte: [5,6],
    proprietes: ["Anti-inflammatoire", "Diurétique", "Antirhumatismal"],
    usages: "Rhumatismes, goutte, douleurs articulaires, rétention d’eau.",
    preparation: "Infusion : 1 cuillère à soupe par tasse, 15 min. 3 tasses par jour en cure de 3 semaines.",
    precautions: "Avis médical en cas d’insuffisance cardiaque ou rénale.", flags: [] },
  { id: "arnica", nom: "Arnica", latin: "Arnica montana", emoji: "🌻", type: "plante",
    parties: "Fleurs", recolte: [6,7],
    proprietes: ["Anti-ecchymotique", "Anti-inflammatoire (externe)"],
    usages: "Bleus, bosses, contusions, courbatures (externe uniquement).",
    preparation: "Huile ou gel d’arnica en massage léger, 2 à 3 fois par jour.",
    precautions: "TOXIQUE par voie interne. Jamais sur une plaie ouverte. Allergie Astéracées.", flags: ["x"] },
  { id: "consoude", nom: "Consoude", latin: "Symphytum officinale", emoji: "💙", type: "plante",
    parties: "Racine, feuilles", recolte: [4,5,9,10],
    proprietes: ["Cicatrisante osseuse et tissulaire (externe)", "Anti-inflammatoire"],
    usages: "Entorses, contusions, douleurs articulaires (cataplasme ou pommade).",
    preparation: "Cataplasme de racine râpée ou feuilles écrasées, 1 à 2 h, sur peau intacte.",
    precautions: "Usage interne INTERDIT (alcaloïdes toxiques pour le foie). Externe : peau intacte, 4 à 6 semaines par an maximum. Pas enceinte ni chez l’enfant.", flags: ["x","g","e"] },
  { id: "hamamelis", nom: "Hamamélis", latin: "Hamamelis virginiana", emoji: "🍂", type: "plante",
    parties: "Feuilles, écorce", recolte: [],
    proprietes: ["Astringent", "Vasoconstricteur", "Veinotonique"],
    usages: "Jambes lourdes, hémorroïdes, petites irritations de peau.",
    preparation: "Décoction de feuilles : 1 cuillère à soupe pour 250 ml, 10 min, en compresse froide ou bain de siège.",
    precautions: "Usage interne prolongé déconseillé (tanins).", flags: [] },
  { id: "vigne-rouge", nom: "Vigne rouge", latin: "Vitis vinifera", emoji: "🍇", type: "plante",
    parties: "Feuilles", recolte: [9,10],
    proprietes: ["Veinotonique", "Vasoprotectrice"],
    usages: "Jambes lourdes, varices (en prévention), hémorroïdes.",
    preparation: "Infusion : 1 cuillère à soupe par tasse, 15 min. 3 tasses par jour en cure de 3 semaines.",
    precautions: "Bien tolérée.", flags: [] },
  { id: "queue-cerise", nom: "Queues de cerise", latin: "Prunus avium", emoji: "🍒", type: "plante",
    parties: "Pédoncules", recolte: [6],
    proprietes: ["Diurétique", "Drainante"],
    usages: "Rétention d’eau, aide pendant une cystite légère (boire beaucoup).",
    preparation: "Décoction : 1 cuillère à soupe pour 250 ml, 10 min. 3 tasses par jour.",
    precautions: "Avis médical en cas d’œdème d’origine cardiaque ou rénale.", flags: [] },
  { id: "achillee", nom: "Achillée millefeuille", latin: "Achillea millefolium", emoji: "🤍", type: "plante",
    parties: "Sommités fleuries", recolte: [6,7,8,9],
    proprietes: ["Antispasmodique", "Hémostatique", "Digestive"],
    usages: "Règles douloureuses, digestion, petites coupures (feuille fraîche).",
    preparation: "Infusion : 1 cuillère à café par tasse, 10 min. 2 à 3 tasses par jour quelques jours avant les règles.",
    precautions: "Allergie Astéracées. Déconseillée pendant la grossesse.", flags: ["g"] },
  { id: "pensee", nom: "Pensée sauvage", latin: "Viola tricolor", emoji: "🌸", type: "plante",
    parties: "Parties aériennes fleuries", recolte: [5,6,7,8],
    proprietes: ["Dépurative", "Anti-inflammatoire cutanée"],
    usages: "Peau à problèmes, acné, eczéma, croûtes de lait (compresse).",
    preparation: "Infusion : 1 cuillère à soupe par tasse, 10 min. 2 à 3 tasses par jour, ou en compresse.",
    precautions: "Bien tolérée.", flags: [] },
  { id: "bardane", nom: "Bardane", latin: "Arctium lappa", emoji: "🟣", type: "plante",
    parties: "Racine", recolte: [9,10],
    proprietes: ["Dépurative", "Antiseptique cutanée"],
    usages: "Acné, furoncles, peau grasse.",
    preparation: "Décoction : 1 cuillère à soupe pour 250 ml, 10 min. 2 tasses par jour, cure de 3 semaines.",
    precautions: "Diabétiques traités : prudence (effet sur la glycémie).", flags: ["g"] },
  { id: "clou-girofle", nom: "Clou de girofle", latin: "Syzygium aromaticum", emoji: "🟤", type: "foyer",
    parties: "Boutons floraux", recolte: [],
    proprietes: ["Anesthésiant local", "Antiseptique"],
    usages: "Mal de dents en attendant le dentiste.",
    preparation: "Mâchonner doucement 1 clou près de la dent douloureuse.",
    precautions: "Huile essentielle très irritante : pas chez l’enfant ni pure sur la gencive.", flags: [] },
  { id: "myrtille", nom: "Myrtille (baies sèches)", latin: "Vaccinium myrtillus", emoji: "🫐", type: "plante",
    parties: "Baies séchées", recolte: [7,8],
    proprietes: ["Astringente", "Antidiarrhéique"],
    usages: "Diarrhée simple, inflammations de la bouche.",
    preparation: "Décoction : 1 à 2 cuillères à soupe de baies séchées pour 250 ml, 10 min. 3 tasses par jour.",
    precautions: "Baies SÈCHES contre la diarrhée (fraîches, elles sont plutôt laxatives).", flags: [] },
  { id: "riz", nom: "Riz & carotte", latin: "—", emoji: "🍚", type: "foyer",
    parties: "—", recolte: [],
    proprietes: ["Antidiarrhéique", "Réhydratant"],
    usages: "Diarrhée : eau de riz, riz blanc, soupe de carottes bien cuites.",
    preparation: "Eau de riz : 1 volume de riz pour 6 d’eau, cuire 30 min, filtrer, saler légèrement.",
    precautions: "Ne remplace pas un soluté de réhydratation chez le nourrisson ou la personne âgée.", flags: [] },
  { id: "pruneau", nom: "Pruneaux", latin: "Prunus domestica", emoji: "🟣", type: "foyer",
    parties: "Fruits secs", recolte: [],
    proprietes: ["Laxatif doux"],
    usages: "Constipation.",
    preparation: "5 à 6 pruneaux trempés la veille dans un verre d’eau ; manger le matin avec le jus.",
    precautions: "Introduire progressivement (ballonnements).", flags: [] },
  { id: "sel", nom: "Sel & eau", latin: "—", emoji: "🧂", type: "foyer",
    parties: "—", recolte: [],
    proprietes: ["Antiseptique léger", "Décongestionnant"],
    usages: "Lavage du nez, gargarisme, bain de pieds.",
    preparation: "Eau salée à 9 g/L (lavage nasal) ; 1 cuillère à café dans un verre d’eau tiède (gargarisme).",
    precautions: "Eau bouillie ou stérile pour le nez.", flags: [] },
  { id: "vinaigre", nom: "Vinaigre de cidre", latin: "—", emoji: "🍎", type: "foyer",
    parties: "—", recolte: [],
    proprietes: ["Rafraîchissant", "Antiprurigineux"],
    usages: "Piqûres, coups de soleil légers (dilué), compresses fraîches.",
    preparation: "Dilué : 1 volume de vinaigre pour 2 à 3 volumes d’eau, en compresse.",
    precautions: "Jamais pur sur la peau lésée ou près des yeux.", flags: ["x"] }
];

/* ---------- MAUX ---------- */
const MAUX = [
  // Respiratoire
  { id: "rhume", nom: "Rhume", cat: "respiratoire",
    description: "Nez qui coule ou bouché, éternuements, léger mal de gorge, sans forte fièvre. Guérit seul en 7 à 10 jours ; les soins aident à mieux le traverser.",
    alerte: "Fièvre élevée au-delà de 3 jours, douleur d’oreille, écoulement purulent persistant, gêne respiratoire, nourrisson.",
    remedes: [
      { t: "infusion", titre: "Tisane de sureau et tilleul", plantes: ["sureau","tilleul"], recette: "1 cuillère à café de chaque par tasse, 10 min couvert.", poso: "3 tasses chaudes par jour, la dernière au lit, bien couvert." },
      { t: "lavage-nasal", titre: "Lavage du nez à l’eau salée", plantes: ["sel"], recette: "Eau bouillie salée à 9 g/L.", poso: "2 à 4 fois par jour." },
      { t: "inhalation", titre: "Inhalation de thym et d’eucalyptus", plantes: ["thym","eucalyptus"], recette: "1 cuillère à soupe de chaque dans un bol d’eau très chaude.", poso: "2 fois par jour, 10 min (adulte et enfant de plus de 7 ans)." },
      { t: "bain-pieds", titre: "Bain de pieds chaud", plantes: ["sel"], recette: "Eau à 38-40 °C, une poignée de gros sel.", poso: "Le soir, 15 min, puis au lit." }
    ],
    hygiene: ["Se reposer, dormir davantage", "Boire 1,5 à 2 L de liquides chauds", "Aérer la chambre 10 min matin et soir", "Se laver souvent les mains"] },
  { id: "toux-seche", nom: "Toux sèche", cat: "respiratoire",
    description: "Toux irritative, qui gratte, sans crachats. Souvent en fin de rhume ou liée à une gorge irritée.",
    alerte: "Toux de plus de 3 semaines, essoufflement, sifflements, sang dans les crachats, fièvre persistante, perte de poids.",
    remedes: [
      { t: "maceration", titre: "Macération de racine de guimauve", plantes: ["guimauve"], recette: "1 cuillère à soupe de racine coupée dans 250 ml d’eau froide, une nuit.", poso: "2 à 3 tasses par jour, tiédies." },
      { t: "infusion", titre: "Tisane pectorale mauve et bouillon-blanc", plantes: ["mauve","bouillon-blanc"], recette: "1 cuillère à café de chaque par tasse, 10 min, filtrer dans un linge.", poso: "3 tasses par jour avec du miel." },
      { t: "sirop", titre: "Miel de thym", plantes: ["miel","thym"], recette: "1 cuillère à café de miel pur.", poso: "Au coucher et lors des quintes (plus d’1 an)." }
    ],
    hygiene: ["Air pas trop sec (bol d’eau près du radiateur)", "Éviter tabac et fumées", "Boire de petites gorgées d’eau tiède"] },
  { id: "toux-grasse", nom: "Toux grasse", cat: "respiratoire",
    description: "Toux productive avec des mucosités. La toux est utile : il s’agit d’aider à expectorer, pas de la supprimer.",
    alerte: "Crachats verdâtres avec fièvre plus de 3 jours, essoufflement, douleur thoracique, sang.",
    remedes: [
      { t: "infusion", titre: "Tisane de thym", plantes: ["thym"], recette: "1 cuillère à café par tasse, 10 min couvert, miel.", poso: "3 à 4 tasses par jour." },
      { t: "sirop", titre: "Sirop d’oignon", plantes: ["oignon","miel"], recette: "1 oignon émincé recouvert de 3 cuillères à soupe de miel ou de sucre, 6 à 12 h ; recueillir le jus.", poso: "1 cuillère à café 3 à 5 fois par jour (adulte : à soupe). Garder 3 jours au frais." },
      { t: "cataplasme", titre: "Cataplasme chaud de farine de lin", plantes: ["lin"], recette: "Farine de lin délayée dans l’eau chaude en pâte épaisse, entre deux linges.", poso: "Sur la poitrine ou le dos, 20 min, le soir. Vérifier la température !" },
      { t: "inhalation", titre: "Inhalation d’eucalyptus", plantes: ["eucalyptus"], recette: "2 cuillères à soupe de feuilles dans un bol d’eau très chaude.", poso: "2 fois par jour (plus de 7 ans, non asthmatique)." }
    ],
    hygiene: ["Boire beaucoup pour fluidifier", "Dormir la tête surélevée", "Se moucher souvent"] },
  { id: "mal-gorge", nom: "Mal de gorge", cat: "respiratoire",
    description: "Gorge douloureuse, irritée, déglutition pénible, souvent au début d’un rhume.",
    alerte: "Fièvre élevée avec points blancs sur les amygdales, impossibilité d’avaler sa salive, difficulté à ouvrir la bouche, gêne respiratoire.",
    remedes: [
      { t: "gargarisme", titre: "Gargarisme de sauge et thym", plantes: ["sauge","thym"], recette: "1 cuillère à soupe du mélange pour une tasse, 10 min, tiédir.", poso: "3 à 4 fois par jour, sans avaler." },
      { t: "gargarisme", titre: "Gargarisme d’eau salée", plantes: ["sel"], recette: "1 cuillère à café de sel dans un verre d’eau tiède.", poso: "3 à 4 fois par jour." },
      { t: "infusion", titre: "Citron chaud au miel", plantes: ["citron","miel"], recette: "Jus d’un demi-citron, eau chaude (pas bouillante), 1 cuillère de miel.", poso: "2 à 3 fois par jour." },
      { t: "compresse", titre: "Compresse chaude autour du cou", plantes: [], recette: "Linge trempé dans l’eau chaude, essoré, recouvert d’une écharpe de laine.", poso: "15 à 20 min le soir." }
    ],
    hygiene: ["Ménager sa voix", "Boissons tièdes, pas brûlantes", "Pas de tabac"] },
  { id: "sinusite", nom: "Nez bouché & sinus", cat: "respiratoire",
    description: "Congestion du nez et des sinus, pesanteur du front ou des joues, souvent après un rhume.",
    alerte: "Douleur intense d’un seul côté, gonflement de l’œil ou du visage, fièvre élevée, symptômes plus de 10 jours.",
    remedes: [
      { t: "lavage-nasal", titre: "Lavage nasal salé", plantes: ["sel"], recette: "9 g de sel par litre d’eau bouillie.", poso: "3 à 4 fois par jour." },
      { t: "inhalation", titre: "Inhalation d’eucalyptus et thym", plantes: ["eucalyptus","thym"], recette: "2 cuillères à soupe de plantes, bol d’eau très chaude.", poso: "2 à 3 fois par jour, 10 min." },
      { t: "compresse", titre: "Compresse chaude sur le visage", plantes: [], recette: "Linge chaud et humide sur le front et les joues.", poso: "10 min, plusieurs fois par jour." },
      { t: "bain-pieds", titre: "Bain de pieds moutardé (adulte)", plantes: ["moutarde"], recette: "1 cuillère à soupe de farine de moutarde dans l’eau à 37 °C.", poso: "10 min maximum le soir, surveiller la peau." }
    ],
    hygiene: ["Dormir tête surélevée", "Boire abondamment", "Humidifier l’air"] },
  // Digestif
  { id: "indigestion", nom: "Digestion difficile", cat: "digestif",
    description: "Lourdeur après les repas, somnolence, impression que « ça ne passe pas ».",
    alerte: "Douleur intense ou qui irradie dans le bras ou la mâchoire, vomissements répétés, sang, selles noires, amaigrissement.",
    remedes: [
      { t: "infusion", titre: "Tisane digestive menthe-verveine", plantes: ["menthe","verveine"], recette: "1 cuillère à café du mélange par tasse, 7 min.", poso: "1 tasse après chaque repas." },
      { t: "infusion", titre: "Camomille", plantes: ["camomille"], recette: "1 cuillère à soupe par tasse, 10 min.", poso: "2 à 3 tasses par jour." },
      { t: "infusion", titre: "Romarin après un repas riche", plantes: ["romarin"], recette: "1 cuillère à café par tasse, 10 min.", poso: "1 tasse après les repas gras." }
    ],
    hygiene: ["Manger lentement et mâcher longuement", "Repas du soir léger", "Marcher 15 min après le repas", "Éviter de s’allonger juste après manger"] },
  { id: "ballonnements", nom: "Ballonnements & gaz", cat: "digestif",
    description: "Ventre gonflé, gaz, inconfort abdominal.",
    alerte: "Ventre dur et douloureux, arrêt des gaz et des selles, vomissements, fièvre.",
    remedes: [
      { t: "infusion", titre: "Tisane des quatre semences", plantes: ["fenouil","anis"], recette: "1 cuillère à café de graines de fenouil et anis écrasées par tasse, 10 min couvert.", poso: "1 tasse après les repas." },
      { t: "compresse", titre: "Bouillotte ou compresse chaude", plantes: [], recette: "Chaleur douce sur le ventre.", poso: "15 à 20 min en position allongée." },
      { t: "friction", titre: "Massage du ventre", plantes: [], recette: "Mains chaudes, cercles lents dans le sens des aiguilles d’une montre.", poso: "5 min, le soir." }
    ],
    hygiene: ["Manger lentement, bouche fermée", "Limiter boissons gazeuses, chewing-gums", "Introduire les légumineuses progressivement"] },
  { id: "constipation", nom: "Constipation", cat: "digestif",
    description: "Selles rares (moins de 3 par semaine) ou difficiles à évacuer.",
    alerte: "Constipation récente et inhabituelle après 50 ans, sang dans les selles, douleurs fortes, alternance avec diarrhée, amaigrissement.",
    remedes: [
      { t: "maceration", titre: "Graines de lin", plantes: ["lin"], recette: "1 cuillère à soupe de graines entières, trempées ou non.", poso: "1 à 2 fois par jour, avec un grand verre d’eau." },
      { t: "maceration", titre: "Pruneaux trempés", plantes: ["pruneau"], recette: "5 à 6 pruneaux dans un verre d’eau la veille.", poso: "Le matin à jeun, avec l’eau." },
      { t: "infusion", titre: "Mauve", plantes: ["mauve"], recette: "1 cuillère à soupe par tasse, 10 min.", poso: "2 à 3 tasses par jour." },
      { t: "decoction", titre: "Racine de pissenlit", plantes: ["pissenlit"], recette: "1 cuillère à soupe pour 250 ml, 10 min.", poso: "1 tasse le matin." }
    ],
    hygiene: ["Grand verre d’eau tiède au réveil", "Fruits, légumes, céréales complètes", "Marche quotidienne", "Aller à la selle à heure fixe, sans se retenir"] },
  { id: "diarrhee", nom: "Diarrhée", cat: "digestif",
    description: "Selles liquides et fréquentes, souvent d’origine infectieuse ou alimentaire.",
    alerte: "Nourrisson, personne âgée, signes de déshydratation (bouche sèche, peu d’urines, somnolence), sang dans les selles, fièvre élevée, plus de 3 jours.",
    remedes: [
      { t: "decoction", titre: "Eau de riz", plantes: ["riz"], recette: "1 volume de riz, 6 volumes d’eau, 30 min de cuisson, filtrer, une pincée de sel.", poso: "Par petites gorgées toute la journée." },
      { t: "decoction", titre: "Décoction de myrtilles sèches", plantes: ["myrtille"], recette: "2 cuillères à soupe de baies séchées pour 250 ml, 10 min.", poso: "3 tasses par jour." },
      { t: "decoction", titre: "Soupe de carottes", plantes: ["riz"], recette: "500 g de carottes cuites 1 h dans 1 L d’eau, mixées, salées légèrement.", poso: "À volonté." }
    ],
    hygiene: ["PRIORITÉ : boire beaucoup, par petites quantités", "Riz, carottes, banane, compote de pommes", "Éviter laitages, crudités, graisses", "Lavage des mains soigneux"] },
  { id: "nausees", nom: "Nausées", cat: "digestif",
    description: "Envie de vomir, mal des transports, nausées digestives.",
    alerte: "Vomissements répétés, impossibilité de boire, maux de tête violents, raideur de nuque, après un choc à la tête, douleurs abdominales fortes.",
    remedes: [
      { t: "decoction", titre: "Gingembre frais", plantes: ["gingembre"], recette: "3 rondelles fraîches dans 250 ml d’eau, 10 min.", poso: "Par petites gorgées. Avant un trajet : 30 min avant." },
      { t: "infusion", titre: "Menthe poivrée", plantes: ["menthe"], recette: "1 cuillère à café par tasse, 5 min.", poso: "Par petites gorgées tièdes." }
    ],
    hygiene: ["Fractionner : petites quantités souvent", "Aliments secs (pain grillé)", "En voiture : regarder l’horizon, aérer"] },
  { id: "brulures-estomac", nom: "Brûlures d’estomac", cat: "digestif",
    description: "Sensation de brûlure derrière le sternum ou au creux de l’estomac, remontées acides.",
    alerte: "Douleur thoracique à l’effort, difficulté à avaler, vomissements de sang, selles noires, amaigrissement, plus de 50 ans avec symptômes nouveaux.",
    remedes: [
      { t: "maceration", titre: "Macération de guimauve", plantes: ["guimauve"], recette: "1 cuillère à soupe de racine dans 250 ml d’eau froide, une nuit.", poso: "1 tasse avant les repas." },
      { t: "infusion", titre: "Camomille", plantes: ["camomille"], recette: "1 cuillère à soupe par tasse, 10 min.", poso: "1 tasse entre les repas." }
    ],
    hygiene: ["Éviter menthe, café, alcool, tabac, repas copieux", "Ne pas se coucher dans les 3 h après le repas", "Surélever la tête du lit"] },
  { id: "foie", nom: "Foie paresseux", cat: "digestif",
    description: "Digestion lente des graisses, bouche pâteuse au réveil, teint terne, lourdeurs après excès.",
    alerte: "Jaunisse (peau ou yeux jaunes), urines foncées, selles décolorées, douleur sous les côtes à droite, fièvre.",
    remedes: [
      { t: "infusion", titre: "Romarin", plantes: ["romarin"], recette: "1 cuillère à café par tasse, 10 min.", poso: "1 tasse après le déjeuner et le dîner, 3 semaines." },
      { t: "decoction", titre: "Racine de pissenlit", plantes: ["pissenlit"], recette: "1 cuillère à soupe pour 250 ml, 10 min.", poso: "2 tasses par jour en cure de printemps (3 semaines)." }
    ],
    hygiene: ["Alléger graisses cuites, alcool, sucre", "Légumes amers : radis noir, artichaut, endive", "Bouillotte sur le foie après le repas"] },
  // Nerveux
  { id: "insomnie", nom: "Insomnie & sommeil agité", cat: "nerveux",
    description: "Difficulté à s’endormir, réveils nocturnes, sommeil non réparateur.",
    alerte: "Insomnie de plus de 3 semaines, idées noires, ronflements avec pauses respiratoires, somnolence dangereuse en journée.",
    remedes: [
      { t: "infusion", titre: "Tisane du soir tilleul-camomille", plantes: ["tilleul","camomille"], recette: "1 cuillère à café de chaque par tasse, 10 min.", poso: "1 tasse 1 h avant le coucher." },
      { t: "maceration", titre: "Valériane", plantes: ["valeriane"], recette: "1 cuillère à café de racine pour 250 ml, macération 8 h.", poso: "1 tasse 30 à 60 min avant le coucher (adulte)." },
      { t: "bain-pieds", titre: "Bain de pieds tiède à la lavande", plantes: ["lavande"], recette: "Une infusion de lavande ajoutée à l’eau à 37 °C.", poso: "10 min avant de se coucher." }
    ],
    hygiene: ["Horaires réguliers, même le week-end", "Chambre fraîche (18 °C), sombre, calme", "Pas d’écrans 1 h avant", "Dîner léger, pas de café après 14 h"] },
  { id: "stress", nom: "Nervosité & anxiété", cat: "nerveux",
    description: "Tension intérieure, irritabilité, nœud à l’estomac, palpitations nerveuses.",
    alerte: "Crise de panique répétée, idées suicidaires (appeler le 3114), palpitations avec malaise ou douleur thoracique.",
    remedes: [
      { t: "infusion", titre: "Mélisse", plantes: ["melisse"], recette: "2 cuillères à café par tasse, 10 min.", poso: "2 à 3 tasses par jour." },
      { t: "infusion", titre: "Aubépine & tilleul", plantes: ["aubepine","tilleul"], recette: "1 cuillère à café de chaque par tasse, 10 min.", poso: "2 tasses par jour." },
      { t: "bain-pieds", titre: "Bain tiède du soir", plantes: ["lavande","tilleul"], recette: "Infusion de lavande ou tilleul dans l’eau du bain à 37 °C.", poso: "15 min, le soir." }
    ],
    hygiene: ["Respiration lente : 5 s inspiration, 5 s expiration, 5 min", "Marche quotidienne au grand air", "Limiter café, alcool, actualités", "Parler à un proche"] },
  { id: "mal-tete", nom: "Maux de tête", cat: "nerveux",
    description: "Céphalées de tension, liées à la fatigue, à la digestion ou à la congestion.",
    alerte: "Mal de tête brutal et violent « en coup de tonnerre », avec fièvre et raideur de nuque, après un choc, troubles de la vue ou de la parole, faiblesse d’un côté : appeler le 15.",
    remedes: [
      { t: "compresse", titre: "Compresse fraîche sur le front", plantes: [], recette: "Linge trempé dans l’eau fraîche (ou infusion de menthe refroidie).", poso: "15 min, au calme, dans le noir." },
      { t: "bain-pieds", titre: "Bain de pieds chaud", plantes: ["sel"], recette: "Eau chaude (40 °C) salée.", poso: "15 min : décongestionne la tête." },
      { t: "infusion", titre: "Lavande ou mélisse", plantes: ["lavande","melisse"], recette: "1 cuillère à café par tasse, 5 à 10 min.", poso: "1 à 2 tasses." },
      { t: "friction", titre: "Massage des tempes et de la nuque", plantes: [], recette: "Petits cercles du bout des doigts.", poso: "3 à 5 min." }
    ],
    hygiene: ["Boire de l’eau (déshydratation fréquente)", "Pauses régulières devant les écrans", "Sommeil et repas réguliers"] },
  { id: "fatigue", nom: "Fatigue & convalescence", cat: "nerveux",
    description: "Manque d’énergie, fatigue au changement de saison ou après une maladie.",
    alerte: "Fatigue intense persistante plus de 3 semaines, essoufflement, amaigrissement, fièvre, pâleur marquée.",
    remedes: [
      { t: "infusion", titre: "Cure d’ortie", plantes: ["ortie"], recette: "1 cuillère à soupe de feuilles par tasse, 10 min.", poso: "3 tasses par jour pendant 3 semaines." },
      { t: "infusion", titre: "Romarin le matin", plantes: ["romarin"], recette: "1 cuillère à café par tasse, 10 min.", poso: "1 tasse le matin." },
      { t: "friction", titre: "Friction sèche matinale", plantes: [], recette: "Gant de crin des pieds vers le cœur.", poso: "3 min chaque matin, puis eau fraîche sur les jambes." }
    ],
    hygiene: ["Se coucher tôt", "Alimentation variée, légumes verts", "Lumière du jour le matin", "Activité physique douce et progressive"] },
  // Peau
  { id: "plaies", nom: "Petites plaies & écorchures", cat: "peau",
    description: "Coupures superficielles, égratignures, écorchures.",
    alerte: "Plaie profonde, qui saigne abondamment, souillée (terre, rouille), morsure, sur le visage ou une articulation, signes d’infection (rougeur qui s’étend, chaleur, pus, fièvre). Vérifier le vaccin antitétanique.",
    remedes: [
      { t: "compresse", titre: "Nettoyage puis compresse de souci", plantes: ["souci"], recette: "Laver à l’eau et au savon, rincer, puis compresse d’infusion de souci refroidie.", poso: "2 fois par jour." },
      { t: "huile", titre: "Huile de souci", plantes: ["souci"], recette: "Huile de macération de fleurs de souci.", poso: "Après fermeture de la plaie, pour assouplir la cicatrice." },
      { t: "cataplasme", titre: "Feuille de plantain", plantes: ["plantain"], recette: "Feuille fraîche lavée, froissée.", poso: "En dépannage, sur une égratignure." }
    ],
    hygiene: ["Toujours nettoyer d’abord à l’eau et au savon", "Ne pas souffler sur la plaie", "Pansement propre changé chaque jour"] },
  { id: "brulure", nom: "Petite brûlure", cat: "peau",
    description: "Brûlure superficielle peu étendue (rougeur, éventuellement petite cloque).",
    alerte: "Brûlure plus grande que la paume de la main de la personne, sur le visage, les mains, les pieds, les parties génitales, profonde (blanche, cartonnée, indolore), électrique ou chimique, chez l’enfant : appeler le 15.",
    remedes: [
      { t: "compresse", titre: "Eau du robinet : la règle des 15", plantes: [], recette: "Eau à environ 15 °C, à 15 cm, pendant 15 minutes.", poso: "Immédiatement, avant tout autre geste." },
      { t: "compresse", titre: "Miel en couche fine", plantes: ["miel"], recette: "Après refroidissement, fine couche de miel sous un pansement propre.", poso: "Renouveler chaque jour (brûlure superficielle uniquement)." },
      { t: "huile", titre: "Huile de souci ou de lavande", plantes: ["souci","lavande"], recette: "Huile de macération.", poso: "Les jours suivants, pour la cicatrisation." }
    ],
    hygiene: ["Ne jamais percer les cloques", "Pas de beurre, d’huile, de dentifrice sur une brûlure fraîche", "Retirer bagues et vêtements non collés"] },
  { id: "piqures", nom: "Piqûres d’insectes & d’orties", cat: "peau",
    description: "Démangeaisons, gonflement local après piqûre de moustique, guêpe, abeille ou contact d’ortie.",
    alerte: "Gonflement du visage, de la langue, gêne respiratoire, malaise, urticaire généralisée : appeler le 15. Piqûre dans la bouche ou la gorge.",
    remedes: [
      { t: "cataplasme", titre: "Plantain écrasé", plantes: ["plantain"], recette: "Feuille fraîche mâchée ou froissée, appliquée.", poso: "Renouveler toutes les 10 min." },
      { t: "compresse", titre: "Compresse de vinaigre de cidre dilué", plantes: ["vinaigre"], recette: "1 volume de vinaigre pour 2 d’eau froide.", poso: "10 min, plusieurs fois." },
      { t: "cataplasme", titre: "Argile verte", plantes: ["argile"], recette: "Pâte d’argile froide.", poso: "Jusqu’à séchage partiel, puis rincer." },
      { t: "compresse", titre: "Tranche d’oignon", plantes: ["oignon"], recette: "Frotter une tranche d’oignon frais.", poso: "Dès la piqûre." }
    ],
    hygiene: ["Abeille : retirer le dard en grattant avec l’ongle, sans pincer", "Froid local pour dégonfler"] },
  { id: "contusions", nom: "Bleus & contusions", cat: "peau",
    description: "Coup, bosse, hématome sans plaie.",
    alerte: "Choc à la tête avec perte de connaissance, vomissements, somnolence ; douleur osseuse intense ou déformation (fracture) ; bleus sans cause.",
    remedes: [
      { t: "compresse", titre: "Froid immédiat", plantes: [], recette: "Glace dans un linge, jamais directement sur la peau.", poso: "15 min, plusieurs fois les premières 24 h." },
      { t: "friction", titre: "Arnica en massage", plantes: ["arnica"], recette: "Gel ou huile d’arnica.", poso: "Massage léger 2 à 3 fois par jour, peau intacte." },
      { t: "cataplasme", titre: "Feuille de chou", plantes: ["chou"], recette: "Feuille aplatie au rouleau.", poso: "Maintenue quelques heures." }
    ],
    hygiene: ["Surélever le membre touché"] },
  { id: "acne", nom: "Acné & boutons", cat: "peau",
    description: "Boutons, points noirs, peau grasse.",
    alerte: "Acné sévère, nodules douloureux, cicatrices, retentissement moral : consulter un médecin.",
    remedes: [
      { t: "decoction", titre: "Cure de bardane", plantes: ["bardane"], recette: "1 cuillère à soupe de racine pour 250 ml, 10 min.", poso: "2 tasses par jour, 3 semaines." },
      { t: "infusion", titre: "Pensée sauvage", plantes: ["pensee"], recette: "1 cuillère à soupe par tasse, 10 min.", poso: "2 tasses par jour ; ou en lotion sur la peau." },
      { t: "cataplasme", titre: "Masque d’argile", plantes: ["argile"], recette: "Argile verte et eau en pâte fine.", poso: "10 min, 1 fois par semaine, rincer avant séchage." }
    ],
    hygiene: ["Ne pas percer les boutons", "Nettoyage doux matin et soir", "Moins de sucres rapides et de laitages si on remarque un lien"] },
  { id: "eczema", nom: "Peau sèche & démangeaisons", cat: "peau",
    description: "Peau sèche, rêche, qui démange, plaques d’eczéma légères.",
    alerte: "Plaques suintantes, infectées, étendues, chez le nourrisson ; démangeaisons sans lésion visibles et persistantes.",
    remedes: [
      { t: "compresse", titre: "Compresses de camomille", plantes: ["camomille"], recette: "Infusion refroidie.", poso: "10 min, 2 fois par jour." },
      { t: "huile", titre: "Huile de souci", plantes: ["souci"], recette: "Huile de macération.", poso: "Sur peau légèrement humide après la toilette." },
      { t: "compresse", titre: "Compresses de pensée sauvage", plantes: ["pensee"], recette: "Infusion refroidie.", poso: "2 fois par jour." }
    ],
    hygiene: ["Douches courtes et tièdes, savon surgras", "Vêtements de coton", "Ongles courts, ne pas gratter"] },
  { id: "coup-soleil", nom: "Coup de soleil léger", cat: "peau",
    description: "Rougeur, chaleur, sensibilité de la peau après exposition au soleil.",
    alerte: "Cloques étendues, fièvre, maux de tête, nausées (insolation), jeune enfant.",
    remedes: [
      { t: "compresse", titre: "Compresses fraîches de camomille", plantes: ["camomille"], recette: "Infusion bien refroidie.", poso: "15 min, plusieurs fois par jour." },
      { t: "compresse", titre: "Vinaigre de cidre dilué", plantes: ["vinaigre"], recette: "1 volume pour 3 d’eau fraîche.", poso: "En compresse, sans frotter." },
      { t: "huile", titre: "Huile de souci", plantes: ["souci"], recette: "Huile de macération.", poso: "Le lendemain, quand la peau a refroidi." }
    ],
    hygiene: ["Boire beaucoup", "Rester à l’ombre plusieurs jours", "Éviter le soleil entre 12 h et 16 h"] },
  // Articulations
  { id: "rhumatismes", nom: "Douleurs articulaires & rhumatismes", cat: "articulations",
    description: "Douleurs et raideurs des articulations, aggravées par le froid et l’humidité.",
    alerte: "Articulation rouge, chaude, très gonflée avec fièvre ; douleur nocturne intense ; raideur matinale de plus d’1 h.",
    remedes: [
      { t: "infusion", titre: "Cassis et reine-des-prés", plantes: ["cassis","reine-des-pres"], recette: "1 cuillère à café de chaque par tasse, 10 min (eau frémissante).", poso: "3 tasses par jour, cure de 3 semaines." },
      { t: "cataplasme", titre: "Feuilles de chou", plantes: ["chou"], recette: "Feuilles aplaties, maintenues par une bande.", poso: "La nuit." },
      { t: "cataplasme", titre: "Argile verte", plantes: ["argile"], recette: "Cataplasme froid d’argile de 1 à 2 cm.", poso: "1 à 2 h par jour." },
      { t: "infusion", titre: "Cure d’ortie", plantes: ["ortie"], recette: "1 cuillère à soupe par tasse, 10 min.", poso: "3 tasses par jour." }
    ],
    hygiene: ["Bouger chaque jour sans forcer", "Garder les articulations au chaud", "Alimentation riche en légumes", "Contrôler son poids"] },
  { id: "entorse", nom: "Entorse légère", cat: "articulations",
    description: "Cheville ou poignet tordu, douleur, gonflement modéré, appui possible.",
    alerte: "Impossibilité de faire 4 pas, craquement, déformation, gonflement très important, douleur sur l’os : radio nécessaire.",
    remedes: [
      { t: "compresse", titre: "Froid", plantes: [], recette: "Glace dans un linge.", poso: "20 min toutes les 2 h les premières 48 h." },
      { t: "cataplasme", titre: "Argile verte froide", plantes: ["argile"], recette: "Cataplasme épais.", poso: "2 h, 2 fois par jour, après 24 h." },
      { t: "cataplasme", titre: "Consoude (externe)", plantes: ["consoude"], recette: "Feuilles écrasées ou racine râpée.", poso: "1 à 2 h par jour, peau intacte." }
    ],
    hygiene: ["Repos, froid, compression, élévation", "Reprise progressive de l’appui"] },
  { id: "crampes", nom: "Crampes & courbatures", cat: "articulations",
    description: "Contractions musculaires douloureuses, muscles endoloris après l’effort.",
    alerte: "Mollet chaud, gonflé et douloureux (risque de phlébite : appeler le médecin), crampes très fréquentes, faiblesse musculaire.",
    remedes: [
      { t: "friction", titre: "Massage au romarin", plantes: ["romarin"], recette: "Huile de macération de romarin.", poso: "5 min sur le muscle." },
      { t: "compresse", titre: "Chaleur", plantes: [], recette: "Bouillotte ou bain chaud.", poso: "15 à 20 min." },
      { t: "friction", titre: "Arnica (courbatures)", plantes: ["arnica"], recette: "Gel ou huile d’arnica.", poso: "Massage doux." }
    ],
    hygiene: ["Étirer doucement le muscle", "Bien s’hydrater pendant l’effort", "Aliments riches en magnésium : amandes, chocolat noir, légumes verts"] },
  // Circulation
  { id: "jambes-lourdes", nom: "Jambes lourdes", cat: "circulation",
    description: "Sensation de pesanteur, chevilles gonflées le soir, aggravée par la chaleur et la station debout.",
    alerte: "Mollet douloureux, chaud, gonflé d’un seul côté (phlébite) ; essoufflement brutal associé : appeler le 15.",
    remedes: [
      { t: "infusion", titre: "Vigne rouge", plantes: ["vigne-rouge"], recette: "1 cuillère à soupe par tasse, 15 min.", poso: "3 tasses par jour, 3 semaines." },
      { t: "compresse", titre: "Compresses froides d’hamamélis", plantes: ["hamamelis"], recette: "Décoction refroidie.", poso: "15 min le soir, jambes surélevées." },
      { t: "friction", titre: "Douche fraîche sur les jambes", plantes: [], recette: "Jet d’eau fraîche des pieds vers les cuisses.", poso: "Chaque soir, 1 à 2 min." }
    ],
    hygiene: ["Marcher chaque jour", "Surélever les pieds du lit", "Éviter les bains chauds, le chauffage par le sol", "Ne pas croiser les jambes"] },
  { id: "hemorroides", nom: "Hémorroïdes", cat: "circulation",
    description: "Gonflement douloureux des veines de l’anus, démangeaisons, parfois petit saignement.",
    alerte: "Saignement important ou répété, sang mêlé aux selles, douleur très vive, après 50 ans : consulter.",
    remedes: [
      { t: "bain-siege", titre: "Bain de siège à l’hamamélis", plantes: ["hamamelis"], recette: "Décoction tiède diluée dans 3 L d’eau.", poso: "10 min, 1 à 2 fois par jour." },
      { t: "infusion", titre: "Vigne rouge", plantes: ["vigne-rouge"], recette: "1 cuillère à soupe par tasse, 15 min.", poso: "3 tasses par jour." },
      { t: "maceration", titre: "Graines de lin", plantes: ["lin"], recette: "1 cuillère à soupe avec un grand verre d’eau.", poso: "Pour des selles souples." }
    ],
    hygiene: ["Éviter la constipation et les efforts de poussée", "Limiter épices et alcool", "Toilette à l’eau plutôt qu’au papier"] },
  // Urinaire
  { id: "cystite", nom: "Brûlures urinaires légères", cat: "urinaire",
    description: "Envies fréquentes, brûlures en urinant, chez une femme sans fièvre ni douleur du dos.",
    alerte: "Fièvre, frissons, douleur dans le dos ou le flanc, sang dans les urines, homme, enfant, grossesse, plus de 48 h : consulter rapidement.",
    remedes: [
      { t: "decoction", titre: "Queues de cerise", plantes: ["queue-cerise"], recette: "1 cuillère à soupe pour 250 ml, 10 min.", poso: "3 tasses par jour en plus de l’eau." },
      { t: "bain-siege", titre: "Bain de siège tiède à la camomille", plantes: ["camomille"], recette: "Infusion tiède dans 3 L d’eau.", poso: "10 min, soulage la brûlure." }
    ],
    hygiene: ["Boire 2 L par jour", "Uriner souvent, et après les rapports", "S’essuyer d’avant en arrière"] },
  { id: "retention", nom: "Rétention d’eau", cat: "urinaire",
    description: "Gonflement des chevilles, des doigts, sensation de gonflement.",
    alerte: "Œdème important ou d’apparition brutale, essoufflement, prise de poids rapide, d’un seul côté : avis médical (cœur, reins, veines).",
    remedes: [
      { t: "decoction", titre: "Queues de cerise", plantes: ["queue-cerise"], recette: "1 cuillère à soupe pour 250 ml.", poso: "3 tasses par jour, 2 semaines." },
      { t: "infusion", titre: "Ortie et pissenlit", plantes: ["ortie","pissenlit"], recette: "1 cuillère à café de chaque par tasse.", poso: "2 à 3 tasses par jour." }
    ],
    hygiene: ["Limiter le sel", "Bouger, marcher", "Jambes surélevées le soir"] },
  // Femme
  { id: "regles", nom: "Règles douloureuses", cat: "femme",
    description: "Crampes du bas-ventre, douleurs lombaires pendant les règles.",
    alerte: "Douleurs très intenses, qui empêchent les activités, saignements très abondants, douleurs entre les règles, fièvre.",
    remedes: [
      { t: "infusion", titre: "Achillée millefeuille", plantes: ["achillee"], recette: "1 cuillère à café par tasse, 10 min.", poso: "2 à 3 tasses par jour, dès 3 jours avant les règles." },
      { t: "infusion", titre: "Camomille & mélisse", plantes: ["camomille","melisse"], recette: "1 cuillère à café de chaque par tasse.", poso: "3 tasses par jour." },
      { t: "compresse", titre: "Chaleur sur le ventre", plantes: [], recette: "Bouillotte ou compresse chaude.", poso: "20 min, en position allongée." }
    ],
    hygiene: ["Activité physique douce", "Limiter café et sel avant les règles"] },
  { id: "bouffees", nom: "Bouffées de chaleur", cat: "femme",
    description: "Sensations soudaines de chaleur, transpiration, autour de la ménopause.",
    alerte: "Saignements après la ménopause, symptômes invalidants : consulter.",
    remedes: [
      { t: "infusion", titre: "Sauge (cure courte)", plantes: ["sauge"], recette: "1 cuillère à café par tasse, 10 min.", poso: "2 tasses par jour, 2 semaines, puis pause." }
    ],
    hygiene: ["Vêtements en couches superposées", "Éviter boissons chaudes, alcool, épices", "Activité physique régulière"] },
  // Général
  { id: "fievre", nom: "Fièvre", cat: "general",
    description: "Température supérieure à 38 °C. C’est une réaction de défense ; l’objectif est le confort et la surveillance.",
    alerte: "Bébé de moins de 3 mois avec 38 °C : appeler le médecin ou le 15. Fièvre > 40 °C, plus de 3 jours, raideur de nuque, taches sur la peau qui ne s’effacent pas à la pression, somnolence, difficultés respiratoires, convulsions, retour d’un pays tropical.",
    remedes: [
      { t: "infusion", titre: "Sureau et tilleul", plantes: ["sureau","tilleul"], recette: "1 cuillère à café de chaque par tasse, 10 min.", poso: "3 tasses chaudes par jour : favorise la transpiration." },
      { t: "enveloppement", titre: "Enveloppement des mollets", plantes: [], recette: "Linges à l’eau tempérée, pieds chauds obligatoires.", poso: "10 min, renouveler 2 à 3 fois." },
      { t: "infusion", titre: "Reine-des-prés (adulte)", plantes: ["reine-des-pres"], recette: "1 cuillère à soupe par tasse, eau frémissante.", poso: "3 tasses par jour." }
    ],
    hygiene: ["Boire très régulièrement", "Se découvrir, chambre à 19 °C", "Repos", "Alimentation légère : bouillons, compotes"] },
  { id: "grippe", nom: "État grippal", cat: "general",
    description: "Fièvre, courbatures, frissons, fatigue intense, toux.",
    alerte: "Personne fragile (âgée, enceinte, malade chronique), difficultés respiratoires, aggravation après une amélioration, confusion.",
    remedes: [
      { t: "infusion", titre: "Tisane sudorifique", plantes: ["sureau","tilleul","thym"], recette: "1 cuillère à café de chaque, 10 min.", poso: "3 à 4 tasses chaudes par jour, au lit." },
      { t: "infusion", titre: "Citron chaud au miel", plantes: ["citron","miel"], recette: "Demi-citron, eau chaude, miel.", poso: "2 à 3 fois par jour." },
      { t: "decoction", titre: "Gingembre (frissons)", plantes: ["gingembre"], recette: "3 rondelles, 10 min.", poso: "2 tasses par jour." }
    ],
    hygiene: ["Repos complet", "Boire abondamment", "Isoler les proches fragiles, aérer"] },
  // Bouche
  { id: "aphtes", nom: "Aphtes & gencives", cat: "bouche",
    description: "Petites ulcérations douloureuses de la bouche, gencives sensibles.",
    alerte: "Aphtes très nombreux, récidivants, de plus de 2 semaines, avec fièvre ou ulcérations génitales.",
    remedes: [
      { t: "gargarisme", titre: "Bain de bouche à la sauge", plantes: ["sauge"], recette: "Infusion concentrée tiède.", poso: "3 à 4 fois par jour." },
      { t: "gargarisme", titre: "Bain de bouche à la myrtille", plantes: ["myrtille"], recette: "Décoction de baies sèches.", poso: "3 fois par jour." },
      { t: "compresse", titre: "Miel en application", plantes: ["miel"], recette: "Une goutte de miel sur l’aphte.", poso: "2 à 3 fois par jour." }
    ],
    hygiene: ["Éviter noix, gruyère, aliments acides pendant la crise", "Brosse à dents souple"] },
  { id: "dents", nom: "Mal de dents (en attendant)", cat: "bouche",
    description: "Douleur dentaire en attendant le rendez-vous chez le dentiste.",
    alerte: "Gonflement de la joue, fièvre, difficulté à avaler ou à ouvrir la bouche : urgence dentaire.",
    remedes: [
      { t: "compresse", titre: "Clou de girofle", plantes: ["clou-girofle"], recette: "Un clou mâchonné doucement contre la dent.", poso: "Au besoin." },
      { t: "gargarisme", titre: "Eau salée tiède", plantes: ["sel"], recette: "1 cuillère à café par verre.", poso: "3 à 4 fois par jour." },
      { t: "compresse", titre: "Froid sur la joue", plantes: [], recette: "Glace dans un linge.", poso: "15 min." }
    ],
    hygiene: ["Prendre rendez-vous chez le dentiste : ces remèdes ne soignent pas la cause"] },
  { id: "yeux", nom: "Yeux fatigués & irrités", cat: "bouche",
    description: "Yeux rouges, qui piquent, fatigués par les écrans, la poussière ou le vent.",
    alerte: "Douleur intense, baisse de vision, œil très rouge et douloureux, corps étranger, produit chimique (rincer 15 min puis urgence), sécrétions purulentes.",
    remedes: [
      { t: "compresse", titre: "Compresses de camomille", plantes: ["camomille"], recette: "Infusion filtrée très finement, refroidie, une compresse stérile par œil.", poso: "10 min, 2 fois par jour. Préparation du jour uniquement." },
      { t: "compresse", titre: "Compresses fraîches", plantes: [], recette: "Eau bouillie refroidie.", poso: "10 min." }
    ],
    hygiene: ["Règle 20-20-20 : toutes les 20 min, regarder à 6 m pendant 20 s", "Cligner souvent", "Ne pas se frotter les yeux"] },
  { id: "oreille", nom: "Oreilles & bouchon", cat: "bouche",
    description: "Sensation d’oreille bouchée après rhume ou baignade.",
    alerte: "Douleur d’oreille avec fièvre, écoulement, baisse d’audition brutale, vertiges, enfant qui se touche l’oreille en pleurant : consulter. Ne jamais rien introduire dans un tympan possiblement percé.",
    remedes: [
      { t: "compresse", titre: "Chaleur douce", plantes: [], recette: "Petit sachet de sel chauffé ou linge tiède contre l’oreille.", poso: "15 min." },
      { t: "inhalation", titre: "Inhalation", plantes: ["thym"], recette: "Si l’oreille est bouchée par un rhume.", poso: "2 fois par jour." }
    ],
    hygiene: ["Pas de cotons-tiges dans le conduit", "Se moucher une narine à la fois"] }
];

/* ---------- PRINCIPES D’HYGIÈNE DE VIE ---------- */
const PRINCIPES = [
  { id: "alimentation", titre: "Une alimentation simple", icone: "🥗",
    texte: "Le fondement de la santé familiale : des aliments peu transformés, de saison, beaucoup de légumes, de fruits, de céréales complètes et de légumineuses ; moins de viande, de sucre et de graisses cuites.",
    points: ["Légumes à chaque repas", "Céréales complètes et légumineuses", "Fruits de saison", "Peu de sucre et de produits industriels", "Repas du soir léger"] },
  { id: "mastication", titre: "Manger lentement", icone: "🍞",
    texte: "Bien mâcher, c’est commencer la digestion. Prendre le temps de ses repas, au calme, soulage l’estomac et rassasie mieux.",
    points: ["Poser la fourchette entre deux bouchées", "20 minutes au moins par repas", "Pas d’écrans à table"] },
  { id: "eau", titre: "L’eau, dedans et dehors", icone: "💧",
    texte: "Boire régulièrement de l’eau et profiter de ses vertus externes : douches fraîches, bains de pieds, compresses. L’hydrothérapie simple est un pilier des soins à domicile.",
    points: ["1,5 L d’eau par jour, davantage s’il fait chaud ou en cas de fièvre", "Finir la douche par de l’eau fraîche sur les jambes", "Bain de pieds chaud contre le froid et la tête lourde"] },
  { id: "air", titre: "Air pur & respiration", icone: "🌬️",
    texte: "Aérer chaque jour la maison, sortir au grand air, apprendre à respirer profondément par le ventre.",
    points: ["Ouvrir les fenêtres 10 minutes matin et soir", "Respiration abdominale 5 minutes par jour", "Éviter le tabac et les fumées"] },
  { id: "mouvement", titre: "Le mouvement quotidien", icone: "🚶",
    texte: "La marche est le meilleur des exercices : elle stimule la circulation, la digestion, le moral et le sommeil.",
    points: ["30 minutes de marche par jour", "Monter les escaliers", "Étirements le matin"] },
  { id: "sommeil", titre: "Le sommeil réparateur", icone: "😴",
    texte: "Se coucher et se lever à heures régulières, dormir dans une chambre fraîche et aérée.",
    points: ["7 à 9 heures pour un adulte", "Se coucher dès les premiers signes de fatigue", "Chambre à 18 °C"] },
  { id: "proprete", titre: "Propreté & soins du corps", icone: "🧼",
    texte: "Une hygiène simple prévient bien des maux : mains lavées, soins des dents, peau ménagée par des savons doux.",
    points: ["Lavage des mains avant les repas et après les toilettes", "Brossage des dents 2 fois par jour", "Friction sèche au gant de crin pour la circulation"] },
  { id: "soleil", titre: "Lumière & soleil", icone: "☀️",
    texte: "La lumière du jour règle l’horloge interne et apporte la vitamine D. Le soleil se prend avec modération.",
    points: ["Lumière naturelle le matin", "Éviter le soleil entre 12 h et 16 h l’été", "Se protéger la peau"] },
  { id: "sobriete", titre: "Sobriété", icone: "⚖️",
    texte: "Modérer l’alcool, éviter le tabac, ne pas abuser du café : le corps garde ainsi ses forces pour se défendre.",
    points: ["Alcool : pas tous les jours", "Arrêt du tabac (Tabac Info Service : 39 89)", "Café : pas après 14 h"] },
  { id: "moral", titre: "Le moral & le calme", icone: "🕊️",
    texte: "Le calme intérieur participe à la santé : temps de repos, liens avec les autres, activités qui font plaisir.",
    points: ["Un moment calme chaque jour", "Garder des liens sociaux", "Demander de l’aide quand ça ne va pas"] }
];

/* ---------- URGENCES ---------- */
const URGENCES = {
  numeros: [
    { num: "15", nom: "SAMU", desc: "Urgence médicale, conseil médical, centre antipoison" },
    { num: "112", nom: "Numéro d’urgence européen", desc: "Depuis n’importe quel pays de l’UE" },
    { num: "18", nom: "Pompiers", desc: "Incendie, accident, secours à personne" },
    { num: "114", nom: "Urgence sourds & malentendants", desc: "Par SMS ou application" },
    { num: "3114", nom: "Prévention du suicide", desc: "24 h/24, gratuit" },
    { num: "116117", nom: "Médecin de garde", desc: "Soirs, week-ends, jours fériés (selon région)" }
  ],
  signes: [
    "Douleur ou serrement dans la poitrine, qui irradie dans le bras ou la mâchoire",
    "Difficulté à respirer, lèvres bleues",
    "Visage qui se déforme, bras faible, difficulté à parler (AVC : chaque minute compte)",
    "Perte de connaissance, convulsions, confusion soudaine",
    "Mal de tête brutal et très violent",
    "Fièvre avec raideur de nuque ou taches violacées sur la peau",
    "Bébé de moins de 3 mois avec fièvre ≥ 38 °C",
    "Gonflement du visage, de la langue, après piqûre ou aliment",
    "Brûlure étendue, profonde ou au visage",
    "Saignement abondant qui ne s’arrête pas",
    "Vomissements de sang, selles noires",
    "Déshydratation : bouche sèche, plus d’urines, somnolence",
    "Ingestion d’un produit toxique ou de plantes inconnues"
  ]
};

const MESURES = [
  { label: "1 cuillère à café de plante sèche (feuilles)", val: "≈ 1 g" },
  { label: "1 cuillère à soupe de plante sèche (feuilles, fleurs)", val: "≈ 2 à 3 g" },
  { label: "1 cuillère à café de graines", val: "≈ 2 à 3 g" },
  { label: "1 cuillère à soupe de racine coupée", val: "≈ 5 g" },
  { label: "1 pincée", val: "≈ 0,5 g" },
  { label: "1 poignée", val: "≈ 15 à 30 g" },
  { label: "1 tasse", val: "150 à 200 ml" },
  { label: "1 bol", val: "300 à 350 ml" },
  { label: "1 verre", val: "≈ 200 ml" },
  { label: "1 cuillère à café de liquide", val: "5 ml" },
  { label: "1 cuillère à soupe de liquide", val: "15 ml" },
  { label: "Plante fraîche", val: "≈ 3 fois la dose de plante sèche" }
];

const AGES = [
  { label: "Adulte", coef: 1 },
  { label: "Adolescent 12-16 ans", coef: 0.75 },
  { label: "Enfant 7-11 ans", coef: 0.5 },
  { label: "Enfant 3-6 ans", coef: 0.33 },
  { label: "Moins de 3 ans", coef: 0 }
];
