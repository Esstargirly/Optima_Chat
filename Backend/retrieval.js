// Splits a PDF's text into chunks and finds the chunks that match a question.
// No AI and no extra packages needed, it works by matching keywords.

const STOPWORDS = new Set(
  (
    "a about above after again all also am an and any are as at be because been before being below between both but by " +
    "can could did do does doing down during each few for from further had has have having he her here hers him his how " +
    "i if in into is it its just me more most my no nor not now of off on once only or other our out over own same she " +
    "should so some such than that the their them then there these they this those through to too under until up very " +
    "was we were what when where which while who whom why will with would you your yours " +
    "explain tell give show please define describe list mean means example examples topic topics course"
  ).split(" ")
);

// make word endings match: "algorithms" and "algorithm" count as the same word
function stem(word) {
  if (word.length > 4 && word.endsWith("ies")) return word.slice(0, -3) + "y";
  if (word.length > 4 && word.endsWith("ing")) return word.slice(0, -3);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

function tokenize(text) {
  return (text.toLowerCase().match(/[a-z0-9]+/g) || [])
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w))
    .map(stem);
}

// cut the text into pieces of about `size` characters, overlapping a little
// so a sentence at the edge isn't lost
export function splitIntoChunks(text, size = 1200, overlap = 200) {
  const clean = text
    .replace(/\r/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const chunks = [];
  let start = 0;

  while (start < clean.length) {
    let end = Math.min(start + size, clean.length);

    // end on a line break or space so words aren't cut in half
    if (end < clean.length) {
      const cut = Math.max(clean.lastIndexOf("\n", end), clean.lastIndexOf(" ", end));
      if (cut > start + size * 0.6) end = cut;
    }

    const piece = clean.slice(start, end).trim();
    if (piece.length > 50) chunks.push(piece);

    if (end >= clean.length) break;
    start = Math.max(end - overlap, start + 1);
  }

  return chunks;
}

// count the words in every chunk once, so searching is fast afterwards
export function buildIndex(text) {
  const chunks = splitIntoChunks(text).map((chunkText) => {
    const tf = new Map();
    for (const term of tokenize(chunkText)) tf.set(term, (tf.get(term) || 0) + 1);
    return { text: chunkText, tf };
  });

  // df = in how many chunks each word appears (rare words matter more)
  const df = new Map();
  for (const c of chunks) {
    for (const term of c.tf.keys()) df.set(term, (df.get(term) || 0) + 1);
  }

  return { chunks, df, n: chunks.length };
}

// the chunks that best match the question, in the order they appear in the PDF
export function searchIndex(index, queryText, { maxChars = 6000, maxChunks = 6 } = {}) {
  const queryTerms = [...new Set(tokenize(queryText))];
  if (queryTerms.length === 0) return [];

  const scored = [];
  index.chunks.forEach((chunk, i) => {
    let score = 0;
    for (const term of queryTerms) {
      const tf = chunk.tf.get(term);
      if (!tf) continue;
      const idf = Math.log(1 + index.n / (index.df.get(term) || 1));
      score += idf * (1 + Math.log(tf));
    }
    if (score > 0) scored.push({ i, score });
  });

  scored.sort((a, b) => b.score - a.score);
  if (scored.length === 0) return [];

  // ignore chunks that match far worse than the best one,
  // so a specific question sends less text
  const minScore = scored[0].score * 0.4;

  const picked = [];
  let total = 0;
  for (const s of scored) {
    if (s.score < minScore) break;
    if (picked.length >= maxChunks) break;
    const len = index.chunks[s.i].text.length;
    if (picked.length > 0 && total + len > maxChars) break;
    picked.push(s.i);
    total += len;
  }

  picked.sort((a, b) => a - b);
  return picked.map((i) => index.chunks[i].text);
}

// a small sample spread evenly across the whole PDF, for overviews and topic lists
export function overview(index, { maxChars = 6000, perChunk = 600 } = {}) {
  const n = index.chunks.length;
  if (n === 0) return [];

  const count = Math.min(n, Math.max(1, Math.floor(maxChars / perChunk)));
  const result = [];
  for (let k = 0; k < count; k++) {
    const i = Math.floor((k * n) / count);
    result.push(index.chunks[i].text.slice(0, perChunk));
  }
  return result;
}