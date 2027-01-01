import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";

const TEMPLATES_DIR = path.join(process.cwd(), "src", "lib", "coding-practical-templates");

export function formatExerciseNumber(n: number): string {
  const safe = Math.max(1, Math.floor(Number.isFinite(n) ? n : 1));
  return String(safe).padStart(2, "0");
}

/**
 * Produces a PascalCase alphanumeric folder name starting with an uppercase letter
 * so `<NN><TopicFolder>` always satisfies run.js's `/^\d+[A-Z].*$/` regex.
 */
export function sanitizeTopicFolder(raw: string): string {
  const words = String(raw || "")
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "Practical";
  const pascal = words
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join("");
  return /^[A-Z]/.test(pascal) ? pascal : `Topic${pascal}`;
}

export function getDefaultPackageJson(): string {
  return fs.readFileSync(path.join(TEMPLATES_DIR, "package.json"), "utf8");
}

export function getDefaultRunnerScript(): string {
  return fs.readFileSync(path.join(TEMPLATES_DIR, "run.js"), "utf8");
}

export type PracticalQuestionPayload = {
  orderIndex: number;
  title: string;
  prompt: string;
  functionSignature: string;
  hints?: string | null;
  examples?: string | null;
  explanation?: string | null;
  starterCode: string;
  solutionCode: string;
  testcasesCode: string;
};

export type PracticalExportPayload = {
  exerciseNumber: number;
  title: string;
  topicFolder: string;
  summary?: string | null;
  readmeMarkdown?: string | null;
  readmePdfBase64?: string | null;
  packageJsonContent?: string | null;
  runnerScriptContent?: string | null;
  questions: PracticalQuestionPayload[];
};

export function buildPracticalReadmeMarkdown(practical: PracticalExportPayload): string {
  if (practical.readmeMarkdown && practical.readmeMarkdown.trim()) {
    return practical.readmeMarkdown.trim();
  }
  const exNum = formatExerciseNumber(practical.exerciseNumber);
  const parts: string[] = [`# Practical ${exNum}: ${practical.title}`];
  if (practical.summary) parts.push("", practical.summary.trim());
  const sorted = [...practical.questions].sort((a, b) => a.orderIndex - b.orderIndex);
  for (const q of sorted) {
    parts.push("", `## ${q.orderIndex}. ${q.title}`, "", q.prompt.trim());
    if (q.functionSignature?.trim()) {
      parts.push("", "**Function signature:**", "```js", q.functionSignature.trim(), "```");
    }
    if (q.hints?.trim()) {
      parts.push("", "**Hint:**", q.hints.trim());
    }
    if (q.examples?.trim()) {
      parts.push("", "**Examples:**", "```js", q.examples.trim(), "```");
    }
  }
  return parts.join("\n");
}

export type ZipExportMode = "exercises" | "solutions" | "both";

export async function buildPracticalZip(
  practical: PracticalExportPayload,
  mode: ZipExportMode,
): Promise<{ buffer: Buffer; filename: string }> {
  const zip = new JSZip();
  const exNum = formatExerciseNumber(practical.exerciseNumber);
  const rootName = `Practical_${exNum}`;
  const topicDir = `${exNum}${sanitizeTopicFolder(practical.topicFolder || practical.title)}`;
  const pkgJson = practical.packageJsonContent?.trim()
    ? practical.packageJsonContent
    : getDefaultPackageJson();
  const runner = practical.runnerScriptContent?.trim()
    ? practical.runnerScriptContent
    : getDefaultRunnerScript();
  const pdfBytes = practical.readmePdfBase64
    ? Buffer.from(practical.readmePdfBase64, "base64")
    : null;
  const readmeMd = buildPracticalReadmeMarkdown(practical);
  const sortedQuestions = [...practical.questions].sort((a, b) => a.orderIndex - b.orderIndex);

  const addVariant = (variant: "Exercises" | "Solutions") => {
    const base = `${rootName}/${variant}`;
    zip.file(`${base}/package.json`, pkgJson);
    zip.file(`${base}/run.js`, runner);
    if (pdfBytes && pdfBytes.length > 0) {
      zip.file(`${base}/README.pdf`, pdfBytes);
    } else {
      zip.file(`${base}/README.md`, readmeMd);
    }
    for (const q of sortedQuestions) {
      const qDir = `${base}/${topicDir}/q${q.orderIndex}`;
      const codeContent = variant === "Exercises" ? q.starterCode : q.solutionCode;
      zip.file(`${qDir}/code.js`, codeContent);
      zip.file(`${qDir}/testcases.js`, q.testcasesCode);
    }
  };

  if (mode === "exercises" || mode === "both") addVariant("Exercises");
  if (mode === "solutions" || mode === "both") addVariant("Solutions");

  const buffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  const filename =
    mode === "both"
      ? `${rootName}.zip`
      : mode === "exercises"
        ? `${rootName}_Exercises.zip`
        : `${rootName}_Solutions.zip`;

  return { buffer, filename };
}

export type ParsedPracticalZip = {
  exerciseNumber?: number;
  title: string;
  topicFolder: string;
  readmePdfBase64: string | null;
  packageJsonContent: string | null;
  runnerScriptContent: string | null;
  questions: PracticalQuestionPayload[];
};

function humanizeTopic(folder: string): string {
  const stripped = folder.replace(/^\d+/, "");
  return stripped.replace(/([a-z])([A-Z])/g, "$1 $2").trim() || folder;
}

/**
 * Parses an uploaded coding practical ZIP in any of the three supported layouts:
 * 1. Practical_<NN>/Exercises/... & Practical_<NN>/Solutions/...
 * 2. Exercises/... & Solutions/...
 * 3. Single topic folder (e.g. Example.zip with 1BinarySearch/q1/code.js)
 */
export async function parsePracticalZip(buffer: Buffer): Promise<ParsedPracticalZip> {
  const zip = await JSZip.loadAsync(buffer);
  const paths = Object.keys(zip.files).filter((p) => !zip.files[p].dir);

  let detectedNumber: number | undefined;
  let detectedTopicFolder = "";
  let packageJsonContent: string | null = null;
  let runnerScriptContent: string | null = null;
  let readmePdfBase64: string | null = null;

  const exMap = new Map<number, { code?: string; testcases?: string }>();
  const solMap = new Map<number, { code?: string; testcases?: string }>();

  for (const rawPath of paths) {
    const norm = rawPath.replace(/\\/g, "/");
    if (/(^|\/)(node_modules|\.git|__MACOSX)\//i.test(norm)) continue;
    const lower = norm.toLowerCase();

    const numMatch = norm.match(/Practical_(\d+)\//i);
    if (numMatch && !detectedNumber) {
      detectedNumber = Number(numMatch[1]);
    }

    const isSolutions = /(^|\/)Solutions\//i.test(norm);
    const isExercises = /(^|\/)Exercises\//i.test(norm);

    if (lower.endsWith("/package.json") || lower === "package.json") {
      if (!packageJsonContent || isExercises) {
        packageJsonContent = await zip.files[rawPath].async("string");
      }
      continue;
    }
    if (lower.endsWith("/run.js") || lower === "run.js") {
      if (!runnerScriptContent || isExercises) {
        runnerScriptContent = await zip.files[rawPath].async("string");
      }
      continue;
    }
    if (lower.endsWith("/readme.pdf") || lower === "readme.pdf") {
      if (!readmePdfBase64 || isExercises) {
        const bytes = await zip.files[rawPath].async("nodebuffer");
        readmePdfBase64 = bytes.toString("base64");
      }
      continue;
    }

    const qMatch = norm.match(/(?:^|\/)(\d+[A-Za-z][^/]*)\/q(\d+)\/(code|testcases)\.js$/i);
    if (qMatch) {
      const topicSeg = qMatch[1];
      const qIndex = Number(qMatch[2]);
      const kind = qMatch[3].toLowerCase();

      if (!detectedTopicFolder) {
        detectedTopicFolder = topicSeg.replace(/^\d+/, "") || topicSeg;
      }
      if (!detectedNumber) {
        const topicNum = topicSeg.match(/^(\d+)/);
        if (topicNum) detectedNumber = Number(topicNum[1]);
      }

      const content = await zip.files[rawPath].async("string");
      const targetMap = isSolutions ? solMap : exMap;
      const entry = targetMap.get(qIndex) ?? {};
      if (kind === "code") entry.code = content;
      else entry.testcases = content;
      targetMap.set(qIndex, entry);
    }
  }

  const allIndexes = Array.from(
    new Set(Array.from(exMap.keys()).concat(Array.from(solMap.keys()))),
  ).sort((a, b) => a - b);
  if (allIndexes.length === 0) {
    throw new Error(
      "Could not find any question folders matching <NN><Topic>/q<N>/code.js and testcases.js inside the ZIP.",
    );
  }

  const questions: PracticalQuestionPayload[] = allIndexes.map((idx) => {
    const ex = exMap.get(idx);
    const sol = solMap.get(idx);
    const starterCode = ex?.code ?? sol?.code ?? `// TODO: Implement question ${idx}\n`;
    const solutionCode = sol?.code ?? ex?.code ?? starterCode;
    const testcasesCode =
      ex?.testcases ??
      sol?.testcases ??
      "module.exports = {\n    testcases: []\n};\n";
    return {
      orderIndex: idx,
      title: `Question ${idx}`,
      prompt: `Refer to the attached README.pdf for the full problem statement for Question ${idx}.`,
      functionSignature: "",
      hints: null,
      examples: null,
      explanation: null,
      starterCode,
      solutionCode,
      testcasesCode,
    };
  });

  const cleanTopic = sanitizeTopicFolder(detectedTopicFolder || "Practical");
  return {
    exerciseNumber: detectedNumber,
    title: humanizeTopic(cleanTopic),
    topicFolder: cleanTopic,
    readmePdfBase64,
    packageJsonContent,
    runnerScriptContent,
    questions,
  };
}

export function buildCodingPracticalPrompt(params: {
  topic: string;
  questionCount: number;
  difficulty: string;
  instructions?: string;
  lessonContext?: string;
}): string {
  const count = Math.max(1, Math.min(5, Math.floor(params.questionCount || 5)));
  return [
    `You are an experienced programming educator designing a JavaScript (Node.js) coding practical exercise set.`,
    `Topic: ${params.topic}`,
    `Difficulty: ${params.difficulty}`,
    `Number of questions: ${count}`,
    params.instructions ? `Additional tutor instructions:\n${params.instructions}` : "",
    params.lessonContext ? `Reference lesson excerpts:\n${params.lessonContext.slice(0, 12000)}` : "",
    ``,
    `Return ONLY valid JSON (no markdown fences) matching this exact schema:`,
    `{`,
    `  "title": "Short practical title (e.g. Hash Tables)",`,
    `  "topicFolder": "PascalCaseAlphanumericFolderName (e.g. HashTables)",`,
    `  "summary": "1-2 sentence overview of what students will practice",`,
    `  "questions": [`,
    `    {`,
    `      "orderIndex": 1,`,
    `      "title": "Engaging question title",`,
    `      "prompt": "Clear problem statement with numbered rules",`,
    `      "functionSignature": "function fnName(arg1, arg2) {\\n    // TODO: Implement this function\\n}",`,
    `      "hints": "Helpful hint without giving away the full answer",`,
    `      "examples": "console.log(fnName(...)); // expected",`,
    `      "starterCode": "/** JSDoc comment */\\nfunction fnName(arg1, arg2) {\\n    // TODO: Implement this function\\n}\\nmodule.exports = fnName;\\n",`,
    `      "solutionCode": "// Pseudocode:\\n// 1. ...\\n/** JSDoc comment */\\nfunction fnName(arg1, arg2) {\\n    ...\\n}\\nmodule.exports = fnName;\\n",`,
    `      "testcasesCode": "module.exports = {\\n    testcases: [\\n        { input: [...], expected: ..., isPublic: true, description: '...' },\\n        { input: [...], expected: ..., isPublic: false, description: '...' }\\n    ]\\n};\\n"`,
    `    }`,
    `  ]`,
    `}`,
    ``,
    `Important rules for compatibility with run.js:`,
    `- Keep your reasoning brief and output the complete JSON object immediately.`,
    `- Educational comments in solutionCode (REQUIRED so students can learn from the solution):`,
    `  1. Start with a numbered \`// Pseudocode:\` header outlining the approach step by step.`,
    `  2. Include a JSDoc block describing the algorithm intuition, \`@param\`, and \`@returns\`.`,
    `  3. Add clear inline comments inside the function explaining WHY each major step, loop, condition, data-structure operation, and edge case is written that way.`,
    `- Beginner-friendly JavaScript style for solutionCode (REQUIRED — all students are beginners):`,
    `  - Use simple, basic JavaScript only. Avoid complex calls and complex built-in function calls that are beyond the focus of the question (e.g. avoid \`map\`, \`filter\`, \`reduce\`, \`forEach\`, \`flatMap\`, \`some\`, \`every\`, \`Object.fromEntries\`, chained methods, and clever one-liners).`,
    `  - Do NOT use the spread or rest operator (\`...\`).`,
    `  - Do NOT use inner/nested functions (define any required helper as a separate top-level named \`function\` declaration).`,
    `  - Do NOT use recursive calls unless recursion is explicitly the focus of the question.`,
    `  - Do NOT use arrow function notation (\`=>\`).`,
    `  - Do NOT use \`for (let x of y)\` / \`for...of\` loops or destructuring assignments (use standard index-based \`for (let i = 0; i < arr.length; i++)\` loops and direct indexing like \`arr[i]\`).`,
    `- Every starterCode and solutionCode MUST export the single function via \`module.exports = fnName;\`.`,
    `- Every testcasesCode MUST export \`module.exports = { testcases: [...] };\`.`,
    `- Include 3 public test cases (isPublic: true) and 5-8 hidden test cases (isPublic: false) covering edge cases, boundaries, and typical inputs.`,
    `- Double-check every expected value against your solutionCode mentally so tests pass cleanly.`,
    `- If returning arrays or objects, include \`options: { type: 'JSON' }\` inside \`module.exports = { options: { type: 'JSON' }, testcases: [...] };\`.`,
    `- If returning floating-point numbers, include \`options: { type: 'floating point', precision: 6 }\`.`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function extractJsFunctionName(code: string | null | undefined): string | null {
  if (!code) return null;
  const exportMatch = code.match(/module\.exports\s*=\s*([A-Za-z_$][A-Za-z0-9_$]*)/);
  if (exportMatch) return exportMatch[1];
  const fnMatch = code.match(/function\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*\(/);
  if (fnMatch) return fnMatch[1];
  return null;
}

export function buildSingleCodingQuestionPrompt(params: {
  topic: string;
  questionIndex: number;
  totalQuestions: number;
  difficulty: string;
  instructions?: string;
  lessonContext?: string;
  existingTitles?: string[];
  existingFunctionNames?: string[];
  existingSummaries?: string[];
  avoidDuplicateNote?: string;
}): string {
  const existing = (params.existingTitles ?? []).filter(Boolean);
  const existingFns = Array.from(new Set((params.existingFunctionNames ?? []).filter(Boolean)));
  const existingSnippets = (params.existingSummaries ?? []).filter(Boolean);
  return [
    `You are an experienced programming educator designing question ${params.questionIndex} of ${params.totalQuestions} for a JavaScript (Node.js) coding practical.`,
    `Topic: ${params.topic}`,
    `Difficulty: ${params.difficulty}`,
    `Progression guide: question 1 is the most approachable warm-up; later questions build gradually toward harder applications.`,
    existing.length > 0 || existingFns.length > 0 || existingSnippets.length > 0
      ? [
          `STRICT NO-DUPLICATE REQUIREMENT — do NOT repeat, rename, or closely paraphrase any of the existing questions below:`,
          existing.length > 0 ? `Existing question titles:\n${existing.map((t, i) => `- ${i + 1}. ${t}`).join("\n")}` : "",
          existingFns.length > 0 ? `Existing function names (must choose a completely different function name): ${existingFns.join(", ")}` : "",
          existingSnippets.length > 0 ? `Existing problem summaries:\n${existingSnippets.map((s) => `- ${s}`).join("\n")}` : "",
        ].filter(Boolean).join("\n")
      : "",
    params.avoidDuplicateNote ? `CRITICAL: ${params.avoidDuplicateNote}` : "",
    params.instructions ? `Additional tutor instructions:\n${params.instructions}` : "",
    params.lessonContext ? `Reference lesson excerpts:\n${params.lessonContext.slice(0, 10000)}` : "",
    ``,
    `Return ONLY valid JSON (no markdown fences) matching this exact schema:`,
    `{`,
    `  "title": "Short practical title (e.g. Hash Tables)",`,
    `  "topicFolder": "PascalCaseAlphanumericFolderName (e.g. HashTables)",`,
    `  "summary": "1 concise sentence summarizing the ENTIRE ${params.totalQuestions}-question practical on ${params.topic} (do NOT describe only question ${params.questionIndex})",`,
    `  "question": {`,
    `    "orderIndex": ${params.questionIndex},`,
    `    "title": "Engaging question title",`,
    `    "prompt": "Clear problem statement with numbered rules",`,
    `    "functionSignature": "function fnName(arg1, arg2) {\\n    // TODO: Implement this function\\n}",`,
    `    "hints": "Helpful hint without giving away the full answer",`,
    `    "examples": "console.log(fnName(...)); // expected",`,
    `    "starterCode": "/** JSDoc comment */\\nfunction fnName(arg1, arg2) {\\n    // TODO: Implement this function\\n}\\nmodule.exports = fnName;\\n",`,
    `    "solutionCode": "// Pseudocode:\\n// 1. ...\\n/** JSDoc comment */\\nfunction fnName(arg1, arg2) {\\n    ...\\n}\\nmodule.exports = fnName;\\n",`,
    `    "testcasesCode": "module.exports = {\\n    testcases: [\\n        { input: [...], expected: ..., isPublic: true, description: '...' },\\n        { input: [...], expected: ..., isPublic: false, description: '...' }\\n    ]\\n};\\n"`,
    `  }`,
    `}`,
    ``,
    `Important rules for compatibility with run.js:`,
    `- Keep your reasoning brief and output the complete JSON object immediately.`,
    `- Educational comments in solutionCode (REQUIRED so students can learn from the solution):`,
    `  1. Start with a numbered \`// Pseudocode:\` header outlining the approach step by step.`,
    `  2. Include a JSDoc block describing the algorithm intuition, \`@param\`, and \`@returns\`.`,
    `  3. Add clear inline comments inside the function explaining WHY each major step, loop, condition, data-structure operation, and edge case is written that way.`,
    `- Beginner-friendly JavaScript style for solutionCode (REQUIRED — all students are beginners):`,
    `  - Use simple, basic JavaScript only. Avoid complex calls and complex built-in function calls that are beyond the focus of the question (e.g. avoid \`map\`, \`filter\`, \`reduce\`, \`forEach\`, \`flatMap\`, \`some\`, \`every\`, \`Object.fromEntries\`, chained methods, and clever one-liners).`,
    `  - Do NOT use the spread or rest operator (\`...\`).`,
    `  - Do NOT use inner/nested functions (define any required helper as a separate top-level named \`function\` declaration).`,
    `  - Do NOT use recursive calls unless recursion is explicitly the focus of the question.`,
    `  - Do NOT use arrow function notation (\`=>\`).`,
    `  - Do NOT use \`for (let x of y)\` / \`for...of\` loops or destructuring assignments (use standard index-based \`for (let i = 0; i < arr.length; i++)\` loops and direct indexing like \`arr[i]\`).`,
    `- starterCode and solutionCode MUST export the single function via \`module.exports = fnName;\`.`,
    `- testcasesCode MUST export \`module.exports = { testcases: [...] };\`.`,
    `- Include 3 public test cases (isPublic: true) and 5-8 hidden test cases (isPublic: false) covering edge cases and boundaries.`,
    `- Double-check every expected value against your solutionCode so all tests pass.`,
    `- If returning arrays or objects, include \`options: { type: 'JSON' }\` in module.exports.`,
    `- If returning floating-point numbers, include \`options: { type: 'floating point', precision: 6 }\` in module.exports.`,
  ]
    .filter(Boolean)
    .join("\n");
}
