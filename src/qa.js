const readline = require("readline");
const { formatScore } = require("./utils");
const { search, tokenize, idf } = require("./tfidf");
const { splitIntoSentences } = require("./chunkText");
const { foodsIn, isTopicTerm } = require("./lexicon");

let debugMode = false;
let rl;

const CANDIDATES = 80;            // chunks re-ranked for each question
const MAX_ANSWER_SENTENCES = 3;
const MAX_ANSWER_LENGTH = 520;
const FULL_MARKS = 1.3;           // about the most a very good sentence scores
const MIN_STRENGTH = 0.5;         // weaker matches were wrong in the main test set, so refuse them
const MIN_COVERAGE = 0.6;         // share of the question an answer must cover
const NOT_AVAILABLE = "Information not available in the provided documents. Try rephrasing your question or using different keywords.";

// ─── Understanding the question ─────────────────────────────────

/**
 * Words that say what KIND of answer is wanted ("benefits", "rich in") rather
 * than what it is about. They choose a rule below; they are not searched for.
 */
const ASKING_WORDS = new Set(tokenize(
  "benefit role function important importance purpose use rich source good best healthy bad better help affect effect " +
  "contain contains cause causes symptom sign symptoms know mean meaning definition difference person people adult body " +
  "take taken include make made need needed work way thing kind type list example happen should drink recommended recipe prepare"));

// Words found in almost any nutrition text: they help a little, but do not decide.
const WEAK_WORDS = new Set(tokenize("food foods diet dietary eat eating health day intake consume consumption high low amount"));

/** What a good answer sentence looks like, for each kind of question. */
const KINDS = [
  { name: "recipe",   ask: /\brecipes?\b|\bhow (to|do (i|we|you)|can (i|we|you)|is|are) (cook|make|prepare|made|cooked|prepared)\b/i,
    cue: /\b(cook|boil|steam|fry|roast|bake|soak|grind|stir|pour|mix|add|heat|knead)\b/i },
  { name: "effect",   ask: /\baffect|\beffects?\b|\b(good|bad|harmful|safe) for\b/i,
    cue: /risk of|\b(cause[sd]?|leads? to|contributes? to|increases?|raises?|reduces?|lowers?|prevents?|protects?|harmful|damages?|associated with|results? in)\b/i },
  { name: "amount",   ask: /\bhow (much|many)\b|\brequirement|\brda\b/i,
    cue: /\d[\d.,\s-]*(g|mg|kg|µg|mcg|ml|l|lit(re|er)s?|glasses|cups|kcal|calories|servings|%)\b/i, extra: /recommend|should|need|per day|daily|\/d/i },
  { name: "cause",    ask: /\bcauses? of\b|\bwhat causes\b|\bwhy do (we|people) get\b/i,
    cue: /caused by|due to|because of|results? (from|in)|leads? to|lack of|deficiency/i },
  { name: "symptom",  ask: /\bsymptoms?\b|\bsigns? of\b|\bdeficiency\b|\bcause\b/i,
    cue: /symptom|signs?\b|character|manifest|causes?\b|leads? to|results? in/i },
  { name: "source",   ask: /\b(which|what)\b.*\bfoods?\b|\bsources?\b|\brich in\b|\bfoods? (high|rich|with|that|for)\b|\bcontain/i,
    cue: /\b(good|rich|best|excellent|major|main|important|dietary|common|chief|richest) (dietary |food |plant |animal )?sources?\b|sources? (of|include|are)|rich in|found in|such as|include/i, foods: true },
  { name: "advice",   ask: /\b(should|can|could) (i|we|you|one|a|an|people|\w+ )|\b(eat|avoid|good|bad|safe|healthy) for\b|\bdiet (for|in)\b|\bto (eat|avoid)\b|\bwomen eat\b|\bperson eat\b|\bfoods? help/i,
    cue: /\bshould\b|\bavoid|recommended|advis(ed|able)|\bprefer|encouraged?\b|\b(eat|consume|choose|include|restrict|limit) (more|less|plenty|a|the|only|whole|fresh|foods?|low|high|fat|salt|sugar)/i, foods: true },
  { name: "how",      ask: /^\s*how (can|do|to|should)\b/i,
    cue: /should|avoid|reduc|limit|use|add|instead|try|cook|boil|soak|replace/i },
  { name: "reason",   ask: /\bwhy\b|\bbenefits?\b|\broles?\b|\bfunctions?\b|\bimportan|\buses? of/i,
    cue: /\b(essential|important (for|in|role|because|to)|helps?|reduc(es?|ing) |prevents?|protects?|necessary for|(needed|required) (for|to|by)|(plays?|have|has) .{0,20}role|functions?|maintain\w*|improves?|promotes?|lowers?|leads? to|causes?|(increas\w+|higher|lower|reduced?) .{0,12}risk|rich in|provides?)\b/gi },
];

function understand(question) {
  const kind = KINDS.find((k) => k.ask.test(question)) || null;
  const definition = /^\s*(what|who)('s| is| are| does .* mean)\b|\bdefin|\bmeaning of\b/i.test(question) &&
    (!kind || kind.name === "reason");
  const terms = new Map();
  for (const t of tokenize(question)) {
    if (!ASKING_WORDS.has(t)) terms.set(t, WEAK_WORDS.has(t) ? 0.35 : 1);
  }
  // "What foods are healthy?" has only asking words left: fall back to all words
  if (![...terms.values()].includes(1)) tokenize(question).forEach((t) => terms.set(t, Math.max(terms.get(t) || 0, 0.7)));
  return { kind, definition, terms };
}

/** A question is on topic if at least one of its words is about food or nutrition. */
function isOnTopic(question) {
  return tokenize(question).some(isTopicTerm);
}

/** Share of the question's words, weighted by rarity, found in a set of terms (0 to 1). */
function coverage(terms, found) {
  let hit = 0, total = 0;
  for (const [t, w] of terms) {
    const v = w * idf(t);
    total += v;
    if (found.has(t)) hit += v;
  }
  return total ? hit / total : 0;
}

// ─── Judging sentences ──────────────────────────────────────────

/** Links, citations, exercises, captions and torn-off fragments. */
function isUnreadable(sentence, minWords = 6) {
  const words = sentence.split(/\s+/);
  if (words.length < minWords || words.length > 75) return true;
  if (/https?:|www\.|\.(com|org|gov|svg|png|jpg)\b|\bet al\b|\bdoi\b|\bISBN\b|outdated\./i.test(sentence)) return true;
  if (/\b(figure|fig\.|table|chapter|section|page|appendix|annexure|box|video|web link|click|link below)\b/i.test(sentence)) return true;
  if (/^(\d+(\.\d+)*\.?\s*)?(describe|identify|discuss|list|explain|define|compare|calculate|name|state)\b/i.test(sentence)) return true;
  if (/\b(19|20)\d\d[;:]\s?\d+|\bJ\.? (Nutr|Clin|Am)|\bvol\.|\bpp\./i.test(sentence)) return true;
  if (/\?["']?$/.test(sentence)) return true;
  const letters = (sentence.match(/[a-z]/gi) || []).length;
  if (letters / sentence.length < 0.68) return true;
  // many one-letter pieces means the PDF text is broken here
  return words.filter((w) => /^[b-hj-z]$/i.test(w)).length > Math.max(2, words.length / 10);
}

/** Groups a passage may be about; it fits badly if the question did not ask about them. */
const SPECIAL_CASES = [
  /\b(athletes?|sports?|training|exercis\w+|competition|runners?)\b/i, /\b(infants?|bab(y|ies)|neonat\w*|breast\w*|weaning)\b/i,
  /\b(rats?|mice|animals? stud\w+|pigs)\b/i, /\b(pregnan\w+|lactat\w+)\b/i, /\b(patients?|clinical|surgery|dialysis|parenteral)\b/i,
  /\b(stud(y|ies)|trials?|participants|subjects|survey|respondents|households?|researchers?|et al)\b/i,
  /\b(children|adolescents?|elderly|older)\b/i, /\b(assay|laboratory|enzymes?|receptors?|mRNA|kinase|plasma)\b/i,
];

// Books written as advice for the public, rather than for specialists.
const GUIDANCE = /guideline|basics of nutrition|healthy.diet|balanced.diet|mother and child|elderly|diet and heart|therapeutic|vegetables/i;

/** Table cells or headings run together: many capitals in mid-sentence. */
function isHeadingRun(sentence) {
  const words = sentence.split(/\s+/).slice(1).filter((w) => /^[a-z(]/i.test(w));
  const caps = words.filter((w) => /^\(?[A-Z]/.test(w)).length;
  return caps >= 4 && caps / words.length > 0.18;
}

function mismatch(question, sentence) {
  return SPECIAL_CASES.filter((re) => re.test(sentence) && !re.test(question)).length;
}


/** Does the sentence say what the subject IS ("Scurvy is ...", "... is called scurvy")? */
function isDefinition(q, sentence) {
  const { terms } = q;
  const main = [...terms].filter(([, w]) => w === 1 || terms.size === 1).map(([t]) => t);
  if (!main.length) return false;
  const m = /^(.{2,70}?)\s(is|are|refers? to|means?|(can|may) be defined as|consists? of)\s(?!not\b|also\b|found\b|used\b|important\b)/i.exec(sentence);
  if (m) {
    const subject = tokenize(m[1]);
    const leading = /^(in|for|with|when|if|as|since|although|while|there|among|most|some|many|other|another)\b/i.test(m[1]);
    if (!leading && main.every((t) => subject.includes(t)) && subject.length <= Math.max(main.length, q.terms.size) + 1) return true;
  }
  const c = /\b(is|are) (known as|called|termed|defined as)\s(.{2,40})/i.exec(sentence);
  return !!c && main.every((t) => tokenize(c[3]).includes(t));
}

function scoreSentence(q, question, sentence, chunk, headingTerms) {
  const own = new Set(tokenize(sentence));
  const own_ = coverage(q.terms, own);
  const withHeading = coverage(q.terms, new Set([...own, ...headingTerms]));
  const recipe = q.kind && q.kind.name === "recipe";       // the dish is named in the heading, not in the steps
  const covered = recipe ? withHeading : 0.6 * own_ + 0.4 * withHeading;
  let score = 0.5 * covered + 0.2 * chunk.score;
  if (q.definition && isDefinition(q, sentence)) score += 0.35;
  if (q.kind) {
    const cues = (sentence.match(new RegExp(q.kind.cue.source, "gi")) || []).length;
    score += cues ? 0.1 + 0.05 * Math.min(3, cues) : -0.12;
    if (q.kind.extra && q.kind.extra.test(sentence)) score += 0.07;
    if (q.kind.foods) {
      const named = [...foodsIn(sentence)].filter((f) => !q.terms.has(f)).length;
      score += named ? 0.05 * Math.min(4, named) : -0.12;
    }
  }
  if (/\?$/.test(chunk.heading || "")) score += 0.1 * coverage(q.terms, new Set(headingTerms)); // a Q&A heading
  if (GUIDANCE.test(chunk.source)) score += 0.06;
  if (isHeadingRun(sentence)) score -= 0.2;
  score -= 0.09 * mismatch(question, sentence);
  if (!/^["'(]?[A-Z0-9•]/.test(sentence)) score -= 0.12;                                       // starts mid-sentence
  if (/^(it|this|these|they|those|such|however|thus|therefore|but|and|also|for example|in addition|furthermore)\b/i.test(sentence)) score -= 0.08;
  if (sentence.length > 250) score -= 0.06;
  if (sentence.length > 380) score -= 0.06;
  return { score, covered: Math.max(own_, withHeading) };
}

const tidy = (s) => s.replace(/^[•*\s-]+/, "").replace(/\s+([.,;:])/g, "$1").trim();

/** The best sentence plus the readable sentences that follow it in the same chunk. */
function buildAnswer(sentences, start, minWords) {
  let answer = tidy(sentences[start]);
  for (let i = start + 1; i < sentences.length && i < start + (minWords < 6 ? 6 : MAX_ANSWER_SENTENCES); i++) {
    const next = tidy(sentences[i]);
    if (isUnreadable(next, minWords) || !/^["'(]?[A-Z0-9]/.test(next) || answer.length + next.length > MAX_ANSWER_LENGTH) break;
    answer += " " + next;
  }
  if (/[.!?]["')]?$/.test(answer)) return answer;
  return answer.replace(/[,;:\s-]+$/, "") + ".";
}

// ─── Main function ──────────────────────────────────────────────
/**
 * Answer a question with sentences quoted from the documents, or refuse.
 *
 *  1. Refuse questions with no food or nutrition word in them.
 *  2. Take the 80 chunks with the highest TF-IDF cosine similarity.
 *  3. Score each readable sentence: words covered, similarity of its chunk,
 *     and whether it reads like an answer to this kind of question.
 *  4. Refuse if the best sentence covers too little of the question or is a weak match.
 *
 * `score` is a match strength from 0 to 1. It says how well the words match,
 * not how likely the answer is to be right.
 *
 * @param {string} query
 * @returns {{answer: string, source: string|null, score: number|null, id: string|null, topResults: Array}}
 */
function getAnswer(query) {
  const refuse = (topResults = []) => ({ answer: NOT_AVAILABLE, source: null, score: null, id: null, topResults });
  if (typeof query !== "string" || !isOnTopic(query)) return refuse();
  const q = understand(query);
  const candidates = search(q.terms, CANDIDATES);
  const topResults = candidates.slice(0, 5);
  let best = null;
  const minWords = q.kind && q.kind.name === "recipe" ? 3 : 6;
  for (const chunk of candidates) {
    const sentences = splitIntoSentences(chunk.text);
    const headingTerms = tokenize(chunk.heading || "");
    sentences.forEach((sentence, i) => {
      if (isUnreadable(sentence, minWords)) return;
      const s = scoreSentence(q, query, sentence, chunk, headingTerms);
      if (s.covered >= MIN_COVERAGE && (!best || s.score > best.score)) best = { ...s, chunk, sentences, i };
    });
  }
  if (!best || best.score / FULL_MARKS < MIN_STRENGTH) return refuse(topResults);
  return {
    // a recipe is read from its first step
    answer: buildAnswer(best.sentences, minWords < 6 ? best.sentences.findIndex((x) => !isUnreadable(x, minWords)) : best.i, minWords),
    source: best.chunk.source,
    score: Math.max(0, Math.min(1, best.score / FULL_MARKS)),
    id: best.chunk.id,
    topResults,
  };
}

//  CLI INTERFACE
function printBanner() {
  console.log("\n╔══════════════════════════════════════════╗");
  console.log("║   🥗 Dietary QA System — Ready!          ║");
  console.log("╠══════════════════════════════════════════╣");
  console.log("║   Commands:                              ║");
  console.log("║     Type a question to get an answer     ║");
  console.log("║     'debug'  → toggle debug mode         ║");
  console.log("║     'exit'   → quit the system           ║");
  console.log("╚══════════════════════════════════════════╝\n");
}
function askQuestion() {
  rl.question("💬 Your question: ", (query) => {
    const trimmed = query.trim();
    if (!trimmed) {
      askQuestion();
      return;
    }
    if (trimmed.toLowerCase() === "exit" || trimmed.toLowerCase() === "quit") {
      console.log("\n👋 Goodbye!\n");
      rl.close();
      return;
    }
    if (trimmed.toLowerCase() === "debug") {
      debugMode = !debugMode;
      console.log(`\n🔧 Debug mode: ${debugMode ? "ON" : "OFF"}\n`);
      askQuestion();
      return;
    }
    const result = getAnswer(trimmed);
    console.log("\n┌─── Answer ────────────────────────────────");
    console.log(`│`);
    const lines = result.answer.split("\n");
    lines.forEach((line) => console.log(`│  ${line}`));
    console.log(`│`);
    if (result.source) {
      console.log(`│  📚 Source: ${result.source}`);
      console.log(`│  🆔 Chunk: ${result.id}`);
      console.log(`│  🔢 Score: ${formatScore(result.score)}`);
    }
    console.log("└───────────────────────────────────────────\n");
    if (debugMode && result.topResults.length > 0) {
      console.log("  🔍 Debug — Top candidates (re-ranked):");
      result.topResults.forEach((r, i) => {
        console.log(`\n  [${i + 1}] TF-IDF: ${formatScore(r.score)} | Source: ${r.source}`);
        console.log(`      ${r.text.substring(0, 120)}...`);
      });
      console.log("");
    }
    askQuestion();
  });
}

if (require.main === module) {
  rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  printBanner();
  askQuestion();
}

module.exports = { getAnswer };