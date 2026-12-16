import type { Classroom, CourseModule, LessonBlock, RichText, Step, WorkshopTheme } from "@musikids/contracts/student/contracts";

/**
 * Contenus de démonstration servis par le serveur simulé. En production,
 * ils viennent de l'API (saisis par l'équipe pédagogique dans la
 * plateforme d'administration) et ont exactement la même forme.
 */

type Question = Step["bank"]["questions"][number];

/** Texte enrichi : les passages entre *astérisques* sont en gras. */
function rich(text: string): RichText {
  return text.split("*").map((part, i) => (i % 2 === 1 ? { text: part, strong: true } : { text: part }));
}
const p = (text: string): LessonBlock => ({ type: "text", content: rich(text) });
const tip = (text: string): LessonBlock => ({ type: "tip", content: rich(text) });

/** Question à choix texte ; la bonne réponse est la première de la liste. */
function q(id: string, topic: string, prompt: string, answers: string[]): Question {
  return {
    id,
    prompt,
    topic,
    choices: answers.map((label, i) => ({ id: `${id}-${i}`, label })),
    answerId: `${id}-0`,
  };
}

const SYMBOLS = { noire: "n-q", blanche: "n-h", ronde: "n-w", croches: "n-8" } as const;
type SymbolName = keyof typeof SYMBOLS;

/** Question dont les réponses sont des figures de notes. */
function qFig(id: string, topic: string, prompt: string, answer: SymbolName, others: SymbolName[]): Question {
  return {
    id,
    prompt,
    topic,
    choices: [answer, ...others].map((s) => ({ id: `${id}-${s}`, figure: { kind: "rhythm" as const, symbol: SYMBOLS[s] } })),
    answerId: `${id}-${answer}`,
  };
}

/** Question qui montre une figure et demande sa durée ou son nom. */
function qShow(id: string, topic: string, prompt: string, symbol: SymbolName, answers: string[]): Question {
  return { ...q(id, topic, prompt, answers), figure: { kind: "rhythm", symbol: SYMBOLS[symbol] } };
}

function step(
  moduleId: string,
  number: number,
  title: string,
  subtitle: string,
  free: boolean,
  lesson: LessonBlock[] = [],
  questions: Question[] = [],
  generators: Step["bank"]["generators"] = [],
): Step {
  return { id: `${moduleId}-${number}`, number, title, subtitle, free, lesson, bank: { questions, generators } };
}

const RHYTHM_BASICS: Question[] = [
  q("rb1", "la pulsation", "La pulsation, c'est…", ["Un battement régulier", "Une note aiguë", "Un silence", "Une mélodie"]),
  q("rb2", "le temps", "Un temps, c'est…", ["Un battement de la pulsation", "Une minute", "Une note très longue", "Le nom d'une note"]),
  q("rb3", "le temps", "Quand on compte « 1, 2, 3, 4 », combien y a-t-il de temps ?", ["4", "2", "3", "1"]),
];

const solfege: Step[] = [
  step("solfege", 1, "Aigu ou grave", "Écouter la hauteur", true,
    [
      p("Un son *aigu* est haut et léger, comme un oiseau qui chante. Un son *grave* est bas et profond, comme un ours qui grogne."),
      { type: "listen", label: "Écouter un son grave puis aigu", notes: ["C3", "C5"] },
      tip("Astuce : sur un piano, les sons graves sont à gauche et les sons aigus à droite."),
    ],
    [
      q("s1a", "aigu et grave", "Un oiseau qui chante fait un son plutôt…", ["Aigu", "Grave"]),
      q("s1b", "aigu et grave", "Un ours qui grogne fait un son plutôt…", ["Grave", "Aigu"]),
      q("s1c", "aigu et grave", "Sur un piano, les sons graves sont…", ["À gauche", "À droite", "Au milieu"]),
      q("s1d", "aigu et grave", "Sur un piano, les sons aigus sont…", ["À droite", "À gauche", "Au milieu"]),
      q("s1e", "aigu et grave", "Une grosse contrebasse joue plutôt des sons…", ["Graves", "Aigus"]),
      q("s1f", "aigu et grave", "Une petite flûte joue plutôt des sons…", ["Aigus", "Graves"]),
      q("s1g", "aigu et grave", "Un son grave est…", ["Bas et profond", "Haut et léger", "Très court"]),
      q("s1h", "aigu et grave", "Un son aigu est…", ["Haut et léger", "Bas et profond", "Toujours fort"]),
      q("s1i", "aigu et grave", "Une souris qui couine fait un son…", ["Aigu", "Grave"]),
      q("s1j", "aigu et grave", "Un grand tambour fait un son…", ["Grave", "Aigu"]),
      q("s1k", "aigu et grave", "Quand une mélodie monte, les sons deviennent…", ["Plus aigus", "Plus graves", "Plus courts"]),
    ]),
  step("solfege", 2, "Long ou court", "Écouter la durée", true,
    [
      p("Un son peut durer *longtemps*, comme une sirène, ou être *court*, comme une goutte d'eau qui tombe."),
      { type: "listen", label: "Écouter un son long puis des sons courts", beats: [4, 0.5, 0.5, 0.5, 0.5] },
    ],
    [
      q("s2a", "long et court", "Une goutte d'eau qui tombe fait un son…", ["Court", "Long"]),
      q("s2b", "long et court", "Une sirène de pompiers fait un son…", ["Long", "Court"]),
      q("s2c", "long et court", "Un claquement de mains est un son…", ["Court", "Long"]),
      q("s2d", "long et court", "Un son long…", ["Dure longtemps", "Est toujours aigu", "Est toujours fort"]),
      q("s2e", "long et court", "Un son court…", ["S'arrête vite", "Est toujours grave", "Est toujours doux"]),
      q("s2f", "long et court", "Le « tic » d'une horloge est un son…", ["Court", "Long"]),
      q("s2g", "long et court", "Quand tu chantes « Ahhhhh » sans t'arrêter, le son est…", ["Long", "Court"]),
      q("s2h", "long et court", "La durée d'un son, c'est…", ["Le temps qu'il dure", "Sa hauteur", "Sa force"]),
      q("s2i", "long et court", "Un coup de tambour sec est un son…", ["Court", "Long"]),
      q("s2j", "long et court", "Une cloche qui résonne fait un son…", ["Long", "Court"]),
    ]),
  step("solfege", 3, "La pulsation", "Le cœur de la musique", true,
    [
      p("La *pulsation* est le battement régulier de la musique, comme le tic-tac d'une horloge ou les battements de ton cœur."),
      { type: "listen", label: "Écouter la pulsation", beats: [1, 1, 1, 1, 1, 1, 1, 1] },
      tip("Astuce : quand tu marches en rythme sur une chanson, tes pas suivent la pulsation."),
    ],
    [
      ...RHYTHM_BASICS,
      q("s3a", "la pulsation", "La pulsation ressemble…", ["Au tic-tac d'une horloge", "Au chant d'un oiseau", "À un silence"]),
      q("s3b", "la pulsation", "La pulsation est…", ["Régulière", "Toujours plus rapide", "Toujours plus lente"]),
      q("s3c", "la pulsation", "Quand tu marches sur une chanson, tes pas suivent…", ["La pulsation", "Les paroles", "Le titre"]),
      q("s3d", "la pulsation", "Si la pulsation est rapide, la musique paraît…", ["Rapide", "Lente", "Grave"]),
      q("s3e", "la pulsation", "Ton cœur bat…", ["Comme une pulsation", "Comme une mélodie", "Comme un accord"]),
      q("s3f", "la pulsation", "On peut frapper la pulsation…", ["Avec les mains", "Seulement au piano", "Seulement en chantant"]),
      q("s3g", "la pulsation", "La pulsation s'arrête-t-elle au milieu d'une chanson ?", ["Non, elle continue", "Oui, toujours", "Seulement à la fin du couplet"]),
    ]),
  step("solfege", 4, "La portée", "Cinq lignes pour écrire", true,
    [
      p("On écrit la musique sur une *portée* : *5 lignes* et *4 interlignes*. On compte les lignes *de bas en haut*."),
      { type: "staff", clef: "treble", notes: ["E4", "G4", "B4", "D5", "F5"], labels: false },
      p("Au début de la portée, la *clé de sol* donne le nom des notes. Elle s'enroule autour de la *2ᵉ ligne*."),
    ],
    [
      q("s4a", "la portée", "Combien de lignes a une portée ?", ["5", "4", "6", "3"]),
      q("s4b", "la portée", "Combien d'interlignes a une portée ?", ["4", "5", "3", "6"]),
      q("s4c", "la portée", "On compte les lignes de la portée…", ["De bas en haut", "De haut en bas", "De gauche à droite"]),
      q("s4d", "la clé de sol", "La clé de sol s'enroule autour de la…", ["2ᵉ ligne", "1ʳᵉ ligne", "3ᵉ ligne", "5ᵉ ligne"]),
      q("s4e", "la clé de sol", "La clé se place…", ["Au début de la portée", "À la fin de la portée", "Au milieu"]),
      q("s4f", "la portée", "Un interligne, c'est…", ["L'espace entre deux lignes", "Une ligne en gras", "Une note"]),
      q("s4g", "la portée", "La ligne du bas s'appelle…", ["La 1ʳᵉ ligne", "La 5ᵉ ligne", "La ligne du milieu"]),
      q("s4h", "la portée", "La ligne du milieu est la…", ["3ᵉ ligne", "2ᵉ ligne", "4ᵉ ligne"]),
      q("s4i", "la clé de sol", "La clé de sol donne…", ["Le nom des notes", "La vitesse", "La force du son"]),
      q("s4j", "la portée", "Plus une note est haut sur la portée, plus elle est…", ["Aiguë", "Grave", "Longue"]),
    ]),
  step("solfege", 5, "Le temps", "Compter en musique", true,
    [
      p("La pulsation se compte en *temps* : « 1, 2, 3, 4 ». Chaque battement est un temps."),
      { type: "listen", label: "Compter 4 temps avec moi", beats: [1, 1, 1, 1] },
    ],
    [
      ...RHYTHM_BASICS,
      q("s5a", "le temps", "On compte les temps…", ["Régulièrement", "De plus en plus vite", "Au hasard"]),
      q("s5b", "le temps", "Après « 1, 2, 3 », on dit…", ["4", "1", "5"]),
      q("s5c", "le temps", "Pour compter les temps, on peut…", ["Taper du pied", "Chanter plus fort", "Siffler une mélodie"]),
      q("s5d", "le temps", "Un temps dure…", ["Un battement", "Une chanson entière", "Une note aiguë"]),
      q("s5e", "le temps", "Si on compte vite, les temps sont…", ["Plus courts", "Plus longs", "Plus aigus"]),
      q("s5f", "le temps", "Combien de temps dans « 1, 2 » ?", ["2", "1", "3"]),
      q("s5g", "le temps", "Le métronome sert à…", ["Donner les temps", "Accorder le piano", "Écrire des notes"]),
    ]),
  step("solfege", 6, "La noire", "Une note d'un temps", true,
    [
      { type: "figures", items: [{ symbol: "n-q", label: "Noire", beats: 1 }], highlight: 0 },
      p("La *noire* a une tête pleine et une hampe. Elle dure *1 temps*."),
      { type: "listen", label: "Écouter des noires", beats: [1, 1, 1, 1] },
    ],
    [
      qShow("s6a", "la noire", "Combien de temps dure cette note ?", "noire", ["1 temps", "2 temps", "4 temps", "½ temps"]),
      qShow("s6b", "la noire", "Comment s'appelle cette note ?", "noire", ["Noire", "Blanche", "Ronde", "Croche"]),
      qFig("s6c", "la noire", "Quelle note dure 1 temps ?", "noire", ["blanche", "ronde", "croches"]),
      q("s6d", "la noire", "La noire a une tête…", ["Pleine", "Creuse", "Carrée"]),
      q("s6e", "la noire", "La noire a-t-elle une hampe ?", ["Oui", "Non"]),
      q("s6f", "la noire", "4 noires durent…", ["4 temps", "2 temps", "1 temps", "8 temps"]),
      q("s6g", "la noire", "2 noires durent…", ["2 temps", "1 temps", "4 temps"]),
      q("s6h", "la noire", "La hampe, c'est…", ["Le petit bâton de la note", "La tête de la note", "Un silence"]),
      q("s6i", "la noire", "3 noires durent…", ["3 temps", "6 temps", "1 temps"]),
      q("s6j", "la noire", "Une noire, c'est un son…", ["D'un temps", "De deux temps", "Sans durée"]),
    ]),
  step("solfege", 7, "La blanche et la ronde", "Les notes longues", true,
    [
      { type: "figures", items: [
        { symbol: "n-q", label: "Noire", beats: 1 },
        { symbol: "n-h", label: "Blanche", beats: 2 },
        { symbol: "n-w", label: "Ronde", beats: 4 },
      ], highlight: 1 },
      p("La blanche est creuse, avec une hampe : elle dure *2 temps*. La ronde n'a pas de hampe : elle dure *4 temps*."),
      { type: "listen", label: "Écouter et compter avec moi", beats: [1, 1, 2, 4] },
      tip("Astuce : 1 ronde = 2 blanches = 4 noires."),
    ],
    [
      qFig("s7a", "la ronde", "Quelle note dure 4 temps ?", "ronde", ["noire", "blanche", "croches"]),
      qFig("s7b", "la blanche", "Quelle note dure 2 temps ?", "blanche", ["noire", "ronde", "croches"]),
      qShow("s7c", "la blanche", "Combien de temps dure cette note ?", "blanche", ["2 temps", "1 temps", "4 temps", "3 temps"]),
      qShow("s7d", "la ronde", "Combien de temps dure cette note ?", "ronde", ["4 temps", "2 temps", "1 temps", "3 temps"]),
      qShow("s7e", "la blanche", "Comment s'appelle cette note ?", "blanche", ["Blanche", "Noire", "Ronde"]),
      qShow("s7f", "la ronde", "Comment s'appelle cette note ?", "ronde", ["Ronde", "Blanche", "Noire"]),
      q("s7g", "la ronde", "1 ronde dure autant que…", ["2 blanches", "2 noires", "3 noires", "1 blanche"]),
      q("s7h", "la blanche", "1 blanche dure autant que…", ["2 noires", "4 noires", "1 noire"]),
      q("s7i", "la ronde", "La ronde a-t-elle une hampe ?", ["Non", "Oui"]),
      q("s7j", "la blanche", "La blanche a une tête…", ["Creuse", "Pleine"]),
      q("s7k", "la ronde", "1 ronde dure autant que…", ["4 noires", "3 noires", "2 noires"]),
      q("s7l", "la blanche", "Une blanche et deux noires durent…", ["4 temps", "3 temps", "2 temps"]),
    ]),
  step("solfege", 8, "Les silences", "Se taire en rythme", true,
    [
      p("Un *silence* est un moment où l'on ne joue pas, mais où l'on continue de compter. Le *soupir* dure 1 temps, la *demi-pause* 2 temps et la *pause* 4 temps."),
      { type: "listen", label: "Écouter : son, silence, son, silence", beats: [1, 1, 1, 1] },
      tip("Astuce : le soupir vaut une noire, la demi-pause une blanche, la pause une ronde."),
    ],
    [
      q("s8a", "les silences", "Le soupir dure…", ["1 temps", "2 temps", "4 temps"]),
      q("s8b", "les silences", "La demi-pause dure…", ["2 temps", "1 temps", "4 temps"]),
      q("s8c", "les silences", "La pause dure…", ["4 temps", "2 temps", "1 temps"]),
      q("s8d", "les silences", "Pendant un silence, on…", ["Continue de compter", "Arrête de compter", "Joue plus fort"]),
      q("s8e", "les silences", "Le soupir vaut…", ["Une noire", "Une blanche", "Une ronde"]),
      q("s8f", "les silences", "La demi-pause vaut…", ["Une blanche", "Une noire", "Une ronde"]),
      q("s8g", "les silences", "La pause vaut…", ["Une ronde", "Une blanche", "Une noire"]),
      q("s8h", "les silences", "Un silence, c'est…", ["Un moment sans son", "Un son très doux", "Une note grave"]),
      q("s8i", "les silences", "2 soupirs durent autant qu'…", ["Une demi-pause", "Une pause", "Une noire"]),
      q("s8j", "les silences", "La demi-pause se pose…", ["Sur la 3ᵉ ligne", "Sous la 4ᵉ ligne", "Sur la 1ʳᵉ ligne"]),
    ]),
  step("solfege", 9, "Do Ré Mi sur la portée", "Lire les premières notes", false,
    [
      p("En clé de sol, le *Do* se pose sur une petite *ligne supplémentaire* sous la portée. Le *Ré* est juste en dessous de la 1ʳᵉ ligne, et le *Mi* sur la 1ʳᵉ ligne."),
      { type: "staff", clef: "treble", notes: ["C4", "D4", "E4"], labels: true },
      { type: "listen", label: "Écouter Do, Ré, Mi", notes: ["C4", "D4", "E4"] },
    ],
    [q("s9a", "la lecture des notes", "Le Do du milieu se pose…", ["Sur une ligne supplémentaire", "Sur la 1ʳᵉ ligne", "Dans le 1ᵉʳ interligne"])],
    [{ kind: "staff-naming", clef: "treble", low: "C4", high: "E4" }]),
  step("solfege", 10, "Fa et Sol", "Monter sur la portée", false,
    [
      p("Le *Fa* est dans le 1ᵉʳ interligne. Le *Sol* est sur la *2ᵉ ligne*, celle où s'enroule la clé de sol."),
      { type: "staff", clef: "treble", notes: ["C4", "D4", "E4", "F4", "G4"], labels: true },
    ],
    [q("s10a", "la lecture des notes", "La clé de sol s'enroule autour de la note…", ["Sol", "Fa", "Mi"])],
    [{ kind: "staff-naming", clef: "treble", low: "C4", high: "G4" }]),
  step("solfege", 11, "La, Si, Do aigu", "Toute la gamme", false,
    [
      p("Après le Sol viennent le *La* (2ᵉ interligne), le *Si* (3ᵉ ligne) et le *Do aigu* (3ᵉ interligne). On a fait toute la gamme !"),
      { type: "staff", clef: "treble", notes: ["C4", "D4", "E4", "F4", "G4", "A4", "B4", "C5"], labels: true },
      { type: "listen", label: "Écouter la gamme de Do", notes: ["C4", "D4", "E4", "F4", "G4", "A4", "B4", "C5"] },
    ],
    [],
    [{ kind: "staff-naming", clef: "treble", low: "C4", high: "C5" }]),
  step("solfege", 12, "Les croches", "Deux sons dans un temps", false,
    [
      { type: "figures", items: [{ symbol: "n-q", label: "Noire", beats: 1 }, { symbol: "n-8", label: "2 croches", beats: 1 }], highlight: 1 },
      p("Deux *croches* reliées par une barre durent *1 temps* à elles deux : chacune dure un *demi-temps*."),
      { type: "listen", label: "Écouter noires et croches", beats: [1, 0.5, 0.5, 1, 0.5, 0.5] },
    ],
    [
      qFig("s12a", "les croches", "Quelles notes font 2 sons dans 1 temps ?", "croches", ["noire", "blanche", "ronde"]),
      qShow("s12b", "les croches", "Ces 2 croches durent en tout…", "croches", ["1 temps", "2 temps", "½ temps"]),
      q("s12c", "les croches", "Une croche seule dure…", ["½ temps", "1 temps", "2 temps"]),
      q("s12d", "les croches", "2 croches valent…", ["Une noire", "Une blanche", "Une ronde"]),
      q("s12e", "les croches", "4 croches valent…", ["Une blanche", "Une noire", "Une ronde"]),
      q("s12f", "les croches", "Les croches sont reliées par…", ["Une barre", "Un point", "Une clé"]),
      q("s12g", "les croches", "8 croches valent…", ["Une ronde", "Une blanche", "Deux noires"]),
      q("s12h", "les croches", "Une noire et deux croches durent…", ["2 temps", "3 temps", "1 temps"]),
      q("s12i", "les croches", "On dit souvent les croches avec…", ["« Ti-ti »", "« Taaa »", "« Taaaaa »"]),
      q("s12j", "les croches", "La noire se dit…", ["« Ta »", "« Ti-ti »", "« Taaaa »"]),
    ]),
  step("solfege", 13, "La mesure à 2 et 4 temps", "Ranger les temps", false),
  step("solfege", 14, "La clé de fa", "Les notes graves", false,
    [
      p("La *clé de fa* sert aux notes graves. Ses deux points entourent la *4ᵉ ligne* : c'est le *Fa*. La 1ʳᵉ ligne est le *Sol*."),
      { type: "staff", clef: "bass", notes: ["G2", "A2", "B2", "C3", "D3", "E3", "F3"], labels: true },
    ],
    [],
    [{ kind: "staff-naming", clef: "bass", low: "G2", high: "C4" }]),
  ...[
    ["La mesure à 3 temps", "Valse et menuet"],
    ["Le point", "Allonger une note"],
    ["La liaison", "Relier deux notes"],
    ["Les nuances", "Doux et fort"],
    ["Le tempo", "Lent et rapide"],
    ["Les lignes supplémentaires", "Sortir de la portée"],
    ["Le dièse et le bémol", "Les altérations"],
    ["Les intervalles", "Mesurer l'écart"],
    ["La gamme de Do", "Monter et descendre"],
    ["Grand quiz final", "Tout le module"],
  ].map(([title, subtitle], i) => step("solfege", 15 + i, title ?? "", subtitle ?? "", false)),
];

const piano: Step[] = [
  step("piano", 1, "Le clavier", "Touches blanches et noires", false,
    [
      p("Le clavier a des touches *blanches* et des touches *noires*. Les noires sont rangées par groupes de *2* et de *3*."),
      tip("Astuce : regarde les groupes de 2 touches noires, ils t'aideront à trouver le Do."),
    ],
    [
      q("p1a", "le clavier", "Les touches noires sont rangées par groupes de…", ["2 et 3", "4 et 5", "1 et 2"]),
      q("p1b", "le clavier", "Les sons graves du piano sont…", ["À gauche", "À droite"]),
      q("p1c", "le clavier", "Les sons aigus du piano sont…", ["À droite", "À gauche"]),
      q("p1d", "le clavier", "Combien y a-t-il de touches blanches entre deux Do ?", ["7", "5", "8", "12"]),
      q("p1e", "le clavier", "Les touches noires sont…", ["Plus courtes", "Plus longues", "Plus larges"]),
      q("p1f", "le clavier", "Le piano est un instrument…", ["À clavier", "À vent", "À cordes frottées"]),
      q("p1g", "le clavier", "Pour jouer du piano, on utilise…", ["Ses doigts", "Un archet", "Son souffle"]),
      q("p1h", "le clavier", "Les touches blanches portent les notes…", ["Do Ré Mi Fa Sol La Si", "Seulement Do et Ré", "Aucune note"]),
      q("p1i", "le clavier", "Un groupe de 3 touches noires est suivi d'…", ["Un groupe de 2", "Un autre groupe de 3", "Rien"]),
      q("p1j", "le clavier", "La pédale de droite du piano sert à…", ["Faire durer le son", "Changer de note", "Accorder le piano"]),
    ]),
  step("piano", 2, "Trouver le Do", "Le repère du clavier", false,
    [p("Le *Do* est la touche blanche juste à *gauche* d'un groupe de *2 touches noires*.")],
    [
      q("p2a", "le Do", "Le Do est juste à gauche d'un groupe de…", ["2 touches noires", "3 touches noires", "4 touches noires"]),
      q("p2b", "le Do", "Le Do est une touche…", ["Blanche", "Noire"]),
      q("p2c", "le Do", "Après le Do, la touche blanche suivante est…", ["Ré", "Si", "Fa"]),
      q("p2d", "le Do", "Avant le Do, la touche blanche précédente est…", ["Si", "Ré", "La"]),
      q("p2e", "le Do", "Combien de Do y a-t-il sur un piano ?", ["Plusieurs", "Un seul", "Aucun"]),
      q("p2f", "le Do", "Le Do du milieu est aussi appelé…", ["Do central", "Do noir", "Do final"]),
      q("p2g", "le Do", "Le Fa est juste à gauche d'un groupe de…", ["3 touches noires", "2 touches noires"]),
      q("p2h", "le Do", "Entre Do et Ré, il y a…", ["Une touche noire", "Deux touches noires", "Rien"]),
      q("p2i", "le Do", "Entre Mi et Fa, il y a…", ["Aucune touche noire", "Une touche noire", "Deux touches noires"]),
      q("p2j", "le Do", "Do, Ré et Mi entourent…", ["2 touches noires", "3 touches noires"]),
    ]),
  step("piano", 3, "Do Ré Mi au piano", "Mes premiers doigtés", false,
    [
      p("Pose le *pouce* (doigt 1) sur le Do, l'*index* (2) sur le Ré et le *majeur* (3) sur le Mi."),
      { type: "listen", label: "Écouter Do Ré Mi Ré Do", notes: ["C4", "D4", "E4", "D4", "C4"] },
    ],
    [q("p3a", "les doigtés", "Le pouce porte le numéro…", ["1", "5", "2"])],
    [{ kind: "staff-naming", clef: "treble", low: "C4", high: "E4" }]),
  ...["La main gauche", "Fa et Sol", "Les deux mains", "Petites mélodies", "Le rythme au piano", "Les accords", "Jouer plus vite",
    "Les nuances au piano", "La pédale", "Do à Do", "La clé de fa au piano", "Mains ensemble", "Petites pièces", "Le legato",
    "Le staccato", "Mon premier concert", "Grand quiz final"].map((title, i) => step("piano", 4 + i, title, "Piano", false)),
];

function instrumentSteps(moduleId: string, name: string, titles: string[]): Step[] {
  return titles.map((title, i) =>
    i === 0
      ? step(moduleId, 1, title, name, false,
          [p(`Découvre ${name.toLowerCase() === "flûte à bec" ? "la flûte à bec" : `le ${name.toLowerCase()}`} : comment il est fait et comment on en joue.`)],
          [
            q(`${moduleId}a`, "l'instrument", `Pour bien jouer, on se tient…`, ["Droit et détendu", "Courbé", "Allongé"]),
            q(`${moduleId}b`, "l'instrument", "Avant de jouer, il faut…", ["Accorder ou préparer son instrument", "Courir", "Manger"]),
            q(`${moduleId}c`, "l'instrument", "Un instrument se range…", ["Dans son étui", "Par terre", "Au soleil"]),
            q(`${moduleId}d`, "l'instrument", "Pour progresser, le mieux est de jouer…", ["Un peu chaque jour", "Une fois par mois", "Jamais"]),
            q(`${moduleId}e`, "l'instrument", "Écouter les autres musiciens aide à…", ["Jouer ensemble", "Jouer plus fort", "Aller plus vite"]),
            q(`${moduleId}f`, "l'instrument", "Si on a mal en jouant, on…", ["S'arrête et on le dit", "Continue", "Joue plus fort"]),
            q(`${moduleId}g`, "l'instrument", "La partition sert à…", ["Lire la musique", "Nettoyer l'instrument", "Rien"]),
            q(`${moduleId}h`, "l'instrument", "Un professeur de musique aide à…", ["Apprendre", "Ranger sa chambre"]),
            q(`${moduleId}i`, "l'instrument", "Respirer calmement aide à…", ["Rester concentré", "Jouer faux"]),
            q(`${moduleId}j`, "l'instrument", "On salue le public…", ["À la fin du morceau", "Au milieu", "Jamais"]),
          ])
      : step(moduleId, i + 1, title, name, false),
  );
}

export const SEED_MODULES: CourseModule[] = [
  { id: "solfege", name: "Solfège", level: "Initiation", color: "pink", illustration: "ill-staff", totalSteps: 24, steps: solfege },
  { id: "piano", name: "Piano", level: "Initiation", color: "peach", illustration: "ill-piano", totalSteps: 20, steps: piano },
  { id: "guitare", name: "Guitare", level: "Initiation", color: "mint", illustration: "ill-guitar", totalSteps: 8,
    steps: instrumentSteps("guitare", "Guitare", ["Découvrir la guitare", "Tenir la guitare", "Les cordes à vide", "Mon premier accord", "Gratter en rythme", "Deux accords", "Une chanson", "Grand quiz final"]) },
  { id: "clarinette", name: "Clarinette", level: "Initiation", color: "lilac", illustration: "ill-clarinet", totalSteps: 8,
    steps: instrumentSteps("clarinette", "Clarinette", ["Découvrir la clarinette", "Monter la clarinette", "L'anche", "Souffler un son", "Les premières notes", "Tenir un son", "Une mélodie", "Grand quiz final"]) },
  { id: "violon", name: "Violon", level: "Initiation", color: "sand", illustration: "ill-violin", totalSteps: 8,
    steps: instrumentSteps("violon", "Violon", ["Découvrir le violon", "Tenir le violon", "Tenir l'archet", "Les cordes à vide", "Le premier doigt", "Tirer et pousser", "Une mélodie", "Grand quiz final"]) },
  { id: "flute", name: "Flûte à bec", level: "Initiation", color: "grey", illustration: "ill-recorder", totalSteps: 8,
    steps: instrumentSteps("flute", "Flûte à bec", ["Découvrir la flûte", "Souffler doucement", "Le Si", "Le La", "Le Sol", "Si La Sol", "Une mélodie", "Grand quiz final"]) },
];

const ex = (
  id: string, name: string, description: string, path: string, free: boolean,
  icon: WorkshopTheme["exercises"][number]["icon"], color: WorkshopTheme["exercises"][number]["color"],
) => ({ id, name, description, path, free, icon, color });

export const SEED_WORKSHOPS: WorkshopTheme[] = [
  { id: "intervalles", name: "Intervalles", category: "ear", summary: "Oreille · 1 jeu", color: "peach", illustration: "ill-piano",
    exercises: [ex("intervals", "Quel intervalle ?", "Tierces, quartes, quintes, octave", "/exercice/oreille/intervals", true, "headphones", "peach")] },
  { id: "rythme", name: "Rythme et clapback", category: "rhythm", summary: "Rythme · 5 jeux", color: "sand", illustration: "ill-conga",
    exercises: [
      ex("clap1", "Clapback une main", "Tableau, cartes 1 à 3", "/exercice/clapback?card=1", true, "music", "sand"),
      ex("clap2", "Clapback deux mains", "Carte 14 · 3 contre 2 · en paysage", "/exercice/clapback-deux-mains", false, "users", "peach"),
      ex("canon", "Canons rythmiques", "Entre au repère 2", "/exercice/canon", false, "music", "mint"),
      ex("rdict", "Dictée rythmique", "Écoute, puis choisis le rythme", "/exercice/dictee-rythmique", false, "headphones", "pink"),
      ex("rread", "Lecture rythmique", "À vue, avec métronome", "/exercice/clapback?card=1&mode=sight", false, "book", "lilac"),
    ] },
  { id: "accords", name: "Accords", category: "ear", summary: "Oreille · 1 jeu", color: "mint", illustration: "ill-guitar",
    exercises: [ex("chords", "Majeur ou mineur ?", "Joyeux, triste, tendu…", "/exercice/oreille/chords", false, "headphones", "mint")] },
  { id: "lecture", name: "Lecture de notes", category: "reading", summary: "Clés de sol et de fa", color: "pink", illustration: "ill-staff",
    exercises: [
      ex("name-treble", "Clé de sol", "Écris le nom des notes", "/exercice/lecture-notes?clef=treble", true, "book", "pink"),
      ex("name-bass", "Clé de fa", "Écris le nom des notes", "/exercice/lecture-notes?clef=bass", false, "book", "lilac"),
    ] },
  { id: "notes-oreille", name: "Notes à l'oreille", category: "ear", summary: "Oreille · 1 jeu", color: "lilac", illustration: "i-headphones",
    exercises: [ex("notes", "Quelle note ?", "Après le Do de départ", "/exercice/oreille/notes", true, "headphones", "lilac")] },
  { id: "dictee", name: "Dictée mélodique", category: "ear", summary: "Écrire ce qu'on entend", color: "grey", illustration: "dictation",
    exercises: [ex("dictation", "Dictée en clé de sol", "Do majeur · 3 ou 4 notes", "/exercice/dictee", false, "headphones", "grey")] },
];

const DAY = 86_400_000;

export function seedClassrooms(now: number): Classroom[] {
  return [
    {
      id: "initiation-1",
      name: "Initiation 1",
      teacher: "M. Martin",
      studentCount: 18,
      schedule: "Jeudi 17 h",
      color: "mint",
      message: "Bravo pour jeudi ! Cette semaine : la blanche.",
      items: [
        { id: "quiz-jeudi", kind: "live", title: "Quiz du jeudi", subtitle: "Quiz en direct · ouvert", dueAt: null, status: "todo", grade: null, path: null, feedback: null },
        { id: "hw-clapback", kind: "homework", title: "Clapback · carte 2", subtitle: "Lignes 1 à 5 · une main", dueAt: now + 2 * DAY, status: "todo", grade: null, path: "/exercice/clapback?card=2&homework=hw-clapback", feedback: null },
        { id: "hw-chant", kind: "recording", title: "Chanter Frère Jacques", subtitle: "Enregistrement · 1 min", dueAt: now + 5 * DAY, status: "todo", grade: null, path: null, feedback: null },
        { id: "team-intervals", kind: "team", title: "Les intervalles", subtitle: "Quiz d'équipe · ouvert", dueAt: null, status: "todo", grade: null, path: null, feedback: null },
        { id: "series-4", kind: "series", title: "Partition n° 4", subtitle: "Série d'atelier imposée", dueAt: now - 3 * DAY, status: "graded", grade: "9/10", path: null, feedback: { text: "Très belle lecture, attention au Si.", stars: 3 } },
        { id: "canon-12", kind: "homework", title: "Canon n° 12 · voix 2", subtitle: "Canon rythmique", dueAt: now - 6 * DAY, status: "graded", grade: "3 ★", path: null, feedback: { text: "Super entrée au repère 2, garde bien le tempo jusqu'au bout !", stars: 3 } },
      ],
    },
  ];
}
