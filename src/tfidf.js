const { PorterStemmer } = require("natural");
const { loadChunks, formatScore } = require("./utils");

const HEADING_WEIGHT = 2; // a word in the heading counts like two in the text

const STOP_WORDS = new Set((
  "a an the is are was were be been being am have has had do does did will would shall should may might must can " +
  "could of in to for with on at from by about as into through during before after above below between and but or " +
  "nor not so yet both either neither each every all any few more most other some such no only own same than too " +
  "very just because if when where how what which who whom whose why this that these those there here i me my we " +
  "our us you your he him his she her it its they them their one ones also much many s t re don doesn etc per " +
  "tell please explain describe define give get let"
).split(" "));

// Spellings and word forms that mean the same thing in these books.
const SAME_WORD = {
  fibre: "fiber", fibres: "fiber", diabetic: "diabetes", diabetics: "diabetes",
  anaemic: "anemia", anemic: "anemia", hypertensive: "hypertension", obese: "obesity",
  vegetarians: "vegetarian", vegetarianism: "vegetarian", pregnant: "pregnancy",
  goiter: "goitre", yoghurt: "yogurt", babies: "infant", baby: "infant", infants: "infant",
  daily: "day", kcal: "calorie", kilocalorie: "calorie", kilocalories: "calorie",
};

const stemCache = new Map();
/** Lowercase, unify British/American spelling, then Porter-stem one word. */
function stem(word) {
  let s = stemCache.get(word);
  if (s === undefined) {
    let w = SAME_WORD[word] || word;
    w = w.replace(/ae(?=m|s|c)/g, "e").replace(/oe(?=d|s(?!$))/g, "e").replace(/is(e|ed|ing|ation)$/, "iz$1");
    s = PorterStemmer.stem(w);
    stemCache.set(word, s);
  }
  return s;
}

/**
 * Split text into stemmed content words. "vitamin c" becomes one term,
 * otherwise the letter would be lost and every vitamin would look the same.
 */
function tokenize(text) {
  const words = text.toLowerCase()
    .replace(/\bvitamins?[\s-]+([a-k])(?:[\s-]?(\d{1,2}))?\b(?!')/g, (m, l, n) => `vitamin vit${l}${n || ""}`)
    .replace(/\bblood pressure\b/g, "hypertension")
    .replace(/\bweight (reduction|control|management)\b|\b(lose|losing|reduce|reducing) (body )?weight\b/g, "weight loss")
    .replace(/\bblood (sugar|glucose)( levels?)?\b/g, "bloodglucose")
    .replace(/\bbody mass index\b/g, "bmi")
    .match(/[a-z]+[a-z0-9]*/g) || [];
  return words.filter((w) => w.length > 1 && !STOP_WORDS.has(w)).map(stem);
}

/** Build the inverted index: term -> [chunk numbers, weights]. */
function buildIndex(chunks) {
  const postings = new Map();
  chunks.forEach((chunk, i) => {
    const tf = new Map();
    for (const t of tokenize(chunk.text)) tf.set(t, (tf.get(t) || 0) + 1);
    for (const t of tokenize(chunk.heading || "")) tf.set(t, (tf.get(t) || 0) + HEADING_WEIGHT);
    for (const [t, n] of tf) {
      let p = postings.get(t);
      if (!p) postings.set(t, (p = { docs: [], weights: [] }));
      p.docs.push(i);
      p.weights.push(1 + Math.log(n));
    }
  });
  const N = chunks.length;
  const norms = new Float64Array(N);
  for (const p of postings.values()) {
    p.idf = Math.log((N + 1) / (p.docs.length + 1)) + 1;
    p.docs.forEach((d, k) => { norms[d] += (p.weights[k] * p.idf) ** 2; });
  }
  for (let i = 0; i < N; i++) norms[i] = Math.sqrt(norms[i]) || 1;
  return { postings, norms, size: N };
}

const chunks = loadChunks();
const index = buildIndex(chunks);
console.log(`✅ TF-IDF index built: ${chunks.length} chunks indexed`);

/** Rarity of a term. A word the books never use gets the highest value. */
function idf(term) {
  const p = index.postings.get(term);
  return p ? p.idf : Math.log(index.size + 1) + 1;
}

/**
 * Rank chunks by the cosine similarity of their TF-IDF vectors to the query's.
 * @param {string|Map<string, number>} query - text, or stemmed terms with weights
 * @param {number} [topN=3]
 * @returns {Array<{index, score, text, heading, source, id}>} score is 0 to 1
 */
function search(query, topN = 3) {
  const terms = typeof query === "string" ? new Map(tokenize(query).map((t) => [t, 1])) : query;
  const scores = new Map();
  let queryNorm = 0;
  for (const [t, w] of terms) {
    const q = w * idf(t);
    queryNorm += q * q;
    const p = index.postings.get(t);
    if (p) p.docs.forEach((d, k) => scores.set(d, (scores.get(d) || 0) + q * p.weights[k] * p.idf));
  }
  queryNorm = Math.sqrt(queryNorm) || 1;
  return [...scores]
    .map(([i, dot]) => [i, dot / (queryNorm * index.norms[i])])
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, topN)
    .map(([i, score]) => ({ index: i, score, ...chunks[i] }));
}

module.exports = { chunks, search, tokenize, stem, idf };

if (require.main === module) {
  for (const query of ["protein diet benefits", "fiber rich foods", "balanced diet", "vitamin deficiency"]) {
    console.log(`\n🔍 Query: "${query}"`);
    search(query, 3).forEach((r, i) =>
      console.log(`   ${i + 1}. (${formatScore(r.score)}) [${r.source}] ${r.text.slice(0, 150)}...`));
  }
}
