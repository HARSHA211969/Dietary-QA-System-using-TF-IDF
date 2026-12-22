## 1. Title Page

<div align="center">
  <br><br>
  <h2>MINI PROJECT REPORT ON</h2>
  <br>
  <h1>Dietary-QA-System-using-TF-IDF</h1>
  <br><br>
  <p><b>Submitted by:</b></p>
  <p>P. Thrivikram</p>
  <p>S. Abdul Sami</p>
  <p>A. Guru Sai Harsha</p>
  <p>U. Karthikeya</p>
  <br><br>
  <p><b>Under the Guidance of:</b></p>
  <p>Dr. Krishnendu Ghosh</p>
  <br><br>
  <p><b>Academic Year:</b></p>
  <p>2025–2026</p>
</div>

<div style="page-break-after: always;"></div>

# Table of Contents
- [1. Title Page](#1-title-page)
- [2. Abstract](#2-abstract)
- [3. Introduction](#3-introduction)
- [4. Problem Statement](#4-problem-statement)
- [5. Objectives](#5-objectives)
- [6. Literature Survey](#6-literature-survey)
- [7. System Architecture](#7-system-architecture)
- [8. Methodology](#8-methodology)
  - [8.1 Data Collection](#81-data-collection)
  - [8.2 Text Extraction](#82-text-extraction)
  - [8.3 Preprocessing](#83-preprocessing)
  - [8.4 Chunking](#84-chunking)
  - [8.5 TF-IDF Indexing](#85-tf-idf-indexing)
  - [8.6 Query Processing](#86-query-processing)
  - [8.7 Answer Retrieval and Ranking](#87-answer-retrieval-and-ranking)
- [9. Implementation Details](#9-implementation-details)
- [10. Results and Evaluation](#10-results-and-evaluation)
- [11. Challenges Faced](#11-challenges-faced)
- [12. Limitations](#12-limitations)
- [13. Future Work](#13-future-work)
- [14. Conclusion](#14-conclusion)
- [15. References](#15-references)

## 2. Abstract

Providing accurate and personalized dietary guidance generally requires significant manual effort or relies on broad, generic internet searches that lack verifiable sourcing. This project introduces a Document-Grounded Dietary Question Answering (QA) System designed to retrieve precise nutritional and dietary answers exclusively from a curated dataset of 46 searchable dietary and nutrition documents. The system is built upon classical Information Retrieval (IR) algorithms, leveraging Term Frequency-Inverse Document Frequency (TF-IDF) rather than adopting opaque neural architectures. By formulating a rigorous pipeline that involves PDF content extraction, text cleaning, sentence-based chunking, cosine-similarity retrieval and rule-based sentence selection, the system returns explainable answers quoted from a named source. Because answers are extracted rather than generated, the system does not invent text, although it can still select a passage that is incomplete or does not fit the question. In testing, it answered 14 of 18 questions correctly on the main set and 10 of 16 on a held-out set, and refused all 13 off-topic questions. The system is available at https://dietary-qa-system.vercel.app.

## 3. Introduction

Dietary guidance is essential for maintaining health, preventing nutrition-related diseases, and ensuring well-being. Individuals often seek specific dietary information to address medical conditions, lifestyle choices, or general nutritional awareness. However, generic search engines and traditional rule-based systems face significant limitations when addressing these needs. Generic systems often retrieve conflicting, unverified, or overly generalized information that is disconnected from authoritative source material. 

There is a pressing need for document-grounded question-answering systems capable of anchoring their responses strictly to trusted domain literature. By analyzing and extracting information purely from vetted dietary books, users can trace every answer to its source document. The proposed system employs an explainable Information Retrieval pipeline using classical NLP techniques. This keeps the output predictable and grounded in the provided literature. It does not guarantee that every answer is correct, and the system is not a substitute for medical advice.

## 4. Problem Statement

To design and develop a classical NLP-based Question Answering system that accurately retrieves relevant dietary information directly from a closed corpus of dietary reference books using Term Frequency-Inverse Document Frequency (TF-IDF) and sentence-level ranking formulas, ensuring transparency, relevance, and explainability.

## 5. Objectives

- To establish a closed-domain dataset out of authoritative dietary and nutrition texts in PDF format.
- To design a robust data extraction and text preprocessing pipeline that sanitizes unstructured PDF content.
- To implement TF-IDF indexing for accurate context retrieval matching user queries.
- To refine the answer generation process through sentence-based chunking, relevance scoring, and readability selection.
- To build a highly explainable system where answers are quoted from, and traced directly to, the original texts.

## 6. Literature Survey

- **Information Retrieval (TF-IDF):** Information Retrieval forms the backbone of fetching relevant data from a massive collection. TF-IDF is a statistical measure that evaluates how relevant a word is to a document in a collection. This approach has long been effectively utilized to rank documents based on keyword matching to process textual queries.
- **QA Systems:** Extractive Document-QA systems operate by extracting exact snippets directly from the reference material instead of generating new text. These classical systems emphasize precision and context preservation by identifying and returning the exact span or sentence that addresses the given query.
- **Nutrition Information Systems:** In real-world dietary and clinical nutrition scenarios, reliance on validated books constitutes the standard practice. Previous systems that do not use document grounding often fail to deliver specific micro or macro-nutrient criteria directly sourced from literature. Bridging classical QA with nutritional literature enables users to quickly access domain-specific facts seamlessly.

## 7. System Architecture

The core architecture resembles a sequential data processing pipeline spanning from raw data ingest to final answer retrieval. 

```text
[ Raw PDF dietary documents (47) ]
            │
            ▼
[ PDF Text Extraction ] ────► pdf-parse; one scanned leaflet read with OCR
            │
            ▼
[ Text Cleaning ] ──────────► Removes page headers and page numbers,
            │                 rejoins broken words, marks headings
            ▼
[ Sentence-Based Chunking ] ► 2-5 whole sentences, kept with their heading
            │
            ▼
[ TF-IDF Index ] ───────────► Stop-word removal, stemming, inverted index
            │
            ▼
[ User Question ] ──────────► Off-topic check, then the same tokenization
            │
            ▼
[ Cosine Similarity ] ──────► Selects the 80 most similar chunks
            │
            ▼
[ Sentence Scoring ] ───────► Coverage, similarity, fit to the question type
            │
            ▼
[ Final Answer or Refusal ] ► Quoted sentences, source and match strength
```

## 8. Methodology

### 8.1 Data Collection
The dataset consists of 47 PDF documents on nutrition, clinical dietetics, recipes and human metabolism. Of these, 45 contain machine-readable text. The other two are scans: *Low Cost Nutritious Recipes* was read with optical character recognition (OCR) and added, apart from one recipe that OCR could not read reliably. The *Indian Food Composition Tables* (IFCT 2017) are not searchable, because OCR mixed up the columns of their number tables and could have paired a food with the wrong value. The searchable library therefore holds 46 documents.

### 8.2 Text Extraction
Text is extracted from each PDF with the `pdf-parse` library and stored as UTF-8 text files. Images and visual layout are discarded.

### 8.3 Preprocessing
The cleaning step removes page numbers, control characters and headers that repeat across pages. It rejoins words split at line ends or by stray spaces, and marks lines that look like headings. Capital letters, percentages and units are kept, because answers are quoted directly from this text. Stop words are not removed here; this happens only when the text is indexed.

### 8.4 Chunking
The cleaned text is divided into chunks of up to five whole sentences, normally at least two. A chunk never crosses a heading, and it stores the heading it appears under. Chunks that look like indexes, number tables or reference lists are discarded, using limits on digits, commas, repetition and word length. This produces 26,070 chunks.

### 8.5 TF-IDF Indexing
Each chunk is lowercased, tokenized and stripped of stop words. British and American spellings are unified (for example, *fibre* and *fiber*), and words are reduced to their stems with the Porter stemmer from the `natural` library. Terms such as *vitamin C* are kept as a single unit. Each term is weighted by (1 + log TF) × IDF, and words in a chunk's heading count twice. The weights are held in an inverted index built in memory when the program starts.

### 8.6 Query Processing
A question is tokenized and stemmed in the same way as the documents. If it contains no word from a list of food and nutrition terms, it is refused as off-topic. Words that only express what is being asked, such as *benefits* or *rich in*, are not searched for. They are used to recognise the type of question, for example a definition, food source, amount, cause, reason or recipe.

### 8.7 Answer Retrieval and Ranking
The question vector is compared with the chunk vectors using cosine similarity, and the 80 most similar chunks are kept. Every readable sentence in these chunks is then scored on:

- the share of the question's words that it covers, weighted by rarity;
- the cosine similarity of its chunk;
- whether it reads like an answer to that type of question;
- penalties for fragments, run-together headings, and passages about groups the question did not mention, such as athletes or infants.

The best sentence is returned with up to two sentences that follow it; for recipes, the steps are returned. If the best match is below 50%, the system refuses to answer. The displayed *match strength* (0-100%) describes how well the words match. It is not the probability that the answer is correct.

## 9. Implementation Details

- **Programming Environment:** Node.js, with an Express web server and a plain HTML, CSS and JavaScript page.
- **NLP Libraries:** The `natural` library provides the Porter stemmer. The TF-IDF index, cosine similarity and sentence scoring are implemented in the project.
- **File Parsing:** `pdf-parse` extracts the text of the PDF files.
- **Folder Structure:** Input PDFs are in `data/raw`, extracted and cleaned text in `data/extracted`, and the chunks in `data/processed/chunks.json`. Source code is in `src`, the web page in `public`, and the test questions and results in `test`.
- **Deployment:** The system runs on Vercel at https://dietary-qa-system.vercel.app. The source code is at https://github.com/HARSHA211969/Dietary-QA-System-using-TF-IDF.

## 10. Results and Evaluation

The evaluation tests the final answer shown to the user. A dietary question passes if it is answered and the answer contains the expected facts. An off-topic question passes if it is refused. The main set was used while improving the system. The held-out set was written before the improvements and was not used for tuning.

| Question set | Measure | Earlier version | Current version |
|---|---|---|---|
| Main | Answered correctly | 5 of 18 | 14 of 18 |
| Main | Off-topic refused | 0 of 5 | 5 of 5 |
| Held-out | Answered correctly | 8 of 16 | 10 of 16 |
| Held-out | Off-topic refused | 0 of 8 | 8 of 8 |

An earlier evaluation reported 100% on 15 questions. It only checked that a keyword from the question appeared in the retrieved passage, so it did not measure whether the question was answered. It has been replaced by the stricter test above.

**Example question:** *What is the dietary source of Vitamin C?*  
**System answer:** *Vitamin C is abundantly available in fresh citrus fruits, guava, amla and certain vegetables such as tomatoes. Vitamin C is an essential nutrient required for healthy bones and teeth.*  
**Source:** 1.Dietary Guidelines for Indians (2024) (match strength 71%)

**Example question:** *What foods are rich in Vitamin D?*  
**System answer:** *The largest quantities of vitamin D are found in fatty fish (and their oils) such as swordfish, salmon, tuna, and sardines.*  
**Source:** 19.Advanced Nutrition and Human Metabolism by Sareen S. Gropper, Jack L. Smith, Timothy P. Carr (match strength 72%)

**Errors observed:** The answers on calorie intake, healthy fats, diet for diabetes, symptoms of vitamin A deficiency, food in pregnancy and probiotics were incorrect or incomplete. Four genuine dietary questions were refused because the match was too weak: foods for weight loss, reducing salt intake, butter and heart health, and eating rice at night. Because the test looks for expected words, some answers that pass are only partly satisfactory.

## 11. Challenges Faced

1. **Noisy PDF Data:** The source books contained substantial noise, such as headers, footers, charts, and copyright pages. This created erratic vector data if not correctly filtered, leading to incorrect term-matching. Pattern-based cleaning and filtering removed most of this noise, although some broken text remains.
2. **Index Pages Affecting Retrieval:** Text chunks originating from the 'Glossary' or 'Index' of a book often garnered high similarity scores due to keyword spamming (e.g., "Vitamin C...... pg 34, 38, 59"). These were addressed by validating and filtering chunks that lacked proper sentence structure or grammar.
3. **Poor Initial Answers:** Traditional TF-IDF often returns multi-sentence paragraphs where the direct answer is buried. Scoring individual sentences by how well they fit the type of question improved this considerably.
4. **Misleading Evaluation:** The first test checked only for a keyword and gave 100%. Testing the final answers, with off-topic and held-out questions, showed the real performance.
5. **Off-Topic Questions:** The first version answered every question, even about sport or geography. A nutrition word list and a minimum match strength now guard against this.

## 12. Limitations

- **TF-IDF Limitations:** Because TF-IDF is built upon direct word matching rather than an understanding of language, synonym mapping and conceptual inquiries (e.g., phrasing a condition as a symptom instead of its medical name) can result in missed connections.
- **No Semantic Understanding:** The model does not "comprehend" dietetics. It calculates mathematical distributions of text strings. It cannot synthesize multiple sources to create a summarized response; it simply excerpts facts.
- **Dataset Dependency:** The system can only answer from the 46 searchable documents. The Indian Food Composition Tables (IFCT 2017) are not among them.
- **Answer Accuracy:** Some answers are incomplete or miss the point, and some valid questions are refused. The system does not provide medical advice.

## 13. Future Work

- **Better Ranking Algorithm Check:** Comparing the present cosine similarity ranking with a BM25 ranking algorithm, which handles varying passage lengths differently.
- **Food Composition Tables:** Converting the IFCT 2017 tables into structured, checked data so that nutrient values can be looked up reliably.
- **Expansion of Corpus:** Introducing a larger and more granular dataset featuring recent academic research papers to provide users with up-to-date and specialized clinical dietary facts.
- **Synonym Handlers:** Extending the small built-in list of equivalent words to map more common layman terms to medical and scientific vocabulary before the search.

## 14. Conclusion

The "Dietary-QA-System-using-TF-IDF" shows that a transparent question answering system for a specific domain can be built without neural or deep learning models. It extracts, cleans, indexes and ranks the content of 46 documents, quotes its answers directly, and names the source of each one. It refused every off-topic question in the tests and answered most dietary questions correctly, but not all of them. The results also show the limits of word matching and the importance of testing the final answers rather than the retrieved passages.

## 15. References

1. Salton, G., & Buckley, C. (1988). *Term-weighting approaches in automatic text retrieval*. Information Processing & Management.
2. Sparck Jones, K. (1972). *A statistical interpretation of term specificity and its application in retrieval*. Journal of Documentation.
3. *Natural* NLP Module. Node Package Manager. Available: https://www.npmjs.com/package/natural