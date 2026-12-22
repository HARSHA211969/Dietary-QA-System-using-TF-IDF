const express = require("express");
const path = require("path");
const { getAnswer } = require("./qa"); // export this from qa.js

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "..", "public")));

// API endpoint
app.post("/ask", (req, res) => {
  try {
    const query = req.body.question;
    if (typeof query !== "string" || !query.trim()) {
      return res.json({ error: "No question provided" });
    }
    const { answer, source, score, id } = getAnswer(query.slice(0, 500));
    res.json({ answer, source, score, id });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`🚀 Server running at http://localhost:${PORT}`);
  });
}

module.exports = app;
