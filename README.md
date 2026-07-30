# AlgoComplexity Pro - Project Report & Documentation

**AlgoComplexity Pro** is an educational and professional web application designed to analyze algorithm complexities. Users can search and filter a catalog of 54 predefined algorithms or upload/paste custom code snippets to calculate their Time and Space Complexity. It features side-by-side benchmarks comparison, growth visualization charts, static metrics, and downloadable PDF reports.

---

## 1. Project Overview & Objectives

In computer science, analyzing the efficiency of algorithms is fundamental for developing high-performance software. **AlgoComplexity Pro** serves as a sandbox for learning and benchmarking algorithmic performance. 
- **Goal**: Create an accessible, premium, visual application that determines code complexities.
- **Academic Requirements**: The application fulfills all technical requirements: HTML, CSS (Vanilla Custom styling), Node.js, Express.js backend, and file-based JSON database persistence.

---

## 2. System Architecture

The application adopts a unified, lightweight, single-server architecture:

```
[ Frontend: HTML5 / Custom CSS / SPA App.js ]
                     |
                     v
  [ Express.js API Server (server.js) ]
         /           |             \
        v            v              v
[db.js (JSON)] [analyzer.js] [algorithms.json (Static Library)]
```

- **Frontend**: A responsive Single Page Application (SPA) leveraging HTML5 semantic markup and Custom CSS. It incorporates Chart.js for complexity curve comparisons, Prism.js for syntax highlights, Lucide for icon indicators, and html2pdf.js for printing PDF reports.
- **Backend (Node.js/Express.js)**: Orchestrates routes, parses static files, serves API responses, runs the static code analyzer, and interfaces with the JSON file database.
- **JSON Database (`database.json`)**: Persists code analysis records using atomic operations (write-to-temp then rename) to avoid concurrency issues.

---

## 3. Static Code Analysis Engine Heuristics

The analysis engine in [analyzer.js](file:///c:/Users/HP/Desktop/web%20application/analyzer.js) implements static analysis rules to estimate complexity without code execution:

1. **Brace Indentation & Indentation Scanning**:
   - For curly-brace languages (JS, C/C++, Java), the engine scans loops (`for`, `while`, `do-while`) and maps curly braces `{}` to compute the maximum nesting depth.
   - For Python, nesting depth is determined by scanning line indentations.
2. **Logarithmic Loop Modifier Detection**:
   - Loops whose control variables are multiplied or divided (e.g. `i *= 2`, `i /= 2`, `i >>= 1`, or binary search mid-pointing) are classified as logarithmic loops.
3. **Recursion Scanner**:
   - Extracts function declarations and checks if the function calls itself in the body, calculating branching factors.
4. **Complexity Estimation Logic**:
   - **O(1)**: Zero loops and no recursion.
   - **O(log N)**: Single loop with logarithmic step properties.
   - **O(N)**: Single loop or linear recursion.
   - **O(N log N)**: Nesting depth of 2 containing logarithmic steps, or binary recursive branching (divide and conquer).
   - **O(N²)**: Nesting depth of 2 (double nested loop).
   - **O(N³)**: Nesting depth of 3 (triple nested loop).
   - **O(2^N)**: Recursive branching factor > 1 (e.g. Fibonacci recursion tree).
5. **Memory Allocation Analyzer**:
   - Checks code for array allocations proportional to parameter dimensions (e.g., `new int[n]`, `[0]*n`, or `.push()` inside loops) to estimate Space Complexity.

---

## 4. Predefined Algorithms Catalog (54)

The application supports all 54 classic computer science algorithms, categorized as follows:
- **Sorting (10)**: Bubble Sort, Selection Sort, Insertion Sort, Merge Sort, Quick Sort, Heap Sort, Shell Sort, Counting Sort, Radix Sort, Bucket Sort.
- **Searching (6)**: Linear Search, Binary Search, Jump Search, Interpolation Search, Exponential Search, Fibonacci Search.
- **Graph (10)**: BFS, DFS, Dijkstra, Bellman-Ford, Floyd-Warshall, Prim, Kruskal, Topological Sort, A* Search, Union-Find.
- **Dynamic Programming (8)**: Fibonacci DP, 0/1 Knapsack, Longest Common Subsequence, Longest Increasing Subsequence, Matrix Chain Multiplication, Coin Change, Edit Distance, Rod Cutting.
- **Greedy (5)**: Fractional Knapsack, Huffman Coding, Activity Selection, Job Sequencing, Minimum Platforms.
- **String Algorithms (5)**: KMP, Rabin-Karp, Boyer-Moore, Trie Search, Z Algorithm.
- **Tree Algorithms (5)**: Binary Search Tree, AVL Tree, Red-Black Tree, Segment Tree, Fenwick Tree.
- **Backtracking (5)**: N-Queens, Sudoku Solver, Rat in a Maze, Hamiltonian Cycle, Traveling Salesman Problem.

---

## 5. Local Setup & Execution Guide

Ensure Node.js (version 18 or higher) is installed.

### 1. Install Dependencies
Open a terminal in the project directory:
```bash
npm install
```

### 2. Start the Application
Run the development command:
```bash
npm run dev
```

### 3. Open the Dashboard
Open your browser and navigate to:
```
http://localhost:3000
```

---

## 6. Render.com Deployment Guide

To deploy the application on Render.com:

1. **Push Source Code to GitHub/GitLab**:
   - Initialize a git repository.
   - Add remote reference: `git remote add origin <your-repository-url>`.
   - Commit and push to main:
     ```bash
     git add .
     git commit -m "Initial commit of AlgoComplexity Pro"
     git push -u origin main
     ```
2. **Deploy on Render**:
   - Log in to [Render](https://render.com).
   - Click **New +** and select **Web Service**.
   - Connect your GitHub repository.
   - Configure the following settings:
     - **Name**: `algocomplexity-pro`
     - **Environment**: `Node`
     - **Build Command**: `npm install`
     - **Start Command**: `npm start`
     - **Plan**: `Free`
   - Click **Deploy Web Service**. Render will build the dependencies, launch the server, and provide a public HTTPS URL (e.g. `https://algocomplexity-pro.onrender.com`).
