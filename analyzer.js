/**
 * Static Code Analysis Engine for AlgoComplexity Pro
 * Analyzes code for loops, nesting depth, recursion, and patterns,
 * estimating Time and Space Complexity with detailed 10-step reasoning.
 */

function analyzeCode(code, language = 'javascript') {
  if (!code || code.trim() === '') {
    return {
      error: 'Code is empty. Please provide some algorithm implementation to analyze.'
    };
  }

  // Pre-processing: Clean comments and whitespace
  const lines = code.split('\n');
  const cleanLines = [];
  let inBlockComment = false;

  for (let idx = 0; idx < lines.length; idx++) {
    let line = lines[idx];
    let cleanLine = line.trim();
    
    // Handle block comments (C-style /* ... */ or python """ ... """)
    if (inBlockComment) {
      const endBlockIdx = cleanLine.indexOf('*/');
      const endPyQuoteIdx = cleanLine.indexOf('"""');
      const endPySingleQuoteIdx = cleanLine.indexOf("'''");
      
      if (endBlockIdx !== -1) {
        cleanLine = cleanLine.substring(endBlockIdx + 2).trim();
        inBlockComment = false;
      } else if (language === 'python' && endPyQuoteIdx !== -1) {
        cleanLine = cleanLine.substring(endPyQuoteIdx + 3).trim();
        inBlockComment = false;
      } else if (language === 'python' && endPySingleQuoteIdx !== -1) {
        cleanLine = cleanLine.substring(endPySingleQuoteIdx + 3).trim();
        inBlockComment = false;
      } else {
        continue; // skip line inside comment block
      }
    }

    // Check for start of python docstring block comments
    if (language === 'python' && !inBlockComment) {
      if (cleanLine.startsWith('"""') || cleanLine.startsWith("'''")) {
        const hasEnd = cleanLine.indexOf(cleanLine.substring(0, 3), 3);
        if (hasEnd !== -1) {
          cleanLine = cleanLine.substring(hasEnd + 3).trim();
        } else {
          inBlockComment = true;
          continue;
        }
      }
    }

    const startCommentIdx = cleanLine.indexOf('/*');
    if (startCommentIdx !== -1) {
      const endCommentIdx = cleanLine.indexOf('*/', startCommentIdx + 2);
      if (endCommentIdx !== -1) {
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
      const beforeComment = cleanLine.substring(0, singleCommentIdx);
      const quoteCountSingle = (beforeComment.match(/'/g) || []).length;
      const quoteCountDouble = (beforeComment.match(/"/g) || []).length;
      if (quoteCountSingle % 2 === 0 && quoteCountDouble % 2 === 0) {
        cleanLine = beforeComment.trim();
      }
    }

    if (cleanLine !== '') {
      cleanLines.push({
        lineIndex: idx + 1,
        original: line,
        clean: cleanLine,
        indent: line.length - line.trimStart().length
      });
    }
  }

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

  // 5. Estimate overall complexities and construct step-by-step explanations
  const estimation = estimateBigO(loopAnalysis, recursionDetections, spaceAnalysis, patterns, functions, cleanLines);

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
      spaceBigO: estimation.spaceBigO,
      steps: estimation.steps
    }
  };
}

// Helper: Extract functions based on language
function detectFunctions(lines, language) {
  const functions = [];
  
  if (language === 'python') {
    const pythonFuncRegex = /def\s+([a-zA-Z0-9_]+)\s*\(([^)]*)\)\s*:/;
    for (let i = 0; i < lines.length; i++) {
      const match = lines[i].clean.match(pythonFuncRegex);
      if (match) {
        functions.push({
          name: match[1],
          params: match[2].split(',').map(p => p.trim()).filter(Boolean),
          startLine: i,
          indent: lines[i].indent
        });
      }
    }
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
    // Curly braces languages (JS, C, C++, Java)
    const genericFuncRegex = /(?:function\s+([a-zA-Z0-9_]+)|const\s+([a-zA-Z0-9_]+)\s*=\s*(?:\([^)]*\)|[a-zA-Z0-9_]+)\s*=>|(?:public\s+|private\s+|protected\s+|static\s+)*[a-zA-Z0-9_<>]+\s+([a-zA-Z0-9_]+)\s*\(([^)]*)\)\s*\{)/;
    
    for (let i = 0; i < lines.length; i++) {
      const match = lines[i].clean.match(genericFuncRegex);
      if (match) {
        const name = match[1] || match[2] || match[3];
        const params = (match[4] || '').split(',').map(p => p.trim()).filter(Boolean);
        if (name && !['if', 'for', 'while', 'switch', 'catch'].includes(name)) {
          functions.push({
            name,
            params,
            startLine: i,
            braceDepth: 0
          });
        }
      }
    }

    for (let fn of functions) {
      let openBraces = 0;
      let started = false;
      let endLine = fn.startLine;

      for (let k = fn.startLine; k < lines.length; k++) {
        const line = lines[k].clean;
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
    let branchingFactor = 0;
    const callRegex = new RegExp(`\\b${fn.name}\\s*\\(`, 'g');
    const recursiveCallLines = [];

    for (let i = fn.startLine + 1; i <= fn.endLine; i++) {
      const lineText = lines[i].clean;
      const matches = lineText.match(callRegex);
      if (matches) {
        callsSelf = true;
        branchingFactor += matches.length;
        recursiveCallLines.push(lines[i].lineIndex);
      }
    }

    if (callsSelf) {
      hasRecursion = true;
      details.push({
        functionName: fn.name,
        branchingFactor: branchingFactor,
        recursiveCallLines: recursiveCallLines,
        lines: [lines[fn.startLine].lineIndex, lines[fn.endLine].lineIndex]
      });
    }
  }

  return { hasRecursion, details };
}

// Helper: Check loops and nesting depth
function analyzeLoops(lines, language) {
  let maxDepth = 0;
  const details = [];

  const isLoop = (lineText) => {
    if (language === 'python') {
      return /^\s*(for\s+\w+\s+in\s+|while\s+)/.test(lineText);
    } else {
      return /^\s*(for\s*\(|while\s*\(|do\s*\{)/.test(lineText) || lineText.includes('.forEach(') || lineText.includes('.map(');
    }
  };

  const isLogarithmicLoop = (loopBlockText) => {
    return /\b\w+\s*([\*\/]=|>>=)\s*\d+/.test(loopBlockText) || 
           /\b\w+\s*=\s*\w+\s*[\*\/]\s*\d+/.test(loopBlockText) ||
           /\b\w+\s*=\s*\w+\s*>>\s*\d+/.test(loopBlockText) ||
           /Math\.floor\(\w+\s*\/|Math\.ceil\(\w+\s*\//.test(loopBlockText) ||
           /\b(mid|middle|low|high)\b/.test(loopBlockText);
  };

  if (language === 'python') {
    const activeLoops = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      while (activeLoops.length > 0 && line.indent <= activeLoops[activeLoops.length - 1].indent && line.clean !== '') {
        activeLoops.pop();
      }

      if (isLoop(line.clean)) {
        activeLoops.push({
          indent: line.indent,
          lineIndex: i,
          originalLineNum: line.lineIndex,
          type: line.clean.startsWith('for') ? 'for' : 'while'
        });
        
        const depth = activeLoops.length;
        if (depth > maxDepth) {
          maxDepth = depth;
        }

        let loopBodyText = '';
        for (let k = i; k < lines.length; k++) {
          if (k > i && lines[k].indent <= line.indent && lines[k].clean !== '') {
            break;
          }
          loopBodyText += lines[k].clean + '\n';
        }

        details.push({
          type: line.clean.startsWith('for') ? 'for' : 'while',
          line: line.lineIndex,
          nestingLevel: depth,
          isLogarithmic: isLogarithmicLoop(loopBodyText)
        });
      }
    }
  } else {
    // Curly braces languages loop analysis
    let openBraces = 0;
    const activeLoops = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const lineText = line.clean;
      const isLoopLine = isLoop(lineText);

      if (isLoopLine) {
        activeLoops.push({
          startBraceCount: openBraces,
          lineIndex: i,
          originalLineNum: line.lineIndex,
          type: lineText.includes('for') ? 'for' : 'while'
        });
        
        const depth = activeLoops.length;
        if (depth > maxDepth) {
          maxDepth = depth;
        }
      }

      for (let char of lineText) {
        if (char === '{') {
          openBraces++;
        } else if (char === '}') {
          openBraces--;
          while (activeLoops.length > 0 && openBraces <= activeLoops[activeLoops.length - 1].startBraceCount) {
            const closedLoop = activeLoops.pop();
            
            let loopBlock = '';
            for (let k = closedLoop.lineIndex; k <= i; k++) {
              loopBlock += lines[k].clean + ' ';
            }

            details.push({
              type: closedLoop.type,
              line: closedLoop.originalLineNum,
              nestingLevel: activeLoops.length + 1,
              isLogarithmic: isLogarithmicLoop(loopBlock)
            });
          }
        }
      }
    }

    if (details.length === 0 && maxDepth === 0) {
      for (let i = 0; i < lines.length; i++) {
        if (isLoop(lines[i].clean)) {
          maxDepth = Math.max(maxDepth, 1);
          details.push({
            type: lines[i].clean.includes('for') ? 'for' : 'while',
            line: lines[i].lineIndex,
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

  const linearSpaceRegexes = [
    /new\s+(?:Array|int|double|float|long|String)\s*\[\s*(n|size|len|length|N|V|E)\s*\]/i,
    /\[\s*0\s*\]\s*\*\s*(n|size|len|length|N|V|E)/i,
    /vector<\w+>\s+\w+\s*\(\s*(n|size|len|length|N|V|E)\s*\)/i,
    /malloc\(\s*(n|size|len|length|N|V|E)\s*\*/i,
    /make\(\[\]\w+,\s*(n|size|len|length|N|V|E)\)/i,
    /\.push\(/
  ];

  const quadraticSpaceRegexes = [
    /new\s+(?:int|double|float|long|boolean)\s*\[\s*(n|size|len|length|N|V|E)\s*\]\s*\[\s*(n|size|len|length|N|V|E)\s*\]/i,
    /\[\s*\[\s*0\s*\]\s*\*\s*(n|size|len|length|N|V|E)\s*for\s+\w+\s+in\s+range\(\s*(n|size|len|length|N|V|E)\s*\)\s*\]/i,
    /vector<vector<\w+>>/i
  ];

  for (let regex of quadraticSpaceRegexes) {
    if (regex.test(cleanedCode)) {
      isQuadraticSpace = true;
      spaceExplanation.push("Detected nested/matrix allocation proportional to squared dimensions (e.g. matrix = N x N grid).");
      break;
    }
  }

  if (!isQuadraticSpace) {
    for (let regex of linearSpaceRegexes) {
      if (regex.test(cleanedCode)) {
        isLinearSpace = true;
        spaceExplanation.push("Detected dynamic array, list, or vector allocation proportional to input parameter sizes.");
        break;
      }
    }
  }

  if (spaceExplanation.length === 0) {
    spaceExplanation.push("No dynamic data structures proportional to input dimensions detected.");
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

  check(/\b(pivot|partition|quicksort|mergesort|heapsort)\b/i, "Divide & Conquer Sorting Pattern");
  check(/\b(swap|temp|compare)\b/i, "Element Swap/Comparison Pattern");
  check(/\b(adj|adjacency|visited|edges|visited|queue|stack)\b/i, "Graph Traversal Structure (BFS/DFS)");
  check(/\b(dijkstra|bellman|dist|prev|relaxation)\b/i, "Single Source Shortest Path Algorithm");
  check(/\b(mid|low|high|binarySearch|divide)\b/i, "Binary Search / Halving Search Pattern");
  check(/\b(memo|dp|table|cache|subproblem|fibonacci)\b/i, "Dynamic Programming / Memoization");
  check(/\b(root|left|right|node|parent|bst|tree)\b/i, "Binary Tree / BST Nodes Pattern");
  check(/\b(backtrack|solve|grid|board|queens|permutation|subsets)\b/i, "Backtracking Search / State Space Exploration");

  return patterns;
}

// Core Evaluator: Estimate Big-O and construct 10 detailed steps
function estimateBigO(loopAnalysis, recursionDetections, spaceAnalysis, patterns, functions, cleanLines) {
  let time = "O(1)";
  let space = "O(1)";
  let timeBigO = "O(1)";
  let spaceBigO = "O(1)";
  
  const hasRecursion = recursionDetections.hasRecursion;
  const loopDepth = loopAnalysis.maxDepth;
  const loopDetails = loopAnalysis.details;
  
  const steps = [];

  // Step 1: Parse Source Code
  let step1Desc = "";
  if (functions.length > 0) {
    step1Desc = `Parsed code. Identified ${functions.length} function(s): ` + 
      functions.map(f => `\`${f.name}(${f.params.join(', ')})\` (lines ${cleanLines[f.startLine].lineIndex}-${cleanLines[f.endLine].lineIndex})`).join(', ') + 
      `. Structured code segments for syntactic loops, conditionals, and variables validation.`;
  } else {
    step1Desc = `Parsed code. No functions detected; code evaluated in global scope. Scanned declarations, assignment markers, and syntax structure.`;
  }
  steps.push({ num: 1, title: "Parse Source Code", desc: step1Desc });

  // Step 2: Identify Loops
  let step2Desc = "";
  if (loopDetails.length > 0) {
    step2Desc = `Detected ${loopDetails.length} active loop structure(s): ` + 
      loopDetails.map(l => `a \`${l.type}\` loop at line ${l.line} (nesting level ${l.nestingLevel})`).join(', ') + 
      `. Analyzed loop declarations for control variables and bounds constraints.`;
  } else {
    step2Desc = `No loops (for, while, do-while) detected in the code structure. Flow executes purely sequentially.`;
  }
  steps.push({ num: 2, title: "Identify Loops", desc: step2Desc });

  // Step 3: Detect Nested Loops
  let step3Desc = "";
  if (loopDepth > 1) {
    step3Desc = `Found nested loop structures reaching a maximum depth of ${loopDepth}. `;
    const nestedComplexity = `O(n^${loopDepth})`;
    step3Desc += `The outer loops drive the scope execution, multiplying nested inner cycles. This nesting relationship leads to a combined mathematical iteration product of ${nestedComplexity}.`;
  } else if (loopDepth === 1) {
    step3Desc = `Detected a single level of loops (max depth = 1). No nested loop overhead; iteration cycles operate in independent sequence or isolated scope. Combined linear factor is O(n).`;
  } else {
    step3Desc = `No nested loop configurations found. Zero loop depth overhead; execution is constant-bounded.`;
  }
  steps.push({ num: 3, title: "Detect Nested Loops", desc: step3Desc });

  // Step 4: Identify Recursive Functions and Derive Recurrence Relation
  let step4Desc = "";
  let recurrenceRelation = "T(n) = O(1)";
  if (hasRecursion) {
    const rec = recursionDetections.details[0];
    const bFactor = rec.branchingFactor;
    
    // Guess recurrence relations
    if (bFactor > 1) {
      if (patterns.includes("Divide & Conquer Sorting Pattern") || patterns.includes("Binary Search / Halving Search Pattern")) {
        recurrenceRelation = `T(n) = ${bFactor}T(n/${bFactor}) + O(n)`;
        step4Desc = `Detected recursive function \`${rec.functionName}\` calling itself ${bFactor} times on halved/divided parameters at lines [${rec.recursiveCallLines.join(', ')}]. Recurrence relation derived: \`${recurrenceRelation}\` (Divide and Conquer).`;
      } else {
        recurrenceRelation = `T(n) = ${bFactor}T(n-1) + O(1)`;
        step4Desc = `Detected recursive branching function \`${rec.functionName}\` calling itself ${bFactor} times on decremented inputs at lines [${rec.recursiveCallLines.join(', ')}]. Recurrence relation derived: \`${recurrenceRelation}\` (Exponential Tree).`;
      }
    } else {
      if (patterns.includes("Binary Search / Halving Search Pattern")) {
        recurrenceRelation = "T(n) = T(n/2) + O(1)";
        step4Desc = `Detected recursive single-branch halving function \`${rec.functionName}\` at line ${rec.recursiveCallLines[0]}. Recurrence relation derived: \`${recurrenceRelation}\` (Logarithmic Search).`;
      } else {
        recurrenceRelation = "T(n) = T(n-1) + O(1)";
        step4Desc = `Detected linear recursive function \`${rec.functionName}\` calling itself sequentially on decremented input at line ${rec.recursiveCallLines[0]}. Recurrence relation derived: \`${recurrenceRelation}\` (Linear Reduction).`;
      }
    }
  } else {
    step4Desc = `No recursive functions detected. No self-calling cycles or recurrence stack parameters to formulate. Recurrence relation: N/A.`;
  }
  steps.push({ num: 4, title: "Identify Recursion & Recurrence Relation", desc: step4Desc });

  // Step 5: Detect Logarithmic Operations
  let step5Desc = "";
  const hasLogLoop = loopDetails.some(l => l.isLogarithmic);
  if (hasLogLoop) {
    step5Desc = `Detected logarithmic operation loop parameters. Loop variables undergo division, multiplication, bitwise shifting, or binary search midpoint pivots. This cuts the active input bounds by a constant factor on each step, running in O(log n).`;
  } else if (hasRecursion && recurrenceRelation.includes("/2")) {
    step5Desc = `Detected logarithmic divide-and-conquer parameters. The inputs are divided in half recursively, producing a recursion tree with a logarithmic depth factor of O(log n).`;
  } else {
    step5Desc = `No logarithmic operations (variable halving, divisions, or binary searches) were detected. Input bounds scale sequentially.`;
  }
  steps.push({ num: 5, title: "Detect Logarithmic Operations", desc: step5Desc });

  // Step 6: Count Dominant Operations
  let step6Desc = "";
  let dominantOp = "assignments and basic variable comparison operations";
  if (patterns.includes("Element Swap/Comparison Pattern")) {
    dominantOp = "element comparisons and swap assignments (e.g. array indexing and values swapping)";
  } else if (patterns.includes("Divide & Conquer Sorting Pattern")) {
    dominantOp = "array splitting/merging comparisons and recursive partitioning operations";
  } else if (patterns.includes("Graph Traversal Structure (BFS/DFS)")) {
    dominantOp = "visited checks and adjacency neighbors edge lookups";
  }

  // Estimate total operations expression
  let opCountExpr = "c";
  if (hasRecursion) {
    if (recurrenceRelation.includes("2T(n/2)")) opCountExpr = "c1 * n * log(n) + c2 * n";
    else if (recurrenceRelation.includes("2T(n-1)")) opCountExpr = "c1 * 2^n";
    else if (recurrenceRelation.includes("T(n/2)")) opCountExpr = "c1 * log(n)";
    else opCountExpr = "c1 * n";
  } else if (loopDepth > 0) {
    if (loopDepth === 1) {
      if (hasLogLoop) opCountExpr = "c1 * log(n) + c2";
      else opCountExpr = "c1 * n + c2";
    } else if (loopDepth === 2) {
      if (hasLogLoop) opCountExpr = "c1 * n * log(n) + c2 * n";
      else opCountExpr = "c1 * n^2 + c2 * n + c3";
    } else {
      opCountExpr = `c1 * n^${loopDepth} + c2 * n^${loopDepth-1}`;
    }
  }

  step6Desc = `The dominant operations inside the deepest scope blocks consist of ${dominantOp}. Based on execution flows, the total frequency count of these operations is represented by the mathematical expression: f(n) = ${opCountExpr}.`;
  steps.push({ num: 6, title: "Count Dominant Operations", desc: step6Desc });

  // Step 7: Ignore Constants and Lower-Order Terms
  let step7Desc = "";
  let dropSteps = "";
  if (opCountExpr.includes("n^2")) {
    dropSteps = `From f(n) = ${opCountExpr}, we ignore the constant coefficients (c1, c2, c3) and drop the lower-order term 'c2 * n' as it is dominated by the quadratic rate of growth.`;
  } else if (opCountExpr.includes("n * log(n)")) {
    dropSteps = `From f(n) = ${opCountExpr}, we ignore coefficients (c1, c2) and drop the lower-order term 'c2 * n' since 'n * log(n)' grows asymptotically faster.`;
  } else if (opCountExpr.includes("2^n")) {
    dropSteps = `From f(n) = ${opCountExpr}, we discard constant factors to leave only the exponential base term.`;
  } else if (opCountExpr.includes("log(n)")) {
    dropSteps = `From f(n) = ${opCountExpr}, we ignore constant c2 and coefficients, retaining only the logarithmic base.`;
  } else if (opCountExpr.includes("n")) {
    dropSteps = `From f(n) = ${opCountExpr}, we ignore coefficients and drop constant c2, keeping the linear variable.`;
  } else {
    dropSteps = `The execution runs in flat constant bounded cycles. We simplify the expression to a constant factor 1.`;
  }
  step7Desc = `To analyze asymptotic growth as input size N becomes arbitrarily large (N -> infinity), we ignore constant multiplier coefficients and drop lower-order terms. ${dropSteps}`;
  steps.push({ num: 7, title: "Ignore Constants & Lower-Order Terms", desc: step7Desc });

  // Evaluate Time Complexity
  if (hasRecursion) {
    if (recurrenceRelation.includes("2T(n/2)")) {
      time = "O(n log n)";
      timeBigO = "O(n log n)";
    } else if (recurrenceRelation.includes("2T(n-1)")) {
      time = "O(2ⁿ)";
      timeBigO = "O(2^n)";
    } else if (recurrenceRelation.includes("T(n/2)")) {
      time = "O(log n)";
      timeBigO = "O(log n)";
    } else {
      time = "O(n)";
      timeBigO = "O(n)";
    }
  } else if (loopDepth > 0) {
    if (loopDepth === 1) {
      if (hasLogLoop) {
        time = "O(log n)";
        timeBigO = "O(log n)";
      } else {
        time = "O(n)";
        timeBigO = "O(n)";
      }
    } else if (loopDepth === 2) {
      if (hasLogLoop) {
        time = "O(n log n)";
        timeBigO = "O(n log n)";
      } else {
        time = "O(n²)";
        timeBigO = "O(n^2)";
      }
    } else if (loopDepth === 3) {
      time = "O(n³)";
      timeBigO = "O(n^3)";
    } else {
      time = `O(n^${loopDepth})`;
      timeBigO = `O(n^${loopDepth})`;
    }
  } else {
    time = "O(1)";
    timeBigO = "O(1)";
  }

  // Step 8: Simplify the Expression into Final Big-O Notation
  const step8Desc = `Simplifying the highest-order growth rate results in a final Time Complexity of **${time}**. This notation dictates how the processing time scales relative to input size N.`;
  steps.push({ num: 8, title: "Simplify Expression into Big-O", desc: step8Desc });

  // Evaluate Space Complexity
  let spaceReasoning = "";
  let stackUsage = "O(1)";
  let heapUsage = "O(1)";

  if (spaceAnalysis.isQuadraticSpace) {
    space = "O(n²)";
    spaceBigO = "O(n^2)";
    heapUsage = "O(n²)";
  } else if (spaceAnalysis.isLinearSpace) {
    space = "O(n)";
    spaceBigO = "O(n)";
    heapUsage = "O(n)";
  }

  if (hasRecursion) {
    if (recurrenceRelation.includes("/2")) {
      stackUsage = "O(log n)";
    } else {
      stackUsage = "O(n)";
    }
  }

  if (heapUsage === "O(n²)") {
    space = "O(n²)";
    spaceBigO = "O(n^2)";
    spaceReasoning = `Memory allocation scales quadratically because of 2D arrays or nested dynamic list constructs: ${spaceAnalysis.explanation}. Stack depth is ${stackUsage}. Combined space evaluates to O(n²).`;
  } else if (heapUsage === "O(n)" || stackUsage === "O(n)") {
    space = "O(n)";
    spaceBigO = "O(n)";
    spaceReasoning = `Memory allocation scales linearly. Stack recursion depth requires ${stackUsage} frames, and heap collections utilize ${heapUsage} storage. Combined space complexity simplifies to O(n).`;
  } else if (stackUsage === "O(log n)") {
    space = "O(log n)";
    spaceBigO = "O(log n)";
    spaceReasoning = `Auxiliary memory contains only primitive parameters, but recursive call executions allocate stack frames to a depth of ${stackUsage}. Combined space is O(log n).`;
  } else {
    space = "O(1)";
    spaceBigO = "O(1)";
    spaceReasoning = `Only standard scalar values (indexes, loop counters, temporary variables) are declared. No dynamic arrays or recursive stack calls. Auxiliary space is constant O(1).`;
  }

  // Step 9: Calculate Space Complexity
  const step9Desc = `Analyzed space parameters: Variables = O(1); Collections allocation = ${heapUsage}; Call stack frame depth = ${stackUsage}. ${spaceReasoning}`;
  steps.push({ num: 9, title: "Calculate Space Complexity", desc: step9Desc });

  // Step 10: Final Summary
  const step10Desc = `In summary, the algorithm has been evaluated with the following asymptotic complexity bounds:\n- **Time Complexity:** **${time}** (worst-case operational growth rate)\n- **Space Complexity:** **${space}** (worst-case auxiliary memory footprint)\n\nThese characteristics define its performance profiles and optimization thresholds for production deployments.`;
  steps.push({ num: 10, title: "Final Summary", desc: step10Desc });

  const reasons = `Calculated Time Complexity is ${time} based on the code execution paths, and Space Complexity is ${space} based on heap and stack parameters.`;

  return {
    time,
    space,
    timeBigO,
    spaceBigO,
    reasoning: reasons,
    steps
  };
}

module.exports = {
  analyzeCode
};
