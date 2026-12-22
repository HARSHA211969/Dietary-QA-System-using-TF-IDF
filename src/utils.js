const fs = require("fs");
const path = require("path");

const PATHS = {
  RAW: path.join("data", "raw"),
  EXTRACTED: path.join("data", "extracted"),
  PROCESSED: path.join("data", "processed"),
  CHUNKS_FILE: path.join(__dirname, "..", "data", "processed", "chunks.json"),
  QUESTIONS_FILE: path.join("test", "questions.json"),
  RESULTS_FILE: path.join("test", "evaluation_results.json"),
};

/**
 * Clean the raw text of one PDF while keeping it readable.
 * Case, %, / and number ranges are kept, because answers are quoted from here.
 * Lines that look like headings are written as "# heading" so that the chunker
 * can attach them to the text below. Every other paragraph becomes one line.
 *
 * @param {string} raw - text as extracted from the PDF
 * @returns {string}
 */
function cleanDocument(raw) {
  if (!raw || typeof raw !== "string") return "";
  const lines = raw
    .normalize("NFKC")                         // ligatures such as "ﬁ"
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/[\u0178\u2022\u25cf\u25aa\u25a0\uf000-\uf8ff]/g, "\n\u2022 ") // bullets
    .replace(/[\u0000-\u0009\u000b-\u001f\u00ad\ufffd]/g, " ")
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim());

  // Running headers and footers repeat on many pages; page numbers vary.
  const key = (l) => l.replace(/\d+/g, "").replace(/[^a-z]+/gi, " ").trim().toLowerCase();
  const seen = {};
  lines.forEach((l) => { const k = key(l); if (k.length > 8) seen[k] = (seen[k] || 0) + 1; });

  const out = [];
  let para = "";
  const flush = () => { if (para) out.push(para); para = ""; };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line || /^[\d\s.|ivx-]+$/i.test(line)) continue; // blank or page number
    if (seen[key(line)] >= 6) continue;
    const bullet = line.startsWith("\u2022");
    const body = line.replace(/^\u2022\s*/, "");
    if (!body) { flush(); continue; }
    const open = para && !/[.!?:]["')]?$/.test(para);   // sentence still running
    const next = lines.slice(i + 1, i + 4).find((l) => l) || "";
    if (!bullet && !/^[a-z]/.test(next) && isHeading(body) && (!open || /\?$/.test(body) || !/[a-z,;(-]$/.test(para))) {
      flush();
      out.push("# " + body);
      continue;
    }
    if (bullet) flush();
    if (/[a-z]-$/.test(para) && /^[a-z]/.test(body)) para = para.slice(0, -1) + body;
    else para += (para ? " " : "") + body;
  }
  flush();
  return out.join("\n");
}

/**
 * Some PDFs come out with words broken by stray spaces ("pr obably", "fi ber").
 * Two neighbouring pieces are joined only if at least one of them is not a word
 * used across the library while the joined form is.
 *
 * @param {string} text
 * @param {Map<string, number>} docFreq - number of documents that use each word
 * @returns {string}
 */
function repairSplitWords(text, docFreq) {
  const df = (w) => docFreq.get(w.toLowerCase()) || 0;
  const isWord = (w) => /^[ai]$/i.test(w) || (w.length > 1 && df(w) >= 12);
  const pass = (line) => {
    const t = line.split(" ");
    const out = [];
    for (let i = 0; i < t.length; i++) {
      const a = t[i];
      const m = /^([a-z]+)(.*)$/.exec(t[i + 1] || "");
      const prev = out[out.length - 1] || "";
      if (m && /^[("]?[A-Za-z]+$/.test(a) && !/^(vitamins?|type|group|[\d.]+)$/i.test(prev)) {
        const left = a.replace(/^[("]/, "");
        if ((!isWord(left) || !isWord(m[1])) && df(left + m[1]) >= 8) {
          out.push(a + t[++i]);
          continue;
        }
      }
      out.push(a);
    }
    return out.join(" ");
  };
  return text.split("\n").map((l) => pass(pass(l))).join("\n");
}

/** A short line that starts with a capital and is not an unfinished sentence. */
function isHeading(line) {
  const text = line.replace(/^(\d+(\.\d+)*\.?|[A-Z]\.|Q\.?\s*\d*[:.]?)\s*/, "");
  const words = text.split(" ");
  if (words.length > 14 || text.length < 4 || text.length > 95) return false;
  if (!/^[A-Z]/.test(text) || /[.,;:(-]$/.test(text)) return false;
  if (/\b(a|an|the|of|and|or|in|to|for|with|is|are|was|by|from|that|on|at|as|be)$/i.test(text)) return false;
  if ((text.match(/\d/g) || []).length > 3) return false;
  if (/\?$/.test(text)) return true;
  if (text === text.toUpperCase()) return true;
  const caps = words.filter((w) => /^[A-Z]/.test(w)).length;
  return words.length <= 8 && (caps / words.length >= 0.6 || words.length <= 5);
}

/**
 * Ensure a directory exists, creating it (and parents) if necessary.
 * @param {string} dirPath
 */
function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
    console.log(`📁 Created directory: ${dirPath}`);
  }
}

/**
 * Load chunks.json safely with validation.
 * @returns {Array<{id: string, text: string, source: string}>}
 */
function loadChunks() {
  if (!fs.existsSync(PATHS.CHUNKS_FILE)) {
    console.error(`❌ Chunks file not found: ${PATHS.CHUNKS_FILE}`);
    console.error("   Run the pipeline first: npm run pipeline");
    process.exit(1);
  }
  const raw = fs.readFileSync(PATHS.CHUNKS_FILE, "utf-8");
  const chunks = JSON.parse(raw);
  if (!Array.isArray(chunks) || chunks.length === 0) {
    console.error("❌ Chunks file is empty or invalid.");
    console.error("   Re-run chunking: npm run chunk");
    process.exit(1);
  }
  return chunks;
}

/**
 * Format a TF-IDF score for display.
 * @param {number} score
 * @returns {string}
 */
function formatScore(score) {
  return score.toFixed(4);
}

module.exports = {
  PATHS,
  cleanDocument,
  repairSplitWords,
  ensureDir,
  loadChunks,
  formatScore,
};