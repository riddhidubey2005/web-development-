/**
 * AlgoComplexity Pro - Client Application Logic
 * Handles SPA routing, API integration, rendering, Chart.js visualizations,
 * templates loading, history tracking, and PDF report downloads.
 */

// Global State
let allAlgorithms = [];
let savedHistory = [];
let activeTab = 'dashboard';
let currentTheme = 'dark';
let activeCategory = 'all';
let searchQuery = '';

// Charts references
let analysisChartInstance = null;
let comparisonChartInstance = null;

// Built-in Code Templates for testing
const CODE_TEMPLATES = {
  bubble: {
    lang: 'javascript',
    code: `// Bubble Sort Algorithm
function bubbleSort(arr) {
  let n = arr.length;
  let swapped;
  do {
    swapped = false;
    for (let i = 1; i < n; i++) {
      if (arr[i - 1] > arr[i]) {
        // Swap elements
        let temp = arr[i - 1];
        arr[i - 1] = arr[i];
        arr[i] = temp;
        swapped = true;
      }
    }
  } while (swapped);
  return arr;
}`
  },
  binary: {
    lang: 'javascript',
    code: `// Iterative Binary Search Algorithm
function binarySearch(arr, target) {
  let low = 0;
  let high = arr.length - 1;
  
  while (low <= high) {
    let mid = Math.floor((low + high) / 2);
    
    if (arr[mid] === target) {
      return mid; // Element found
    }
    
    if (arr[mid] < target) {
      low = mid + 1; // Discard left half
    } else {
      high = mid - 1; // Discard right half
    }
  }
  return -1; // Element not found
}`
  },
  fib_recur: {
    lang: 'javascript',
    code: `// Naive Exponential Fibonacci recursion
function fibonacci(n) {
  if (n <= 1) {
    return n;
  }
  // Recursive branching
  return fibonacci(n - 1) + fibonacci(n - 2);
}`
  },
  fib_dp: {
    lang: 'javascript',
    code: `// Linear Space-Optimized Fibonacci DP
function fibonacciDP(n) {
  if (n <= 1) return n;
  let a = 0;
  let b = 1;
  for (let i = 2; i <= n; i++) {
    let temp = a + b;
    a = b;
    b = temp;
  }
  return b;
}`
  },
  nested: {
    lang: 'javascript',
    code: `// Triple nested loop: Matrix Multiplication
function multiplyMatrices(A, B, N) {
  let C = Array.from({ length: N }, () => new Array(N).fill(0));
  
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      for (let k = 0; k < N; k++) {
        C[i][j] += A[i][k] * B[k][j];
      }
    }
  }
  return C;
}`
  }
};

// Standard math growth curves data for Chart.js
const BIG_O_CURVES_DATA = {
  labels: [1, 5, 10, 15, 20, 25, 30],
  curves: {
    'O(1)': (n) => 1,
    'O(log n)': (n) => Math.log2(n) || 0.1,
    'O(n)': (n) => n,
    'O(n log n)': (n) => n * (Math.log2(n) || 0.1),
    'O(n²)': (n) => n * n,
    'O(n³)': (n) => n * n * n,
    'O(2ⁿ)': (n) => Math.pow(2, n),
    'O(n!)': (n) => {
      let fact = 1;
      for (let i = 1; i <= Math.min(n, 12); i++) fact *= i;
      return fact;
    }
  }
};

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
  setupTheme();
  setupNavigation();
  setupEventListeners();
  checkBackendHealth();
  loadAlgorithms();
  loadHistory();
});

// Helper: Show Toast Notification
function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  
  const icon = type === 'success' ? 'check-circle' : 'alert-circle';
  toast.innerHTML = `<i data-lucide="${icon}"></i> <span>${message}</span>`;
  container.appendChild(toast);
  lucide.createIcons();
  
  // Slide out after 3 seconds
  setTimeout(() => {
    toast.style.animation = 'toastSlide 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275) reverse forwards';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// Backend Health Check
async function checkBackendHealth() {
  const statusEl = document.getElementById('server-status');
  try {
    const response = await fetch('/api/algorithms');
    if (response.ok) {
      statusEl.textContent = 'Connected';
      statusEl.style.color = 'var(--color-success)';
    } else {
      statusEl.textContent = 'Service Error';
      statusEl.style.color = 'var(--color-danger)';
    }
  } catch (error) {
    statusEl.textContent = 'Disconnected';
    statusEl.style.color = 'var(--color-danger)';
  }
}

// Load Algorithms Library
async function loadAlgorithms() {
  const gridEl = document.getElementById('algo-cards-grid');
  try {
    const response = await fetch('/api/algorithms');
    if (!response.ok) throw new Error('API failed');
    
    allAlgorithms = await response.json();
    renderAlgorithmGrid();
    populateCompareSelectors();
  } catch (error) {
    console.error('Error fetching algorithms:', error);
    gridEl.innerHTML = `
      <div class="error-state">
        <i data-lucide="alert-circle" style="width: 48px; height: 48px; color: var(--color-danger); margin-bottom:16px;"></i>
        <h3>Failed to Load Library</h3>
        <p>Could not fetch algorithms from database. Ensure the Node server is active.</p>
        <button class="btn btn-secondary" onclick="loadAlgorithms()" style="margin-top:16px;">Retry Loading</button>
      </div>
    `;
    lucide.createIcons();
  }
}

// Render Grid Cards
function renderAlgorithmGrid() {
  const gridEl = document.getElementById('algo-cards-grid');
  
  // Filter local algorithm list
  let list = allAlgorithms;
  if (activeCategory !== 'all') {
    list = list.filter(a => a.category.toLowerCase() === activeCategory.toLowerCase());
  }
  if (searchQuery) {
    const query = searchQuery.toLowerCase();
    list = list.filter(a => 
      a.name.toLowerCase().includes(query) ||
      a.category.toLowerCase().includes(query) ||
      a.description.toLowerCase().includes(query)
    );
  }
  
  if (list.length === 0) {
    gridEl.innerHTML = `
      <div class="result-placeholder">
        <i data-lucide="inbox" style="width:48px; height:48px; stroke: var(--text-muted); margin-bottom:16px;"></i>
        <h3>No Matching Algorithms</h3>
        <p>Try refining your search terms or selecting a different category chip.</p>
      </div>
    `;
    lucide.createIcons();
    return;
  }
  
  gridEl.innerHTML = list.map(algo => `
    <div class="glass-card algo-card" onclick="openAlgorithmDetails('${algo.id}')">
      <span class="card-category">${algo.category}</span>
      <h3>${algo.name}</h3>
      <p class="card-desc">${algo.description}</p>
      <div class="card-meta-metrics">
        <span>Avg Case: <span class="card-tag time">${algo.averageCase}</span></span>
        <span>Space: <span class="card-tag space">${algo.spaceComplexity}</span></span>
      </div>
    </div>
  `).join('');
}

// Fetch & Show Details Modal
async function openAlgorithmDetails(id) {
  try {
    const response = await fetch(`/api/algorithms/${id}`);
    if (!response.ok) throw new Error('Failed to load algorithm details');
    const algo = await response.json();
    
    // Populate details elements
    document.getElementById('modal-algo-category').textContent = algo.category;
    document.getElementById('modal-algo-name').textContent = algo.name;
    document.getElementById('modal-algo-description').textContent = algo.description;
    
    document.getElementById('modal-best-case').textContent = algo.bestCase;
    document.getElementById('modal-average-case').textContent = algo.averageCase;
    document.getElementById('modal-worst-case').textContent = algo.worstCase;
    document.getElementById('modal-space').textContent = algo.spaceComplexity;
    
    document.getElementById('modal-stability').textContent = algo.stability || 'N/A';
    document.getElementById('modal-inplace').textContent = algo.inplace || 'N/A';
    document.getElementById('modal-structure').textContent = algo.recursiveOrIterative || 'N/A';
    document.getElementById('modal-aux-space').textContent = algo.auxiliarySpace || 'N/A';
    
    document.getElementById('modal-applications').textContent = algo.applications;
    document.getElementById('modal-advantages').textContent = algo.advantages;
    document.getElementById('modal-disadvantages').textContent = algo.disadvantages;
    document.getElementById('modal-optimizations').textContent = algo.optimizationSuggestions;
    
    // Codes
    document.getElementById('modal-pseudocode').textContent = algo.pseudocode || 'No pseudocode available.';
    document.getElementById('modal-code-example').textContent = algo.codeExample || 'No code example available.';
    
    // Render Flowchart Visuals
    renderFlowchartNodes(algo.flowchart);
    
    // Highlight syntax
    Prism.highlightAll();
    
    // Show Modal
    const modal = document.getElementById('detail-modal');
    modal.style.display = 'flex';
    
    // Track pdf trigger ID setup
    const pdfBtn = document.getElementById('modal-pdf-btn');
    pdfBtn.onclick = () => downloadReportPDF(algo.name);
    
  } catch (error) {
    showToast('Failed to fetch algorithm details.', 'error');
    console.error(error);
  }
}

// Parse flowchart text and render nodes in list
function renderFlowchartNodes(flowchartText) {
  const container = document.getElementById('modal-flowchart');
  if (!flowchartText) {
    container.innerHTML = '<p class="modal-text">No flowchart sequence mapped.</p>';
    return;
  }
  
  const segments = flowchartText.split(/\s*->\s*/);
  container.innerHTML = segments.map((seg, i) => {
    const nodeHTML = `<div class="flow-node">${seg}</div>`;
    const arrowHTML = i < segments.length - 1 ? `<div class="flow-arrow"><i data-lucide="arrow-right"></i></div>` : '';
    return nodeHTML + arrowHTML;
  }).join('');
  
  lucide.createIcons();
}

// Download Report PDF via html2pdf
function downloadReportPDF(fileName) {
  const element = document.getElementById('printable-modal-content');
  const opt = {
    margin: 15,
    filename: `${fileName.replace(/\s+/g, '_')}_Report.pdf`,
    image: { type: 'jpeg', quality: 0.98 },
    html2canvas: { scale: 2, useCORS: true, letterRendering: true },
    jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
  };
  
  showToast('Generating PDF Report...');
  html2pdf().set(opt).from(element).save()
    .then(() => showToast('PDF Report Downloaded Successfully!'))
    .catch((err) => {
      console.error(err);
      showToast('PDF Export encountered an error.', 'error');
    });
}

// Setup Theme Toggle
function setupTheme() {
  const toggleBtn = document.getElementById('theme-toggle');
  
  // Read local storage
  const localTheme = localStorage.getItem('theme') || 'dark';
  currentTheme = localTheme;
  document.documentElement.setAttribute('data-theme', currentTheme);
  updateThemeUI();
  
  toggleBtn.addEventListener('click', () => {
    currentTheme = currentTheme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', currentTheme);
    localStorage.setItem('theme', currentTheme);
    updateThemeUI();
    
    // Refresh charts colors if they are loaded
    if (analysisChartInstance) refreshAnalysisChartTheme();
    if (comparisonChartInstance) refreshComparisonChartTheme();
    
    showToast(`Switched to ${currentTheme} theme.`);
  });
}

function updateThemeUI() {
  const textEl = document.querySelector('#theme-toggle span');
  textEl.textContent = currentTheme === 'dark' ? 'Dark Mode' : 'Light Mode';
}

// Setup SPA navigation tabs
function setupNavigation() {
  const navButtons = document.querySelectorAll('.nav-btn');
  const panes = document.querySelectorAll('.tab-pane');
  const searchBar = document.getElementById('header-search-bar');
  const heading = document.getElementById('tab-heading');
  const subheading = document.getElementById('tab-subheading');
  
  navButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      // Remove active from buttons and panels
      navButtons.forEach(b => b.classList.remove('active'));
      panes.forEach(p => p.classList.remove('active'));
      
      btn.classList.add('active');
      activeTab = btn.getAttribute('data-tab');
      
      const activePanel = document.getElementById(`tab-${activeTab}`);
      if (activePanel) activePanel.classList.add('active');
      
      // Update header details based on tab context
      if (activeTab === 'dashboard') {
        searchBar.style.display = 'flex';
        heading.textContent = 'Dashboard & Library';
        subheading.textContent = 'Explore 54 classic computer science algorithms';
        renderAlgorithmGrid();
      } else if (activeTab === 'analyzer') {
        searchBar.style.display = 'none';
        heading.textContent = 'AI Code Complexity Analyzer';
        subheading.textContent = 'Input custom source code to calculate Big-O estimations';
      } else if (activeTab === 'compare') {
        searchBar.style.display = 'none';
        heading.textContent = 'Algorithms Comparison';
        subheading.textContent = 'Side-by-side complexity benchmarks evaluation';
      } else if (activeTab === 'history') {
        searchBar.style.display = 'none';
        heading.textContent = 'Analysis History';
        subheading.textContent = 'Review previous static code metrics evaluations';
        renderHistoryList();
      }
    });
  });
}

// Setup general event handlers
function setupEventListeners() {
  // Mode selection and API key settings
  const modeSelect = document.getElementById('analyzer-mode-select');
  const apiKeyInput = document.getElementById('api-key-input');
  const apiKeyContainer = document.getElementById('api-key-container');

  // Load saved preferences
  const savedMode = localStorage.getItem('analyzer-mode') || 'local';
  const savedApiKey = localStorage.getItem('gemini-api-key') || '';
  
  if (modeSelect) modeSelect.value = savedMode;
  if (apiKeyInput) apiKeyInput.value = savedApiKey;
  
  if (apiKeyContainer) {
    apiKeyContainer.style.display = savedMode === 'ai' ? 'flex' : 'none';
  }

  if (modeSelect) {
    modeSelect.addEventListener('change', (e) => {
      const mode = e.target.value;
      localStorage.setItem('analyzer-mode', mode);
      if (apiKeyContainer) {
        apiKeyContainer.style.display = mode === 'ai' ? 'flex' : 'none';
      }
    });
  }

  if (apiKeyInput) {
    apiKeyInput.addEventListener('input', (e) => {
      localStorage.setItem('gemini-api-key', e.target.value);
    });
  }

  // Search bar
  const searchInput = document.getElementById('algo-search-input');
  const clearSearchBtn = document.getElementById('clear-search-btn');
  
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      if (clearSearchBtn) clearSearchBtn.style.display = searchQuery ? 'flex' : 'none';
      renderAlgorithmGrid();
    });
  }
  
  if (clearSearchBtn) {
    clearSearchBtn.addEventListener('click', () => {
      if (searchInput) searchInput.value = '';
      searchQuery = '';
      clearSearchBtn.style.display = 'none';
      renderAlgorithmGrid();
    });
  }
  
  // Category chips filtering
  const chips = document.querySelectorAll('#category-filter-chips .filter-chip');
  chips.forEach(chip => {
    chip.addEventListener('click', () => {
      chips.forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      activeCategory = chip.getAttribute('data-category');
      renderAlgorithmGrid();
    });
  });
  
  // Modal closers
  document.getElementById('modal-close-trigger').onclick = closeModal;
  document.getElementById('modal-close-bottom').onclick = closeModal;
  
  // Code templates loading
  const templateSelect = document.getElementById('code-template-select');
  templateSelect.addEventListener('change', (e) => {
    const selected = e.target.value;
    const textEditor = document.getElementById('code-input');
    const langSelect = document.getElementById('code-lang-select');
    
    if (selected && CODE_TEMPLATES[selected]) {
      textEditor.value = CODE_TEMPLATES[selected].code;
      langSelect.value = CODE_TEMPLATES[selected].lang;
      showToast(`Loaded template for ${e.target.options[e.target.selectedIndex].text}`);
    }
  });
  
  // File uploading integration
  const fileUploader = document.getElementById('file-uploader');
  const uploadTrigger = document.getElementById('upload-trigger');
  
  uploadTrigger.onclick = () => fileUploader.click();
  fileUploader.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (event) => {
      document.getElementById('code-input').value = event.target.result;
      
      // Auto-select language based on file extension
      const ext = file.name.split('.').pop().toLowerCase();
      const langSelect = document.getElementById('code-lang-select');
      
      if (ext === 'js') langSelect.value = 'javascript';
      else if (ext === 'py') langSelect.value = 'python';
      else if (ext === 'cpp' || ext === 'h') langSelect.value = 'cpp';
      else if (ext === 'java') langSelect.value = 'java';
      else if (ext === 'c') langSelect.value = 'c';
      
      showToast(`Successfully loaded file: ${file.name}`);
    };
    reader.readAsText(file);
  });
  
  // Run code analyzer button
  const analyzeBtn = document.getElementById('analyze-btn');
  analyzeBtn.addEventListener('click', runCodeAnalysis);
  
  // Comparison selectors
  const compareA = document.getElementById('compare-select-a');
  const compareB = document.getElementById('compare-select-b');
  compareA.addEventListener('change', updateComparison);
  compareB.addEventListener('change', updateComparison);
}

function closeModal() {
  document.getElementById('detail-modal').style.display = 'none';
}

// ----------------- ANALYSIS LOGIC -----------------
async function runCodeAnalysis() {
  const code = document.getElementById('code-input').value;
  const language = document.getElementById('code-lang-select').value;
  const analyzeBtn = document.getElementById('analyze-btn');
  const mode = document.getElementById('analyzer-mode-select').value;
  const apiKey = document.getElementById('api-key-input').value;
  
  if (!code || code.trim() === '') {
    showToast('Please paste some code first.', 'error');
    return;
  }

  analyzeBtn.disabled = true;
  analyzeBtn.innerHTML = '<span class="spinner" style="width: 16px; height: 16px; border-width: 2px; margin-bottom: 0;"></span> Analyzing...';
  
  let targetMode = mode;
  const headers = { 'Content-Type': 'application/json' };
  
  if (targetMode === 'ai') {
    if (!apiKey || apiKey.trim() === '') {
      showToast('Gemini API Key missing. Falling back to Local Heuristic Engine.', 'warning');
      targetMode = 'local';
    } else {
      headers['x-gemini-key'] = apiKey.trim();
    }
  }

  try {
    let response = await fetch('/api/analyze', {
      method: 'POST',
      headers: headers,
      body: JSON.stringify({ code, language, mode: targetMode })
    });
    
    // Auto-fallback if Gemini AI mode returns an error response
    if (!response.ok && targetMode === 'ai') {
      const errRes = await response.json().catch(() => ({}));
      console.warn('Gemini AI failed, falling back to local heuristic mode:', errRes.error);
      showToast('Gemini AI call failed. Falling back to Local Heuristic Engine.', 'warning');
      
      targetMode = 'local';
      delete headers['x-gemini-key'];
      
      response = await fetch('/api/analyze', {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({ code, language, mode: 'local' })
      });
    }
    
    if (!response.ok) {
      const errRes = await response.json();
      throw new Error(errRes.error || 'Analysis failed');
    }
    
    const result = await response.json();
    displayAnalysisResults(result.analysis);
    loadHistory(); // Reload history items
    showToast('Code analyzed successfully.');
  } catch (error) {
    console.error(error);
    showToast(`Analysis failed: ${error.message}`, 'error');
  } finally {
    analyzeBtn.disabled = false;
    analyzeBtn.innerHTML = '<i data-lucide="play"></i> Analyze Algorithm Complexity';
    lucide.createIcons();
  }
}

function displayAnalysisResults(analysis) {
  // Hide placeholder, display container
  document.querySelector('#analyzer-result-panel .result-placeholder').style.display = 'none';
  const container = document.querySelector('#analyzer-result-panel .result-content-container');
  container.style.display = 'block';
  
  // Set complexities tags
  document.getElementById('result-time-complexity').textContent = analysis.complexity.time;
  document.getElementById('result-space-complexity').textContent = analysis.complexity.space;
  
  // Set reasoning
  document.getElementById('result-reasoning').textContent = analysis.complexity.reasoning;

  // Set steps stepper timeline
  const stepper = document.getElementById('derivation-stepper');
  if (stepper) {
    if (analysis.complexity.steps && analysis.complexity.steps.length > 0) {
      stepper.innerHTML = analysis.complexity.steps.map(step => `
        <div class="step-card">
          <div class="step-number-circle">${step.num}</div>
          <div class="step-title">${step.title}</div>
          <div class="step-desc">${formatDescriptionCode(step.desc)}</div>
        </div>
      `).join('');
    } else {
      stepper.innerHTML = '<p class="reasoning-text">No step-by-step calculations derived.</p>';
    }
  }
  
  // Set metrics
  document.getElementById('metric-total-lines').textContent = analysis.metrics.totalLines;
  document.getElementById('metric-loops').textContent = analysis.metrics.totalLines > 0 ? analysis.loopDetails.length : 0;
  document.getElementById('metric-nesting').textContent = analysis.metrics.maxNestingDepth;
  document.getElementById('metric-recursion').textContent = analysis.metrics.hasRecursion ? 'Yes' : 'No';
  
  // Space details
  document.getElementById('space-explanation-text').textContent = analysis.spaceAnalysis.explanation;
  
  // Patterns chips
  const patternsContainer = document.getElementById('result-patterns');
  if (analysis.patternsDetected.length > 0) {
    document.getElementById('patterns-card').style.display = 'block';
    patternsContainer.innerHTML = analysis.patternsDetected.map(p => `
      <span class="pattern-chip">${p}</span>
    `).join('');
  } else {
    document.getElementById('patterns-card').style.display = 'none';
  }
  
  // Chart render
  renderAnalysisChart(analysis.complexity.timeBigO);
  
  // Save current details to copy handler
  const copyBtn = document.getElementById('copy-analysis-btn');
  copyBtn.onclick = () => {
    const reportText = `AlgoComplexity Pro Report\n======================\nLanguage: ${analysis.language.toUpperCase()}\nEstimated Time Complexity: ${analysis.complexity.time}\nEstimated Space Complexity: ${analysis.complexity.space}\n\nDerivation:\n${analysis.complexity.reasoning}`;
    navigator.clipboard.writeText(reportText);
    showToast('Report copied to clipboard!');
  };
  
  // Custom manual save to history action
  const saveBtn = document.getElementById('save-analysis-btn');
  saveBtn.onclick = async () => {
    try {
      const response = await fetch('/api/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `Custom Analysis (${analysis.language})`,
          language: analysis.language,
          code: document.getElementById('code-input').value,
          complexity: analysis.complexity,
          metrics: analysis.metrics
        })
      });
      if (response.ok) {
        showToast('Record saved to history!');
        loadHistory();
      }
    } catch (e) {
      showToast('Error saving record.', 'error');
    }
  };
}

function renderAnalysisChart(timeComplexity) {
  const ctx = document.getElementById('analysis-chart').getContext('2d');
  
  // Destroy old instance
  if (analysisChartInstance) {
    analysisChartInstance.destroy();
  }
  
  // Chart Colors based on theme
  const gridColor = currentTheme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
  const textColor = currentTheme === 'dark' ? '#94a3b8' : '#475569';
  
  const datasets = [];
  const labels = BIG_O_CURVES_DATA.labels;
  
  // Key Big-O curve values
  const curves = BIG_O_CURVES_DATA.curves;
  const mappedBigO = mapNormalizedBigO(timeComplexity);
  
  // Add target complexity
  if (curves[mappedBigO]) {
    datasets.push({
      label: `Analyzed Growth: ${timeComplexity}`,
      data: labels.map(n => curves[mappedBigO](n)),
      borderColor: 'hsl(220, 90%, 60%)',
      backgroundColor: 'hsla(220, 90%, 60%, 0.1)',
      borderWidth: 3,
      fill: true,
      tension: 0.3
    });
  }
  
  // Add reference linear O(n) or quadratic curve for visual reference
  if (mappedBigO !== 'O(n)') {
    datasets.push({
      label: 'Reference: O(n)',
      data: labels.map(n => curves['O(n)'](n)),
      borderColor: 'rgba(74, 222, 128, 0.4)',
      borderDash: [5, 5],
      borderWidth: 1.5,
      tension: 0.1
    });
  }
  
  analysisChartInstance = new Chart(ctx, {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: {
          grid: { color: gridColor },
          ticks: { color: textColor }
        },
        y: {
          grid: { color: gridColor },
          ticks: { color: textColor },
          type: 'logarithmic' // Log scale makes exponential comparisons visible
        }
      },
      plugins: {
        legend: { labels: { color: textColor } }
      }
    }
  });
}

function refreshAnalysisChartTheme() {
  if (!analysisChartInstance) return;
  const gridColor = currentTheme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
  const textColor = currentTheme === 'dark' ? '#94a3b8' : '#475569';
  
  analysisChartInstance.options.scales.x.grid.color = gridColor;
  analysisChartInstance.options.scales.x.ticks.color = textColor;
  analysisChartInstance.options.scales.y.grid.color = gridColor;
  analysisChartInstance.options.scales.y.ticks.color = textColor;
  analysisChartInstance.options.plugins.legend.labels.color = textColor;
  analysisChartInstance.update();
}

function mapNormalizedBigO(raw) {
  // Normalize string for curves mapping
  if (raw.includes('log n') && raw.includes('n')) return 'O(n log n)';
  if (raw.includes('log n')) return 'O(log n)';
  if (raw.includes('n²') || raw.includes('n^2')) return 'O(n²)';
  if (raw.includes('n³') || raw.includes('n^3')) return 'O(n³)';
  if (raw.includes('2^n') || raw.includes('2ⁿ')) return 'O(2ⁿ)';
  if (raw.includes('n!')) return 'O(n!)';
  if (raw.includes('n')) return 'O(n)';
  return 'O(1)';
}

// ----------------- COMPARE LOGIC -----------------
function populateCompareSelectors() {
  const selectA = document.getElementById('compare-select-a');
  const selectB = document.getElementById('compare-select-b');
  
  const options = allAlgorithms.map(a => `<option value="${a.id}">${a.name}</option>`).join('');
  selectA.innerHTML = '<option value="">-- Select Algorithm --</option>' + options;
  selectB.innerHTML = '<option value="">-- Select Algorithm --</option>' + options;
}

async function updateComparison() {
  const selectAVal = document.getElementById('compare-select-a').value;
  const selectBVal = document.getElementById('compare-select-b').value;
  
  const resultsPanel = document.getElementById('compare-results-panel');
  const placeholderEl = document.getElementById('compare-placeholder-el');
  
  if (!selectAVal || !selectBVal) {
    resultsPanel.style.display = 'none';
    placeholderEl.style.display = 'flex';
    return;
  }
  
  placeholderEl.style.display = 'none';
  resultsPanel.style.display = 'block';
  
  try {
    const resA = await fetch(`/api/algorithms/${selectAVal}`);
    const resB = await fetch(`/api/algorithms/${selectBVal}`);
    
    if (!resA.ok || !resB.ok) throw new Error('Failed to load details for comparison.');
    
    const algoA = await resA.json();
    const algoB = await resB.json();
    
    // Set headers
    document.getElementById('compare-header-a').textContent = algoA.name;
    document.getElementById('compare-header-b').textContent = algoB.name;
    
    // Set variables
    document.getElementById('comp-category-a').textContent = algoA.category;
    document.getElementById('comp-category-b').textContent = algoB.category;
    
    document.getElementById('comp-best-a').textContent = algoA.bestCase;
    document.getElementById('comp-best-b').textContent = algoB.bestCase;
    
    document.getElementById('comp-avg-a').textContent = algoA.averageCase;
    document.getElementById('comp-avg-b').textContent = algoB.averageCase;
    
    document.getElementById('comp-worst-a').textContent = algoA.worstCase;
    document.getElementById('comp-worst-b').textContent = algoB.worstCase;
    
    document.getElementById('comp-space-a').textContent = algoA.spaceComplexity;
    document.getElementById('comp-space-b').textContent = algoB.spaceComplexity;
    
    document.getElementById('comp-aux-a').textContent = algoA.auxiliarySpace || 'N/A';
    document.getElementById('comp-aux-b').textContent = algoB.auxiliarySpace || 'N/A';
    
    document.getElementById('comp-stability-a').textContent = algoA.stability || 'N/A';
    document.getElementById('comp-stability-b').textContent = algoB.stability || 'N/A';
    
    document.getElementById('comp-inplace-a').textContent = algoA.inplace || 'N/A';
    document.getElementById('comp-inplace-b').textContent = algoB.inplace || 'N/A';
    
    document.getElementById('comp-recur-a').textContent = algoA.recursiveOrIterative || 'N/A';
    document.getElementById('comp-recur-b').textContent = algoB.recursiveOrIterative || 'N/A';
    
    document.getElementById('comp-adv-a').textContent = algoA.advantages;
    document.getElementById('comp-adv-b').textContent = algoB.advantages;
    
    document.getElementById('comp-disadv-a').textContent = algoA.disadvantages;
    document.getElementById('comp-disadv-b').textContent = algoB.disadvantages;
    
    // Render comparison chart
    renderComparisonChart(algoA, algoB);
    
  } catch (error) {
    showToast('Failed to compare algorithms.', 'error');
    console.error(error);
  }
}

function renderComparisonChart(algoA, algoB) {
  const ctx = document.getElementById('comparison-chart').getContext('2d');
  
  if (comparisonChartInstance) {
    comparisonChartInstance.destroy();
  }
  
  const gridColor = currentTheme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
  const textColor = currentTheme === 'dark' ? '#94a3b8' : '#475569';
  
  const labels = BIG_O_CURVES_DATA.labels;
  const curves = BIG_O_CURVES_DATA.curves;
  
  const mappedA = mapNormalizedBigO(algoA.averageCase);
  const mappedB = mapNormalizedBigO(algoB.averageCase);
  
  const datasets = [
    {
      label: `${algoA.name} [Avg: ${algoA.averageCase}]`,
      data: labels.map(n => curves[mappedA](n)),
      borderColor: 'hsl(220, 90%, 60%)',
      backgroundColor: 'transparent',
      borderWidth: 3,
      tension: 0.3
    },
    {
      label: `${algoB.name} [Avg: ${algoB.averageCase}]`,
      data: labels.map(n => curves[mappedB](n)),
      borderColor: 'hsl(270, 85%, 65%)',
      backgroundColor: 'transparent',
      borderWidth: 3,
      tension: 0.3
    }
  ];
  
  comparisonChartInstance = new Chart(ctx, {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: {
          grid: { color: gridColor },
          ticks: { color: textColor }
        },
        y: {
          grid: { color: gridColor },
          ticks: { color: textColor },
          type: 'logarithmic'
        }
      },
      plugins: {
        legend: { labels: { color: textColor } }
      }
    }
  });
}

function refreshComparisonChartTheme() {
  if (!comparisonChartInstance) return;
  const gridColor = currentTheme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
  const textColor = currentTheme === 'dark' ? '#94a3b8' : '#475569';
  
  comparisonChartInstance.options.scales.x.grid.color = gridColor;
  comparisonChartInstance.options.scales.x.ticks.color = textColor;
  comparisonChartInstance.options.scales.y.grid.color = gridColor;
  comparisonChartInstance.options.scales.y.ticks.color = textColor;
  comparisonChartInstance.options.plugins.legend.labels.color = textColor;
  comparisonChartInstance.update();
}

// ----------------- HISTORY LOGIC -----------------
async function loadHistory() {
  try {
    const response = await fetch('/api/history');
    if (response.ok) {
      savedHistory = await response.json();
      
      const clearHistoryBtn = document.getElementById('clear-history-btn');
      if (savedHistory.length > 0) {
        clearHistoryBtn.style.display = 'inline-flex';
        clearHistoryBtn.onclick = clearAllHistory;
      } else {
        clearHistoryBtn.style.display = 'none';
      }
      
      if (activeTab === 'history') {
        renderHistoryList();
      }
    }
  } catch (error) {
    console.error('Error fetching history:', error);
  }
}

function renderHistoryList() {
  const container = document.getElementById('history-items-list');
  
  if (savedHistory.length === 0) {
    container.innerHTML = `
      <div class="result-placeholder">
        <div class="placeholder-icon">
          <i data-lucide="archive"></i>
        </div>
        <h3>No History Records</h3>
        <p>You haven't run any custom code analysis yet. Once you analyze code in the analyzer tab and click "Save to History", records will appear here.</p>
      </div>
    `;
    lucide.createIcons();
    return;
  }
  
  container.innerHTML = savedHistory.map(item => {
    const dateStr = new Date(item.timestamp).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
    
    return `
      <div class="glass-card history-card" onclick="openHistoryDetails('${item.id}')">
        <div class="history-main-info">
          <span class="history-title">${item.title}</span>
          <div class="history-meta">
            <span><i data-lucide="calendar"></i> ${dateStr}</span>
            <span><i data-lucide="code"></i> ${item.language.toUpperCase()}</span>
          </div>
        </div>
        <div class="history-complexities">
          <span class="card-tag time">Time: ${item.complexity.time}</span>
          <span class="card-tag space">Space: ${item.complexity.space}</span>
        </div>
      </div>
    `;
  }).join('');
  
  lucide.createIcons();
}

function openHistoryDetails(id) {
  const item = savedHistory.find(h => h.id === id);
  if (!item) return;
  
  const modal = document.getElementById('history-modal');
  document.getElementById('history-modal-title').textContent = item.title;
  document.getElementById('history-modal-time').textContent = item.complexity.time;
  document.getElementById('history-modal-space').textContent = item.complexity.space;
  document.getElementById('history-modal-reasoning').textContent = item.complexity.reasoning;

  // Render steps in history modal
  const stepper = document.getElementById('history-modal-stepper');
  if (stepper) {
    if (item.complexity.steps && item.complexity.steps.length > 0) {
      stepper.innerHTML = item.complexity.steps.map(step => `
        <div class="step-card">
          <div class="step-number-circle">${step.num}</div>
          <div class="step-title">${step.title}</div>
          <div class="step-desc">${formatDescriptionCode(step.desc)}</div>
        </div>
      `).join('');
    } else {
      stepper.innerHTML = '<p class="reasoning-text">No step-by-step calculations saved for this record.</p>';
    }
  }
  
  const codeBlock = document.getElementById('history-modal-code');
  codeBlock.textContent = item.code;
  codeBlock.className = `language-${item.language}`;
  
  modal.style.display = 'flex';
  Prism.highlightAll();
  
  // Setup delete individual trigger
  document.getElementById('history-modal-delete').onclick = () => deleteHistoryRecord(id);
  document.getElementById('history-modal-close').onclick = closeHistoryModal;
  document.getElementById('history-modal-close-btn').onclick = closeHistoryModal;
}

function closeHistoryModal() {
  document.getElementById('history-modal').style.display = 'none';
}

async function deleteHistoryRecord(id) {
  if (!confirm('Are you sure you want to delete this analysis record?')) return;
  try {
    const response = await fetch(`/api/history/${id}`, { method: 'DELETE' });
    if (response.ok) {
      showToast('Record deleted.');
      closeHistoryModal();
      loadHistory();
    }
  } catch (e) {
    showToast('Failed to delete record.', 'error');
  }
}

async function clearAllHistory() {
  if (!confirm('Are you sure you want to permanently clear all saved analysis history?')) return;
  try {
    const response = await fetch('/api/history', { method: 'DELETE' });
    if (response.ok) {
      showToast('History cleared.');
      loadHistory();
    }
  } catch (e) {
    showToast('Failed to clear history.', 'error');
  }
}

// Markdown and Code formatting helper for derivation descriptions
function formatDescriptionCode(text) {
  if (!text) return '';
  // Replace double asterisks with bold tags
  let formatted = text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  // Replace backticks with inline code blocks
  formatted = formatted.replace(/`(.*?)`/g, '<code>$1</code>');
  return formatted;
}
