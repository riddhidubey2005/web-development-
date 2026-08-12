const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const db = require('./db');
const analyzer = require('./analyzer');

const app = express();
const PORT = process.env.PORT || 3000;

// Enable CORS and parsing of JSON/URL-encoded bodies
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Load the 54 algorithms database once on start
let algorithms = [];
try {
  const algoData = fs.readFileSync(path.join(__dirname, 'algorithms.json'), 'utf8');
  algorithms = JSON.parse(algoData);
  console.log(`Loaded ${algorithms.length} algorithms successfully.`);
} catch (error) {
  console.error('CRITICAL: Failed to load algorithms.json database:', error);
}

// Serve static assets from public/ folder
app.use(express.static(path.join(__dirname, 'public')));

// API: Get all algorithms (supports optional query search and category filter)
app.get('/api/algorithms', (req, res) => {
  const { search, category } = req.query;
  let results = [...algorithms];

  if (category) {
    results = results.filter(a => a.category.toLowerCase() === category.toLowerCase());
  }

  if (search) {
    const searchLower = search.toLowerCase();
    results = results.filter(a => 
      a.name.toLowerCase().includes(searchLower) ||
      a.category.toLowerCase().includes(searchLower) ||
      a.description.toLowerCase().includes(searchLower)
    );
  }

  // Return simplified objects for dashboard list (excluding large examples/pseudocode to speed up load)
  const summaryResults = results.map(a => ({
    id: a.id,
    name: a.name,
    category: a.category,
    description: a.description,
    bestCase: a.bestCase,
    averageCase: a.averageCase,
    worstCase: a.worstCase,
    spaceComplexity: a.spaceComplexity,
    stability: a.stability,
    inplace: a.inplace,
    recursiveOrIterative: a.recursiveOrIterative
  }));

  res.json(summaryResults);
});

// API: Get full details of a specific algorithm
app.get('/api/algorithms/:id', (req, res) => {
  const algo = algorithms.find(a => a.id === req.params.id);
  if (!algo) {
    return res.status(404).json({ error: `Algorithm with ID '${req.params.id}' not found.` });
  }
  res.json(algo);
});

// Helper to query Gemini API for complexity analysis
async function analyzeWithGemini(code, language, apiKey) {
  const prompt = `You are an expert algorithm complexity analysis assistant.
Analyze the following source code in the specified programming language.
Language: ${language}
Source Code:
${code}

Perform a rigorous complexity analysis following these exact 10 steps:
1. Parse the source code.
2. Identify loops (for, while, do-while).
3. Detect nested loops and calculate their combined complexity.
4. Identify recursive functions and derive the recurrence relation.
5. Detect logarithmic operations (binary search, divide-and-conquer).
6. Count dominant operations.
7. Ignore constants and lower-order terms.
8. Simplify the expression into the final Big-O notation.
9. Calculate Space Complexity by analyzing variables, arrays, recursion stack, and auxiliary memory.
10. Final Summary.

You MUST respond in JSON format ONLY, matching this schema:
{
  "complexity": {
    "time": "O(...)",
    "space": "O(...)",
    "timeBigO": "O(...)",
    "spaceBigO": "O(...)",
    "reasoning": "Brief summary of the derivation...",
    "steps": [
      {
        "num": 1,
        "title": "Parse Source Code",
        "desc": "Explanation for step 1..."
      },
      {
        "num": 2,
        "title": "Identify Loops",
        "desc": "Explanation for step 2..."
      },
      {
        "num": 3,
        "title": "Detect Nested Loops",
        "desc": "Explanation for step 3..."
      },
      {
        "num": 4,
        "title": "Identify Recursion & Recurrence Relation",
        "desc": "Explanation for step 4..."
      },
      {
        "num": 5,
        "title": "Detect Logarithmic Operations",
        "desc": "Explanation for step 5..."
      },
      {
        "num": 6,
        "title": "Count Dominant Operations",
        "desc": "Explanation for step 6..."
      },
      {
        "num": 7,
        "title": "Ignore Constants & Lower-Order Terms",
        "desc": "Explanation for step 7..."
      },
      {
        "num": 8,
        "title": "Simplify Expression into Big-O",
        "desc": "Explanation for step 8..."
      },
      {
        "num": 9,
        "title": "Calculate Space Complexity",
        "desc": "Explanation for step 9..."
      },
      {
        "num": 10,
        "title": "Final Summary",
        "desc": "Explanation for step 10..."
      }
    ]
  },
  "metrics": {
    "totalLines": 10,
    "logicalLines": 8,
    "functionsCount": 1,
    "maxNestingDepth": 1,
    "hasRecursion": false,
    "hasNestedLoops": false
  },
  "patternsDetected": []
}
Do not include any markdown backticks (like \`\`\`json) or explanation outside the JSON. Return valid parseable JSON only.`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      contents: [{
        parts: [{ text: prompt }]
      }],
      generationConfig: {
        responseMimeType: "application/json"
      }
    })
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Gemini API returned status ${response.status}: ${errorText}`);
  }

  const json = await response.json();
  if (!json.candidates || json.candidates.length === 0 || !json.candidates[0].content) {
    throw new Error('No content returned from Gemini API.');
  }

  const text = json.candidates[0].content.parts[0].text;
  let cleanText = text.trim();
  if (cleanText.startsWith('```')) {
    cleanText = cleanText.replace(/^```[a-zA-Z]*\n/, '').replace(/\n```$/, '');
  }

  const parsed = JSON.parse(cleanText.trim());
  if (!parsed.complexity || !parsed.complexity.steps) {
    throw new Error('Invalid analysis schema returned from AI model.');
  }
  return parsed;
}

// API: Analyze a user-submitted code snippet
app.post('/api/analyze', async (req, res) => {
  const { code, language, title, mode } = req.body;
  const apiKey = req.headers['x-gemini-key'];
  
  if (!code || code.trim() === '') {
    return res.status(400).json({ error: 'Source code is required for analysis.' });
  }

  try {
    let analysis;
    
    if (mode === 'ai' && apiKey && apiKey.trim() !== '') {
      console.log('Performing AI complexity analysis via Gemini...');
      analysis = await analyzeWithGemini(code, language || 'javascript', apiKey);
      analysis.language = language || 'javascript';
    } else {
      console.log('Performing heuristic complexity analysis...');
      analysis = analyzer.analyzeCode(code, language || 'javascript');
    }
    
    // Save search details to history
    const historyRecord = {
      title: title || `Analysis - ${(language || 'JS').toUpperCase()} Code`,
      language: language || 'javascript',
      code: code,
      complexity: analysis.complexity,
      metrics: analysis.metrics
    };
    
    const saved = db.saveHistoryItem(historyRecord);
    
    res.json({
      historyId: saved.id,
      analysis
    });
  } catch (error) {
    console.error('Error during analysis processing:', error);
    res.status(500).json({ error: `Analysis Engine failed: ${error.message || error}` });
  }
});

// API: Get analysis history
app.get('/api/history', (req, res) => {
  const state = db.readDb();
  res.json(state.history || []);
});

// API: Save custom record to history
app.post('/api/history', (req, res) => {
  const { title, language, code, complexity, metrics } = req.body;
  if (!code || !complexity) {
    return res.status(400).json({ error: 'Code and complexity details are required to save.' });
  }

  const saved = db.saveHistoryItem({
    title,
    language,
    code,
    complexity,
    metrics
  });
  res.json(saved);
});

// API: Delete specific history item
app.delete('/api/history/:id', (req, res) => {
  const deleted = db.deleteHistoryItem(req.params.id);
  if (deleted) {
    res.json({ success: true });
  } else {
    res.status(404).json({ error: 'History item not found.' });
  }
});

// API: Clear all history
app.delete('/api/history', (req, res) => {
  const databaseState = db.readDb();
  databaseState.history = [];
  db.writeDb(databaseState);
  res.json({ success: true });
});

// Catch-all route to serve the spa client
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start the Express server
app.listen(PORT, () => {
  console.log(`AlgoComplexity Pro running on http://localhost:${PORT}`);
});
