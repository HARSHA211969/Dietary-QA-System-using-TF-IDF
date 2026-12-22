/**
 * Evaluation of the FINAL answers, i.e. what a visitor of the site would read.
 *
 *  - A diet question passes only if it is answered and the answer contains at
 *    least one word from EVERY group in "expect" (the facts, not the question).
 *  - An off-topic question passes only if it is refused.
 *
 * test/questions.json was used while improving the system.
 * test/questions_holdout.json was written beforehand and not used for tuning,
 * so its result is the fairer estimate. A keyword test still cannot prove that
 * an answer is right: read the answers in evaluation_results.json as well.
 */
const fs = require("fs");
const path = require("path");
const { PATHS } = require("./utils");
const { getAnswer } = require("./qa");

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const mentions = (text, word) => new RegExp(`(^|[^a-z])${escapeRe(word.trim())}`, "i").test(text);

function evaluate(file) {
  const questions = JSON.parse(fs.readFileSync(file, "utf-8"));
  const results = questions.map((q) => {
    const r = getAnswer(q.question);
    const answered = r.source !== null;
    const passed = q.off_topic
      ? !answered
      : answered && q.expect.every((group) => group.some((w) => mentions(r.answer, w)));
    return { question: q.question, off_topic: !!q.off_topic, passed, answer: r.answer, source: r.source, match_strength: r.score };
  });
  const count = (off) => {
    const set = results.filter((r) => r.off_topic === off);
    return { passed: set.filter((r) => r.passed).length, total: set.length };
  };
  return { answered_correctly: count(false), off_topic_refused: count(true), results };
}

const report = { timestamp: new Date().toISOString() };
for (const [name, file] of [["main", PATHS.QUESTIONS_FILE], ["holdout", path.join("test", "questions_holdout.json")]]) {
  const e = (report[name] = evaluate(file));
  console.log(`\n📊 ${name} set (${file})`);
  e.results.forEach((r) => console.log(`  ${r.passed ? "✅" : "❌"} ${r.question}`));
  console.log(`  Answered correctly: ${e.answered_correctly.passed}/${e.answered_correctly.total}`);
  console.log(`  Off-topic refused:  ${e.off_topic_refused.passed}/${e.off_topic_refused.total}`);
}
fs.writeFileSync(PATHS.RESULTS_FILE, JSON.stringify(report, null, 2) + "\n", "utf-8");
console.log(`\n📝 Answers saved to ${PATHS.RESULTS_FILE}\n`);
