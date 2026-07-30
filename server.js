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

// API: Analyze a user-submitted code snippet
app.post('/api/analyze', (req, res) => {
  const { code, language, title } = req.body;
  
  if (!code || code.trim() === '') {
    return res.status(400).json({ error: 'Source code is required for analysis.' });
  }

  try {
    const analysis = analyzer.analyzeCode(code, language || 'javascript');
    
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
    console.error('Error during static analysis processing:', error);
    res.status(500).json({ error: 'Static Code Analysis Engine failed to parse this code.' });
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
