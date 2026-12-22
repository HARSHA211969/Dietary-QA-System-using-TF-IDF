# Document Grounded Dietary QA System using TF-IDF

**Live site:** https://dietary-qa-system.vercel.app

A document-grounded dietary question answering system using classical NLP techniques (TF-IDF retrieval).
The system processes diet-related PDF books and answers user questions by retrieving the most relevant passages.

> ⚠️ Note: This is NOT a neural LLM. It is a small, explainable, retrieval-based system designed for academic purposes.

---

## 📌 Project Objective

To design and implement a **small-scale, explainable NLP system** that:
- Answers dietary questions using **only provided documents**
- Avoids invented text by **strict document grounding**
- Uses **classical techniques (TF-IDF)** instead of deep learning

---

## 🧠 Architecture

```
PDF Documents (data/raw/)
        │
        ▼
┌─────────────────┐
│ Text Extraction │  extractText.js — pdf-parse
└────────┬────────┘
         ▼
┌─────────────────┐
│  Preprocessing  │  preprocess.js — clean text, find headings
└────────┬────────┘
         ▼
┌─────────────────┐
│    Chunking     │  chunkText.js — 2–5 whole sentences
└────────┬────────┘
         ▼
┌─────────────────┐
│   TF-IDF Index  │  tfidf.js — stemmed TF-IDF vectors
└────────┬────────┘
         ▼
┌─────────────────┐
│  Query → Answer │  qa.js — cosine similarity matching
└─────────────────┘
```

---

## ⚙️ Tech Stack

- **Runtime**: Node.js  
- **NLP Technique**: TF-IDF (Term Frequency–Inverse Document Frequency)  
- **Library**: `natural` (Porter stemmer)  
- **PDF Parsing**: `pdf-parse` (v1.1.1 for stability)  
- **Storage**: JSON-based document chunks

---

## 🗄️ Dataset

- ~45 diet and nutrition-related books (PDF format)
- Two PDFs are scans without text. `16.Low_cost_nut_recipes.pdf` was read with OCR separately, so the pipeline alone will skip it; `3.Indian Food Composition Tables (IFCT 2017).pdf` is **not searchable**, because OCR mixes up the columns of its number tables
```
The books can be accessed at: https://drive.google.com/drive/folders/1oO7vnhs-HDNpeb8qGnN9nX8kxY6HoCBA?usp=drive_link
```
- Store in: `data/raw/` 
- System operates strictly on this dataset (no external knowledge)

---

## 🚀 Setup

```bash
# Install dependencies
npm install

# Place PDF diet books in data/raw/:
data/raw/
```

## ▶️ Usage

### Run the Full Pipeline

```bash
# Extract → Preprocess → Chunk
npm run pipeline
```

### Run Individual Steps

```bash
npm run extract
npm run preprocess
npm run chunk
npm run index
```

### Interactive Question Answering

```bash
npm run qa
```
Features:
- Enter dietary questions
- Returns best matching answer
- Displays source document and score
- Type debug to see the top results
- Type exit to quit

### Web Page

```bash
npm start
```
Then open http://localhost:3000.

### Evaluation

```bash
npm run evaluate
# or
npm test
```
Tests the final answers on two question sets and saves every answer to `test/evaluation_results.json`.

---

## 📂 Project Structure

```
diet-LLM-mini-project/
├── data/
│   ├── raw/              # Input PDF files
│   ├── extracted/         # Extracted and cleaned text
│   └── processed/         # chunks.json (TF-IDF ready)
├── src/
│   ├── utils.js           # Shared utilities
│   ├── extractText.js     # Step 1: PDF extraction
│   ├── preprocess.js      # Step 2: Text cleaning
│   ├── chunkText.js       # Step 3: Text chunking
│   ├── tfidf.js           # Step 4: TF-IDF index
│   ├── lexicon.js         # Food and nutrition words (off-topic check)
│   ├── qa.js              # Answer selection and interactive QA
│   ├── server.js          # Web server
│   └── evaluate.js        # Accuracy evaluation
├── test/
│   ├── questions.json     # Main test questions with expected facts
│   ├── questions_holdout.json  # Questions written before tuning
│   └── evaluation_results.json  # Auto-generated results
└── README.md
```

---

## ⚙️ How the System Works

1. **Text Extraction**
   - Reads PDF documents using `pdf-parse`
   - Converts them into raw text

2. **Preprocessing**
   - Removes page headers, page numbers and stray symbols
   - Rejoins words broken by line ends or stray spaces
   - Marks headings; keeps capitals, percentages and units

3. **Chunking**
   - Groups 2–5 whole sentences, never across a heading
   - Each chunk has an ID, its source and its heading

4. **TF-IDF Indexing**
   - Removes stop words, unifies spelling (fibre/fiber) and stems each word
   - Weights each term by frequency in the chunk and rarity across the library

5. **Off-topic Check**
   - A question with no food or nutrition word is refused

6. **Similarity Matching**
   - Ranks chunks by the cosine similarity of the TF-IDF vectors and keeps the top 80

7. **Answer Selection**
   - Scores every readable sentence in those chunks: how much of the question it covers, how similar its chunk is, and whether it reads like an answer to that kind of question (definition, source, amount, reason, recipe and so on)
   - Returns the best sentence and up to two that follow it, or a recipe's steps
   - Weak matches → "Information not available in the provided documents"

8. **Traceability**
   - Each answer shows its source document and a **match strength** from 0 to 100%. This says how well the words match, not how likely the answer is to be right

---

## 📊 Evaluation Methodology

- A diet question passes if the **final answer** contains the expected facts. An off-topic question passes if it is refused
- **Main set** (`questions.json`): used while improving the system
- **Held-out set** (`questions_holdout.json`): written before the changes and not used for tuning

| Set | | Before | Now |
|---|---|---|---|
| Main | Answered correctly | 5 of 18 | 14 of 18 |
| Main | Off-topic refused | 0 of 5 | 5 of 5 |
| Held-out | Answered correctly | 8 of 16 | 10 of 16 |
| Held-out | Off-topic refused | 0 of 8 | 8 of 8 |

A word test cannot prove that an answer is right, so read the saved answers too.

---

## ⚠️ Limitations

- Cannot answer questions outside the provided documents
- No semantic understanding beyond word matching, so some answers are incomplete or miss the point
- Not medical advice
- Performance depends on document quality and chunking
- TF-IDF does not capture deep semantic meaning, which may affect performance for complex queries

---

## ✅ Key Features

- Fully explainable pipeline
- Answers are quoted from the documents, never generated
- Scalable to 100+ documents (Provided ~45 documents currently)
- Lightweight and efficient
- Guarantees that all answers are derived strictly from the provided documents

---

## 📌 Conclusion

This project demonstrates how a small, explainable NLP system can perform question answering using classical techniques without relying on large-scale neural models.

--- 

## 📄 License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.

---

## 🧑🏻‍💻 Team Members

- **P. Thrivikram**
- **[A. Guru Sai Harsha](https://github.com/HARSHA211969)**
- **S. Abdul Sami**
- **U. Karthikeya**
