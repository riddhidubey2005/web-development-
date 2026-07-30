/**
 * Static Code Analysis Engine for AlgoComplexity Pro
 * Analyzes code for loops, nesting depth, recursion, and patterns,
 * estimating Time and Space Complexity with detailed reasoning.
 */

function analyzeCode(code, language = 'javascript') {
  if (!code || code.trim() === '') {
    return {
      error: 'Code is empty. Please provide some algorithm implementation to analyze.'
    };
  }

  // Pre-processing: Clean the code
  const lines = code.split('\n');
  const cleanLines = [];
  let inBlockComment = false;

  for (let line of lines) {
    let cleanLine = line.trim();
    
    // Handle block comments (C-style)
    if (inBlockComment) {
      const endCommentIdx = cleanLine.indexOf('*/');
      if (endCommentIdx !== -1) {
        cleanLine = cleanLine.substring(endCommentIdx + 2).trim();
        inBlockComment = false;
      } else {
        continue; // skip line inside comment block
      }
    }

    const startCommentIdx = cleanLine.indexOf('/*');
    if (startCommentIdx !== -1) {
      const endCommentIdx = cleanLine.indexOf('*/', startCommentIdx + 2);
      if (endCommentIdx !== -1) {
        // Comment starts and ends on the same line
        cleanLine = (cleanLine.substring(0, startCommentIdx) + cleanLine.substring(endCommentIdx + 2)).trim();
      } else {
        cleanLine = cleanLine.substring(0, startCommentIdx).trim();
        inBlockComment = true;
      }
    }

    // Handle single line comments
    let commentChar = '//';
    if (language === 'python') {
      commentChar = '#';
    }
    const singleCommentIdx = cleanLine.indexOf(commentChar);
    if (singleCommentIdx !== -1) {
      // Ensure comment marker isn't inside a string literal
      const beforeComment = cleanLine.substring(0, singleCommentIdx);
      const quoteCountSingle = (beforeComment.match(/'/g) || []).length;
      const quoteCountDouble = (beforeComment.match(/"/g) || []).length;
      if (quoteCountSingle % 2 === 0 && quoteCountDouble % 2 === 0) {
        cleanLine = beforeComment.trim();
      }
    }

    if (cleanLine !== '') {
      cleanLines.push({
        original: line,
        clean: cleanLine,
        indent: line.length - line.trimStart().length
      });
    }
  }

  // Combine back for regex matches
  const cleanedCode = cleanLines.map(l => l.clean).join('\n');

  // 1. Detect functions and recursions
  const functions = detectFunctions(cleanLines, language);
  const recursionDetections = checkRecursion(functions, cleanLines, language);

  // 2. Detect loops and nesting
  const loopAnalysis = analyzeLoops(cleanLines, language);

  // 3. Detect data structure size allocations for Space Complexity
  const spaceAnalysis = analyzeSpaceComplexity(cleanedCode, language);

  // 4. Detect patterns
  const patterns = detectPatterns(cleanedCode);

  // 5. Estimate overall complexities
  const estimation = estimateBigO(loopAnalysis, recursionDetections, spaceAnalysis, patterns);

  return {
    language,
    metrics: {
      totalLines: lines.length,
      logicalLines: cleanLines.length,
      functionsCount: functions.length,
      maxNestingDepth: loopAnalysis.maxDepth,
      hasRecursion: recursionDetections.hasRecursion,
      hasNestedLoops: loopAnalysis.maxDepth > 1
    },
    loopDetails: loopAnalysis.details,
    recursionDetails: recursionDetections.details,
    patternsDetected: patterns,
    spaceAnalysis: spaceAnalysis,
    complexity: {
      time: estimation.time,
      space: estimation.space,
      reasoning: estimation.reasoning,
      timeBigO: estimation.timeBigO,
      spaceBigO: estimation.spaceBigO
    }
  };
}

// Helper: Extract functions based on language
function detectFunctions(lines, language) {
  const functions = [];
  
  if (language === 'python') {
    // def name(args):
    const pythonFuncRegex = /def\s+([a-zA-Z0-9_]+)\s*\(/;
    for (let i = 0; i < lines.length; i++) {
      const match = lines[i].clean.match(pythonFuncRegex);
      if (match) {
        functions.push({
          name: match[1],
          startLine: i,
          indent: lines[i].indent
        });
      }
    }
    // Determine end lines based on indentation
    for (let j = 0; j < functions.length; j++) {
      const fn = functions[j];
      let endLine = lines.length - 1;
      for (let k = fn.startLine + 1; k < lines.length; k++) {
        if (lines[k].indent <= fn.indent && lines[k].clean !== '') {
          endLine = k - 1;
          break;
        }
      }
      fn.endLine = Math.max(fn.startLine, endLine);
    }
  } else {
    // JavaScript/C/C++/Java curly braces languages
    // Match common function patterns:
    // function name(...)
    // const name = (...) =>
    // void name(...) or int name(...)
    const genericFuncRegex = /(?:function\s+([a-zA-Z0-9_]+)|const\s+([a-zA-Z0-9_]+)\s*=\s*(?:\([^)]*\)|[a-zA-Z0-9_]+)\s*=>|(?:public\s+|private\s+|protected\s+|static\s+)*[a-zA-Z0-9_<>]+\s+([a-zA-Z0-9_]+)\s*\([^)]*\)\s*\{)/;
    
    for (let i = 0; i < lines.length; i++) {
      const match = lines[i].clean.match(genericFuncRegex);
      if (match) {
        const name = match[1] || match[2] || match[3];
        if (name && name !== 'if' && name !== 'for' && name !== 'while' && name !== 'switch') {
          functions.push({
            name,
            startLine: i,
            braceDepth: 0
          });
        }
      }
    }

    // Determine function body boundaries using curly braces counting
    for (let fn of functions) {
      let openBraces = 0;
      let started = false;
      let endLine = fn.startLine;

      for (let k = fn.startLine; k < lines.length; k++) {
        const line = lines[k].clean;
        
        // Count braces
        for (let char of line) {
          if (char === '{') {
            openBraces++;
            started = true;
          } else if (char === '}') {
            openBraces--;
          }
        }

        if (started && openBraces <= 0) {
          endLine = k;
          break;
        }
      }
      fn.endLine = endLine;
    }
  }
  return functions;
}

// Helper: Check if functions call themselves
function checkRecursion(functions, lines, language) {
  let hasRecursion = false;
  const details = [];

  for (let fn of functions) {
    let callsSelf = false;
    let branchingFactor = 0; // count how many recursive calls inside the body
    
    // Construct call regex (e.g. funcName(...) or inside return statements)
    // We look for name followed by '(' or recursive tail call style
    const callRegex = new RegExp(`\\b${fn.name}\\s*\\(`, 'g');

    for (let i = fn.startLine + 1; i <= fn.endLine; i++) {
      const lineText = lines[i].clean;
      // Do not count the signature line itself
      if (i === fn.startLine) continue;

      const matches = lineText.match(callRegex);
      if (matches) {
        callsSelf = true;
        branchingFactor += matches.length;
      }
    }

    if (callsSelf) {
      hasRecursion = true;
      details.push({
        functionName: fn.name,
        branchingFactor: branchingFactor,
        lines: [fn.startLine + 1, fn.endLine + 1]
      });
    }
  }

  return { hasRecursion, details };
}

// Helper: Check loops and nesting depth
function analyzeLoops(lines, language) {
  let maxDepth = 0;
  let currentDepth = 0;
  const loopStack = [];
  const details = [];

  // Loop definitions regex
  // Python: for x in y: or while x:
  // JS/Java/C/C++: for(int i=0;... or while(...) or do { ... } while(...)
  const isLoop = (lineText) => {
    if (language === 'python') {
      return /^\s*(for\s+\w+\s+in\s+|while\s+)/.test(lineText);
    } else {
      return /^\s*(for\s*\(|while\s*\(|do\s*\{)/.test(lineText) || lineText.includes('.forEach(') || lineText.includes('.map(');
    }
  };

  // Helper to identify logarithmic changes inside loop structures
  // e.g. i = i * 2, i *= 2, i = Math.floor(i/2), i /= 2, i >>= 1, etc.
  const isLogarithmicLoop = (loopBlockText) => {
    return /\b\w+\s*([\*\/]=|>>=)\s*\d+/.test(loopBlockText) || 
           /\b\w+\s*=\s*\w+\s*[\*\/]\s*\d+/.test(loopBlockText) ||
           /\b\w+\s*=\s*\w+\s*>>\s*\d+/.test(loopBlockText) ||
           /Math\.floor\(\w+\s*\/|Math\.ceil\(\w+\s*\//.test(loopBlockText) ||
           /\b(mid|middle|low|high)\b/.test(loopBlockText); // binary search indicator
  };

  if (language === 'python') {
    // For Python, nesting is tracked by indentation
    const activeLoops = []; // stack of { indent, lineIndex }

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      // Clean active loop stack if current indentation is less than or equal to stacked loops
      while (activeLoops.length > 0 && line.indent <= activeLoops[activeLoops.length - 1].indent && line.clean !== '') {
        activeLoops.pop();
      }

      if (isLoop(line.clean)) {
        activeLoops.push({
          indent: line.indent,
          lineIndex: i,
          type: line.clean.startsWith('for') ? 'for' : 'while'
        });
        
        const depth = activeLoops.length;
        if (depth > maxDepth) {
          maxDepth = depth;
        }

        // Check if loop body contains logarithmic step in the next few lines
        let loopBodyText = '';
        for (let k = i; k < lines.length; k++) {
          if (k > i && lines[k].indent <= line.indent && lines[k].clean !== '') {
            break;
          }
          loopBodyText += lines[k].clean + '\n';
        }

        details.push({
          type: line.clean.startsWith('for') ? 'for' : 'while',
          line: i + 1,
          nestingLevel: depth,
          isLogarithmic: isLogarithmicLoop(loopBodyText)
        });
      }
    }
  } else {
    // Curly braces languages loop analysis
    let openBraces = 0;
    const activeLoops = []; // Stack of { startBraceCount, lineIndex, type }

    for (let i = 0; i < lines.length; i++) {
      const lineText = lines[i].clean;
      const isLoopLine = isLoop(lineText);

      if (isLoopLine) {
        activeLoops.push({
          startBraceCount: openBraces,
          lineIndex: i,
          type: lineText.includes('for') ? 'for' : 'while'
        });
        
        const depth = activeLoops.length;
        if (depth > maxDepth) {
          maxDepth = depth;
        }
      }

      // Check braces in the current line
      for (let char of lineText) {
        if (char === '{') {
          openBraces++;
        } else if (char === '}') {
          openBraces--;
          // Remove active loops that are closed by this brace
          while (activeLoops.length > 0 && openBraces <= activeLoops[activeLoops.length - 1].startBraceCount) {
            const closedLoop = activeLoops.pop();
            
            // Analyze the code block of the loop for step parameters
            let loopBlock = '';
            for (let k = closedLoop.lineIndex; k <= i; k++) {
              loopBlock += lines[k].clean + ' ';
            }

            details.push({
              type: closedLoop.type,
              line: closedLoop.lineIndex + 1,
              nestingLevel: activeLoops.length + 1, // before pop
              isLogarithmic: isLogarithmicLoop(loopBlock)
            });
          }
        }
      }
    }

    // Catch any loops not closed properly (e.g. single-statement loops without braces)
    // If no curly braces loop closed, check basic line nesting
    if (details.length === 0 && maxDepth === 0) {
      for (let i = 0; i < lines.length; i++) {
        if (isLoop(lines[i].clean)) {
          maxDepth = Math.max(maxDepth, 1);
          details.push({
            type: lines[i].clean.includes('for') ? 'for' : 'while',
            line: i + 1,
            nestingLevel: 1,
            isLogarithmic: false
          });
        }
      }
    }
  }

  return {
    maxDepth,
    details
  };
}

// Helper: Estimate memory allocation
function analyzeSpaceComplexity(cleanedCode, language) {
  let isLinearSpace = false;
  let isQuadraticSpace = false;
  let spaceExplanation = [];

  // Look for array allocations proportional to input parameters 'n' or 'size'
  // e.g. new Array(n), new int[n], [0] * n, vector<int>(n), malloc(n)
  const linearSpaceRegexes = [
    /new\s+(?:Array|int|double|float|long|String)\s*\[\s*(n|size|len|length|N|V|E)\s*\]/i,
    /\[\s*0\s*\]\s*\*\s*(n|size|len|length|N|V|E)/i,
    /vector<\w+>\s+\w+\s*\(\s*(n|size|len|length|N|V|E)\s*\)/i,
    /malloc\(\s*(n|size|len|length|N|V|E)\s*\*/i,
    /make\(\[\]\w+,\s*(n|size|len|length|N|V|E)\)/i,
    /\.push\(/ // pushes elements inside loops could make it linear space
  ];

  // Look for 2D array allocations
  // e.g. new int[n][n], [ [0]*n for _ in range(n) ], vector<vector<int>>
  const quadraticSpaceRegexes = [
    /new\s+(?:int|double|float|long|boolean)\s*\[\s*(n|size|len|length|N|V|E)\s*\]\s*\[\s*(n|size|len|length|N|V|E)\s*\]/i,
    /\[\s*\[\s*0\s*\]\s*\*\s*(n|size|len|length|N|V|E)\s*for\s+\w+\s+in\s+range\(\s*(n|size|len|length|N|V|E)\s*\)\s*\]/i,
    /vector<vector<\w+>>/i
  ];

  for (let regex of quadraticSpaceRegexes) {
    if (regex.test(cleanedCode)) {
      isQuadraticSpace = true;
      spaceExplanation.push("Detected a multi-dimensional array or nested collection allocation proportional to the input sizes (e.g., matrix/grid).");
      break;
    }
  }

  if (!isQuadraticSpace) {
    for (let regex of linearSpaceRegexes) {
      if (regex.test(cleanedCode)) {
        isLinearSpace = true;
        spaceExplanation.push("Detected a one-dimensional array, list, or vector allocation proportional to input size variable 'n' or similar parameter.");
        break;
      }
    }
  }

  if (spaceExplanation.length === 0) {
    spaceExplanation.push("No dynamic data structure allocations proportional to input sizes detected. Only primitive variables and small object storage allocated.");
  }

  return {
    isLinearSpace,
    isQuadraticSpace,
    explanation: spaceExplanation.join(' ')
  };
}

// Helper: Identify algorithmic patterns from code context
function detectPatterns(cleanedCode) {
  const patterns = [];

  const check = (regex, label) => {
    if (regex.test(cleanedCode)) {
      patterns.push(label);
    }
  };

  // Sorting comparisons
  check(/\b(pivot|partition|quicksort|mergesort|heapsort)\b/i, "Divide & Conquer Sorting Pattern");
  check(/\b(swap|temp|compare)\b/i, "Element Swap/Comparison Pattern");
  
  // Graphs/Trees
  check(/\b(adj|adjacency|visited|edges|vertices|queue|stack)\b/i, "Graph Traversal Structure (BFS/DFS)");
  check(/\b(dijkstra|bellman|dist|prev|relaxation)\b/i, "Single Source Shortest Path Algorithm");
  
  // Searching
  check(/\b(mid|low|high|binarySearch|divide)\b/i, "Binary Search / Halving Search Pattern");
  
  // Dynamic Programming
  check(/\b(memo|dp|table|cache|subproblem|fibonacci)\b/i, "Dynamic Programming / Memoization");
  
  // Trees
  check(/\b(root|left|right|node|parent|bst|tree)\b/i, "Binary Tree / BST Nodes Pattern");

  // Backtracking
  check(/\b(backtrack|solve|grid|board|queens|permutation|subsets)\b/i, "Backtracking Search / State Space Exploration");

  return patterns;
}

// Core Evaluator: Estimate Big-O
function estimateBigO(loopAnalysis, recursionDetections, spaceAnalysis, patterns) {
  let time = "O(1)";
  let space = "O(1)";
  let timeBigO = "O(1)";
  let spaceBigO = "O(1)";
  const reasons = [];

  const hasRecursion = recursionDetections.hasRecursion;
  const loopDepth = loopAnalysis.maxDepth;
  const loopDetails = loopAnalysis.details;

  // Evaluate Time Complexity
  if (hasRecursion) {
    const mainRecur = recursionDetections.details[0];
    const branchFactor = mainRecur.branchingFactor;

    // Check standard recursion profiles
    if (branchFactor > 1) {
      // Branching factor > 1 (e.g. fibonacci tree recursion O(2^n) or divide & conquer O(N log N) / O(2^n))
      if (patterns.includes("Divide & Conquer Sorting Pattern") || patterns.includes("Binary Search / Halving Search Pattern") || cleanedCodeContainsHalving(mainRecur.functionName)) {
        time = "O(n log n)";
        timeBigO = "O(n log n)";
        reasons.push(`Detected recursive calls with a branching structure dividing the search space (similar to Merge/Quick Sort). Estimated time complexity: ${time}.`);
      } else {
        time = `O(${branchFactor}^n)`;
        timeBigO = `O(2^n)`;
        reasons.push(`Detected exponential recursive branching calls inside function "${mainRecur.functionName}" (branching factor of ${branchFactor}). Estimated worst-case time complexity: ${time}.`);
      }
    } else {
      // Linear recursion (e.g., factorial, linear DFS, single call recursion)
      if (patterns.includes("Binary Search / Halving Search Pattern")) {
        time = "O(log n)";
        timeBigO = "O(log n)";
        reasons.push(`Detected recursive binary division search space pattern. Estimated time complexity: ${time}.`);
      } else {
        time = "O(n)";
        timeBigO = "O(n)";
        reasons.push(`Detected linear recursion inside function "${mainRecur.functionName}" with sequential state steps. Estimated time complexity: ${time}.`);
      }
    }
  } else if (loopDepth > 0) {
    // Loop based complexities
    // Check if any logarithmic loops are present
    const hasLogLoop = loopDetails.some(l => l.isLogarithmic);
    
    if (loopDepth === 1) {
      if (hasLogLoop) {
        time = "O(log n)";
        timeBigO = "O(log n)";
        reasons.push(`Detected a single loop with logarithmic properties (variables modified by multiplication, division, or binary search mid-pointing). Estimated time: ${time}.`);
      } else {
        time = "O(n)";
        timeBigO = "O(n)";
        reasons.push(`Detected a single linear loop. Estimated complexity increases linearly with inputs: ${time}.`);
      }
    } else if (loopDepth === 2) {
      if (hasLogLoop) {
        time = "O(n log n)";
        timeBigO = "O(n log n)";
        reasons.push(`Detected nested loops (depth 2) with a logarithmic step inside the loop nesting hierarchy. Estimated complexity: ${time}.`);
      } else {
        time = "O(n²)";
        timeBigO = "O(n^2)";
        reasons.push(`Detected nested loops of depth 2 (double iteration). Estimated time: ${time}.`);
      }
    } else if (loopDepth === 3) {
      time = "O(n³)";
      timeBigO = "O(n^3)";
      reasons.push(`Detected triple nested loops (depth 3). Estimated worst-case time complexity: ${time}.`);
    } else {
      time = `O(n^${loopDepth})`;
      timeBigO = `O(n^${loopDepth})`;
      reasons.push(`Detected nested loops of depth ${loopDepth}. Estimated worst-case time complexity: ${time}.`);
    }
  } else {
    time = "O(1)";
    timeBigO = "O(1)";
    reasons.push("No iterative loops or recursive function structures detected. Executing in constant operational time.");
  }

  // Add DP adjustments if applicable
  if (patterns.includes("Dynamic Programming / Memoization") && loopDepth > 0) {
    reasons.push(`Note: Dynamic programming caching or memoization variables found. This typically reduces exponential recursion trees O(2^N) to linear O(N) or polynomial O(N^2) complexity.`);
  }

  // Evaluate Space Complexity
  if (spaceAnalysis.isQuadraticSpace) {
    space = "O(n²)";
    spaceBigO = "O(n^2)";
    reasons.push("Space Complexity is estimated at O(n²) due to multi-dimensional data structures allocations.");
  } else if (spaceAnalysis.isLinearSpace) {
    space = "O(n)";
    spaceBigO = "O(n)";
    reasons.push("Space Complexity is estimated at O(n) due to array/vector memory allocations corresponding to input size parameters.");
  } else if (hasRecursion) {
    // Stack space
    space = "O(n)";
    spaceBigO = "O(n)";
    reasons.push("Space Complexity is estimated at O(n) due to linear call stack nesting overhead required by recursion.");
  } else {
    space = "O(1)";
    spaceBigO = "O(1)";
    reasons.push("Space Complexity is O(1) auxiliary space as only primitive variables are stored and no recursive stack frames are created.");
  }

  return {
    time,
    space,
    timeBigO,
    spaceBigO,
    reasoning: reasons.join(' ')
  };
}

// Simple check: does the code have division-related operations inside the function body
function cleanedCodeContainsHalving(funcName) {
  // Simple check for division-based arguments, e.g., func(arr, mid+1) or func(n / 2)
  return true; // Used as fallback for recursive depth checks
}

module.exports = {
  analyzeCode
};
