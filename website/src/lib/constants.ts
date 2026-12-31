import type { ProviderId, StudyMode } from './types';

export const DEFAULT_API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/+$/, '') ||
  (import.meta.env.DEV ? 'http://localhost:8787' : '');

export const MAX_QUESTION_CHARS = 12000;
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

export interface ModeMeta {
  id: StudyMode;
  label: string;
  shortLabel: string;
  tagline: string;
  description: string;
  outputStyle: string;
}

export const MODES: ModeMeta[] = [
  {
    id: 'mcq',
    label: 'MCQ Only',
    shortLabel: 'MCQ',
    tagline: 'Direct answer. Zero clutter.',
    description:
      'Returns strictly the correct option and answer text (for example, "B. Mitochondria"). Flags ambiguous prompts instead of guessing.',
    outputStyle: 'Option letter + exact answer text',
  },
  {
    id: 'code',
    label: 'Code',
    shortLabel: 'Code',
    tagline: 'Generate, debug, and optimize.',
    description:
      'Writes clean, idiomatic code across Python, C, C++, Java, JavaScript, TypeScript, SQL, HTML, and CSS with syntax-highlighted copyable blocks.',
    outputStyle: 'Fenced code + concise technical note',
  },
  {
    id: 'explanation',
    label: 'Explanation',
    shortLabel: 'Explain',
    tagline: 'Step-by-step academic clarity.',
    description:
      'Breaks down concepts, formulas, derivations, and worked examples so you actually understand the reasoning behind the answer.',
    outputStyle: 'Structured steps, formulas, and examples',
  },
  {
    id: 'smart',
    label: 'Smart',
    shortLabel: 'Smart',
    tagline: 'Auto-classifies your input.',
    description:
      'Detects whether your prompt is an MCQ, programming problem, calculation, or concept question and chooses the clearest response format.',
    outputStyle: 'Detected type + tailored output',
  },
];

export const PROVIDERS: Array<{ id: ProviderId; label: string }> = [
  { id: 'gemini', label: 'Google Gemini' },
  { id: 'anthropic', label: 'Anthropic Claude' },
  { id: 'openai', label: 'OpenAI' },
];

export interface DemoSample {
  id: string;
  mode: StudyMode;
  subject: string;
  title: string;
  prompt: string;
  response: string;
  detectedType?: string;
  note: string;
}

export const DEMO_SAMPLES: DemoSample[] = [
  // MCQ
  {
    id: 'mcq-bio',
    mode: 'mcq',
    subject: 'Biology (NEET)',
    title: 'Site of ATP synthesis',
    prompt: `Which organelle is primarily responsible for oxidative phosphorylation and ATP synthesis in eukaryotic cells?

A) Golgi apparatus
B) Mitochondria
C) Lysosome
D) Peroxisome`,
    response: `B. Mitochondria`,
    note: 'Sample demonstration only — MCQ mode suppresses filler paragraphs.',
  },
  {
    id: 'mcq-chem',
    mode: 'mcq',
    subject: 'Chemistry',
    title: 'Hybridization of SF₆',
    prompt: `What is the hybridization of the central sulfur atom in sulfur hexafluoride (SF₆)?

A) sp³
B) sp³d
C) sp³d²
D) dsp²`,
    response: `C. sp³d²`,
    note: 'Sample demonstration only — returns the option and exact answer text.',
  },
  // Code
  {
    id: 'code-py',
    mode: 'code',
    subject: 'Python',
    title: 'Binary search (iterative)',
    prompt: `Write an iterative binary search in Python that returns the index of target or -1 if absent. Include time and space complexity.`,
    response: `\`\`\`python
def binary_search(nums: list[int], target: int) -> int:
    left, right = 0, len(nums) - 1

    while left <= right:
        mid = left + (right - left) // 2
        if nums[mid] == target:
            return mid
        if nums[mid] < target:
            left = mid + 1
        else:
            right = mid - 1

    return -1
\`\`\`

### Complexity
- **Time:** O(log n) — search interval halves each iteration.
- **Space:** O(1) — constant pointer variables only.`,
    note: 'Sample demonstration only — formatted with syntax highlighting and copy controls.',
  },
  {
    id: 'code-ts',
    mode: 'code',
    subject: 'TypeScript',
    title: 'Debug async race condition',
    prompt: `Fix this React/TS search effect so stale responses never overwrite newer results.`,
    response: `\`\`\`ts
function createRequestGuard() {
  let latestId = 0;

  return {
    next() {
      latestId += 1;
      return latestId;
    },
    isCurrent(id: number) {
      return id === latestId;
    },
  };
}
\`\`\`

### Why it works
- Each new request increments \`latestId\`.
- When an earlier promise resolves after a newer request starts, \`isCurrent(id)\` returns \`false\` and the stale payload is discarded.
- Pair with \`AbortController\` to cancel in-flight network traffic as well.`,
    note: 'Sample demonstration only — the same guard pattern is used inside STUDY GUIDE itself.',
  },
  // Explanation
  {
    id: 'exp-phys',
    mode: 'explanation',
    subject: 'Physics',
    title: 'Kinematic stopping distance',
    prompt: `A car moving at 20 m/s brakes uniformly at -4 m/s². Calculate its stopping distance step by step.`,
    response: `### Given
- Initial velocity, **u = 20 m/s**
- Final velocity, **v = 0 m/s** (comes to rest)
- Acceleration, **a = -4 m/s²**

### Formula
Use the third equation of motion (no time term required):

\`v² = u² + 2as\`

### Step-by-step Solution
1. Substitute known values: \`0² = 20² + 2(-4)s\`
2. Simplify: \`0 = 400 - 8s\`
3. Rearrange: \`8s = 400\`
4. Divide by 8: **s = 50 m**

### Result
The car travels **50 meters** before coming to a complete stop.`,
    note: 'Sample demonstration only — structured steps, formula, and final takeaway.',
  },
  {
    id: 'exp-cs',
    mode: 'explanation',
    subject: 'Computer Science',
    title: 'Why hash tables average O(1)',
    prompt: `Explain concisely why hash table lookups average O(1) time and when they degrade to O(n).`,
    response: `### Core Idea
A hash table maps each key directly to a bucket index using a deterministic hash function: \`index = hash(key) % capacity\`.

### Average Case: O(1)
- Computing the hash takes constant time relative to table size.
- With a uniform hash function and low **load factor** (\`n / capacity\`), each bucket holds only a few entries.
- Lookup jumps directly to one bucket instead of scanning all elements.

### Worst Case: O(n)
- Poor hashing or excessive insertions without resizing cause **collisions** to pile into a single bucket.
- Scanning a degenerate chain takes linear time.
- **Fix:** resize and rehash when load factor exceeds a threshold (commonly 0.75).`,
    note: 'Sample demonstration only — clear mental model with edge cases.',
  },
  // Smart
  {
    id: 'smart-auto',
    mode: 'smart',
    subject: 'Auto-Detect',
    title: 'Mixed SQL query question',
    prompt: `Write a SQL query to find duplicate email addresses in a users table.`,
    detectedType: 'code',
    response: `\`\`\`sql
SELECT email, COUNT(*) AS occurrence_count
FROM users
GROUP BY email
HAVING COUNT(*) > 1;
\`\`\`

### Explanation
- \`GROUP BY email\` aggregates identical addresses.
- \`HAVING COUNT(*) > 1\` filters aggregated groups after counting (unlike \`WHERE\`, which filters individual rows).`,
    note: 'Sample demonstration only — Smart mode classifies the input as code/SQL automatically.',
  },
  {
    id: 'smart-mcq',
    mode: 'smart',
    subject: 'Auto-Detect',
    title: 'Time complexity MCQ',
    prompt: `Which sorting algorithm guarantees O(n log n) time complexity in the worst case?
A) Quick Sort (first pivot)
B) Merge Sort
C) Bubble Sort
D) Insertion Sort`,
    detectedType: 'mcq',
    response: `B. Merge Sort`,
    note: 'Sample demonstration only — Smart mode recognizes MCQ structure and keeps the response tight.',
  },
];

export const SUBJECT_GROUPS = [
  {
    category: 'Pre-Med & Life Sciences',
    items: ['Biology (NEET)', 'Human Physiology', 'Genetics & Evolution', 'Cell Biology', 'Biochemistry'],
  },
  {
    category: 'Physical Sciences',
    items: ['Mechanics & Kinematics', 'Electromagnetism', 'Optics & Modern Physics', 'Organic Chemistry', 'Thermodynamics'],
  },
  {
    category: 'Mathematics',
    items: ['Calculus & Differentials', 'Linear Algebra', 'Probability & Statistics', 'Discrete Mathematics', 'Trigonometry'],
  },
  {
    category: 'Programming & CS',
    items: ['Python, C, C++, Java', 'JavaScript & TypeScript', 'Data Structures & Algorithms', 'SQL & Databases', 'HTML, CSS & Web Systems'],
  },
];
