import type { CodeProblem } from '@duel/shared';

/**
 * The bug fixing pack: 20 short Python functions with one planted bug each, and a call that shows
 * it. The fix must pass hidden tests that also cover what already worked. `bug` turns the right
 * code into the broken one, so the two never differ by anything else.
 */
interface Broken {
  name: string;
  /** What the function should do. */
  does: string;
  code: string;
  bug: readonly [right: string, wrong: string];
  /** A call the broken code gets wrong, and what it should give. */
  shows: readonly [call: string, want: string];
  /** Further calls and their results. */
  tests: ReadonlyArray<readonly [string, string]>;
}

const BROKEN: readonly Broken[] = [
  {
    name: 'first_at_least',
    does: 'Return the index of the first item in the sorted list a that is at least x, or len(a) when there is none.',
    code: `def first_at_least(a, x):
    lo, hi = 0, len(a)
    while lo < hi:
        mid = (lo + hi) // 2
        if a[mid] < x:
            lo = mid + 1
        else:
            hi = mid
    return lo`,
    bug: ['lo, hi = 0, len(a)', 'lo, hi = 0, len(a) - 1'],
    shows: ['first_at_least([1, 3, 5], 9)', '3'],
    tests: [
      ['first_at_least([], 1)', '0'],
      ['first_at_least([1, 3, 3, 5], 3)', '1'],
      ['first_at_least([4], 5)', '1'],
      ['first_at_least([4], 4)', '0'],
      ['first_at_least([1, 3, 5, 7], 6)', '3'],
    ],
  },
  {
    name: 'merge_sorted',
    does: 'Merge two sorted lists into one sorted list.',
    code: `def merge_sorted(a, b):
    out, i, j = [], 0, 0
    while i < len(a) and j < len(b):
        if a[i] <= b[j]:
            out.append(a[i])
            i += 1
        else:
            out.append(b[j])
            j += 1
    return out + a[i:] + b[j:]`,
    bug: ['return out + a[i:] + b[j:]', 'return out + a[i:]'],
    shows: ['merge_sorted([1, 4], [2, 6, 7])', '[1, 2, 4, 6, 7]'],
    tests: [
      ['merge_sorted([], [1, 2])', '[1, 2]'],
      ['merge_sorted([1, 2], [])', '[1, 2]'],
      ['merge_sorted([5, 6], [1])', '[1, 5, 6]'],
      ['merge_sorted([1, 1], [1])', '[1, 1, 1]'],
    ],
  },
  {
    name: 'moving_average',
    does: 'Return the averages of every run of k neighbouring values, first run first.',
    code: `def moving_average(values, k):
    if k > len(values):
        return []
    total = sum(values[:k])
    out = [total / k]
    for i in range(k, len(values)):
        total += values[i] - values[i - k]
        out.append(total / k)
    return out`,
    bug: ['values[i - k]', 'values[i - k + 1]'],
    shows: ['moving_average([1, 2, 6, 3], 2)', '[1.5, 4.0, 4.5]'],
    tests: [
      ['moving_average([4, 8], 1)', '[4.0, 8.0]'],
      ['moving_average([1, 2], 3)', '[]'],
      ['moving_average([3, 3, 9], 3)', '[5.0]'],
      ['moving_average([1, 5, 9, 1, 2], 3)', '[5.0, 5.0, 4.0]'],
    ],
  },
  {
    name: 'cache_hits',
    does: 'Count the hits of a least-recently-used cache of the given size over a list of keys. A hit makes its key the most recently used.',
    code: `from collections import OrderedDict

def cache_hits(keys, size):
    cache, hits = OrderedDict(), 0
    for key in keys:
        if key in cache:
            hits += 1
            cache.move_to_end(key)
        else:
            cache[key] = True
            if len(cache) > size:
                cache.popitem(last=False)
    return hits`,
    bug: ['            hits += 1\n            cache.move_to_end(key)', '            hits += 1'],
    shows: ['cache_hits(["a", "b", "a", "c", "a"], 2)', '2'],
    tests: [
      ['cache_hits([], 2)', '0'],
      ['cache_hits([1, 1, 1], 1)', '2'],
      ['cache_hits([1, 2, 3, 1], 2)', '0'],
      ['cache_hits([1, 2, 3, 1, 4, 1, 2], 3)', '2'],
    ],
  },
  {
    name: 'roman_value',
    does: 'Return the value of a valid Roman numeral.',
    code: `def roman_value(text):
    sizes = {"I": 1, "V": 5, "X": 10, "L": 50, "C": 100, "D": 500, "M": 1000}
    total = 0
    for i, letter in enumerate(text):
        value = sizes[letter]
        if i + 1 < len(text) and value < sizes[text[i + 1]]:
            total -= value
        else:
            total += value
    return total`,
    bug: ['value < sizes', 'value <= sizes'],
    shows: ['roman_value("III")', '3'],
    tests: [
      ['roman_value("IV")', '4'],
      ['roman_value("MCMXCIV")', '1994'],
      ['roman_value("XXIX")', '29'],
      ['roman_value("MMDCCC")', '2800'],
    ],
  },
  {
    name: 'flatten',
    does: 'Return the items of a list nested to any depth as one flat list, in order. Every call starts afresh.',
    code: `def flatten(items, out=None):
    if out is None:
        out = []
    for item in items:
        if isinstance(item, list):
            flatten(item, out)
        else:
            out.append(item)
    return out`,
    bug: ['out=None):\n    if out is None:\n        out = []\n', 'out=[]):\n'],
    shows: ['(flatten([1]), flatten([2]))[1]', '[2]'],
    tests: [
      ['flatten([1, [2, [3, []]], 4])', '[1, 2, 3, 4]'],
      ['flatten([])', '[]'],
      ['flatten([["ab"]])', '["ab"]'],
    ],
  },
  {
    name: 'is_leap',
    does: 'Say whether a year is a leap year in the Gregorian calendar.',
    code: `def is_leap(year):
    return year % 4 == 0 and (year % 100 != 0 or year % 400 == 0)`,
    bug: ['(year % 100 != 0 or year % 400 == 0)', 'year % 100 != 0 or year % 200 == 0'],
    shows: ['is_leap(2200)', 'False'],
    tests: [
      ['is_leap(2000)', 'True'],
      ['is_leap(1900)', 'False'],
      ['is_leap(2024)', 'True'],
      ['is_leap(2023)', 'False'],
      ['is_leap(1800)', 'False'],
    ],
  },
  {
    name: 'chunks',
    does: 'Split a list into lists of n items; the last may be shorter.',
    code: `def chunks(items, n):
    return [items[i:i + n] for i in range(0, len(items), n)]`,
    bug: ['range(0, len(items), n)', 'range(0, len(items) - n + 1, n)'],
    shows: ['chunks([1, 2, 3, 4, 5], 2)', '[[1, 2], [3, 4], [5]]'],
    tests: [
      ['chunks([], 3)', '[]'],
      ['chunks([1, 2], 2)', '[[1, 2]]'],
      ['chunks([1], 4)', '[[1]]'],
      ['chunks([1, 2, 3], 1)', '[[1], [2], [3]]'],
    ],
  },
  {
    name: 'run_lengths',
    does: 'Return the runs of equal neighbouring characters as (character, length) pairs.',
    code: `def run_lengths(text):
    if not text:
        return []
    out, current, count = [], text[0], 1
    for ch in text[1:]:
        if ch == current:
            count += 1
        else:
            out.append((current, count))
            current, count = ch, 1
    out.append((current, count))
    return out`,
    bug: ['    out.append((current, count))\n    return out', '    return out'],
    shows: ['run_lengths("aab")', '[("a", 2), ("b", 1)]'],
    tests: [
      ['run_lengths("")', '[]'],
      ['run_lengths("zzz")', '[("z", 3)]'],
      ['run_lengths("aba")', '[("a", 1), ("b", 1), ("a", 1)]'],
    ],
  },
  {
    name: 'balanced',
    does: 'Say whether the brackets (), [] and {} in a text are balanced and correctly nested. Other characters are ignored.',
    code: `def balanced(text):
    pairs, stack = {")": "(", "]": "[", "}": "{"}, []
    for ch in text:
        if ch in "([{":
            stack.append(ch)
        elif ch in pairs:
            if not stack or stack.pop() != pairs[ch]:
                return False
    return not stack`,
    bug: ['return not stack', 'return True'],
    shows: ['balanced("((a)")', 'False'],
    tests: [
      ['balanced("")', 'True'],
      ['balanced("f(x[1]) {}")', 'True'],
      ['balanced("(]")', 'False'],
      ['balanced(")(")', 'False'],
      ['balanced("([)]")', 'False'],
    ],
  },
  {
    name: 'median',
    does: 'Return the median of a non-empty list of numbers. The list itself is left as it was.',
    code: `def median(values):
    ordered = sorted(values)
    middle = len(ordered) // 2
    if len(ordered) % 2:
        return ordered[middle]
    return (ordered[middle - 1] + ordered[middle]) / 2`,
    bug: [
      '(ordered[middle - 1] + ordered[middle])',
      '(ordered[middle] + ordered[middle + 1 - len(ordered)])',
    ],
    shows: ['median([1, 2, 3, 10])', '2.5'],
    tests: [
      ['median([5])', '5'],
      ['median([3, 1, 2])', '2'],
      ['median([4, 1])', '2.5'],
      ['median([9, 7, 1, 3, 5, 11])', '6.0'],
    ],
  },
  {
    name: 'group_by_value',
    does: 'Turn a dictionary round: each value maps to the sorted list of the keys that had it.',
    code: `def group_by_value(mapping):
    out = {}
    for key, value in mapping.items():
        out.setdefault(value, []).append(key)
    return {value: sorted(keys) for value, keys in out.items()}`,
    bug: ['out.setdefault(value, []).append(key)', 'out[value] = [key]'],
    shows: ['group_by_value({"a": 1, "b": 1})', '{1: ["a", "b"]}'],
    tests: [
      ['group_by_value({})', '{}'],
      ['group_by_value({"z": 0, "y": 0, "x": 2})', '{0: ["y", "z"], 2: ["x"]}'],
    ],
  },
  {
    name: 'shortest',
    does: 'Return the length of the shortest path from start to end in a graph given as {node: {neighbour: length}}, or None when there is no path. Lengths are not negative.',
    code: `import heapq

def shortest(graph, start, end):
    best, heap = {start: 0}, [(0, start)]
    while heap:
        dist, node = heapq.heappop(heap)
        if node == end:
            return dist
        if dist > best[node]:
            continue
        for near, length in graph.get(node, {}).items():
            total = dist + length
            if near not in best or total < best[near]:
                best[near] = total
                heapq.heappush(heap, (total, near))
    return None`,
    bug: ['if near not in best or total < best[near]:', 'if near not in best:'],
    shows: ['shortest({"a": {"b": 9, "c": 1}, "c": {"b": 2}}, "a", "b")', '3'],
    tests: [
      ['shortest({"a": {}}, "a", "a")', '0'],
      ['shortest({"a": {"b": 1}}, "b", "a")', 'None'],
      [
        'shortest({"a": {"b": 5, "c": 2}, "c": {"d": 1}, "d": {"b": 1}, "b": {"e": 1}}, "a", "e")',
        '5',
      ],
    ],
  },
  {
    name: 'has_cycle',
    does: 'Say whether a directed graph, given as {node: [next nodes]}, has a cycle.',
    code: `def has_cycle(graph):
    done, path = set(), set()

    def visit(node):
        if node in path:
            return True
        if node in done:
            return False
        path.add(node)
        found = any(visit(near) for near in graph.get(node, []))
        path.discard(node)
        done.add(node)
        return found

    return any(visit(node) for node in graph)`,
    bug: ['        path.discard(node)\n', ''],
    shows: ['has_cycle({"a": ["b", "c"], "b": ["d"], "c": ["d"], "d": []})', 'False'],
    tests: [
      ['has_cycle({})', 'False'],
      ['has_cycle({"a": ["a"]})', 'True'],
      ['has_cycle({"a": ["b"], "b": ["c"], "c": ["a"]})', 'True'],
      ['has_cycle({"a": ["b"], "b": [], "c": ["b"]})', 'False'],
    ],
  },
  {
    name: 'shift_letters',
    does: 'Shift every letter a to z and A to Z by n places round its alphabet, keeping its case; n may be negative or large. Other characters stay.',
    code: `def shift_letters(text, n):
    out = []
    for ch in text:
        if "a" <= ch <= "z":
            out.append(chr((ord(ch) - 97 + n) % 26 + 97))
        elif "A" <= ch <= "Z":
            out.append(chr((ord(ch) - 65 + n) % 26 + 65))
        else:
            out.append(ch)
    return "".join(out)`,
    bug: ['(ord(ch) - 65 + n) % 26 + 65', '(ord(ch) - 97 + n) % 26 + 65'],
    shows: ['shift_letters("Az", 1)', '"Ba"'],
    tests: [
      ['shift_letters("Hello, World!", 3)', '"Khoor, Zruog!"'],
      ['shift_letters("abc", -1)', '"zab"'],
      ['shift_letters("XYZ", 55)', '"ABC"'],
      ['shift_letters("", 5)', '""'],
    ],
  },
  {
    name: 'split_csv',
    does: 'Split one line of CSV into its fields. A field may be in double quotes, where commas are ordinary and "" stands for one double quote.',
    code: `def split_csv(line):
    fields, field, quoted, i = [], "", False, 0
    while i < len(line):
        ch = line[i]
        if quoted and ch == '"' and line[i + 1:i + 2] == '"':
            field += '"'
            i += 1
        elif ch == '"':
            quoted = not quoted
        elif ch == "," and not quoted:
            fields.append(field)
            field = ""
        else:
            field += ch
        i += 1
    return fields + [field]`,
    bug: [`            field += '"'\n            i += 1`, `            field += '"'`],
    shows: [`split_csv('"say ""hi""",2')`, `['say "hi"', "2"]`],
    tests: [
      ['split_csv("")', '[""]'],
      ['split_csv("a,,b")', '["a", "", "b"]'],
      [`split_csv('"a,b",c')`, '["a,b", "c"]'],
      [`split_csv('""""')`, `['"']`],
    ],
  },
  {
    name: 'rotate',
    does: 'Return a rectangular matrix, given as a list of rows, turned 90 degrees clockwise.',
    code: `def rotate(matrix):
    return [list(row) for row in zip(*matrix[::-1])]`,
    bug: ['zip(*matrix[::-1])', 'list(zip(*matrix))[::-1]'],
    shows: ['rotate([[1, 2], [3, 4]])', '[[3, 1], [4, 2]]'],
    tests: [
      ['rotate([[1, 2, 3]])', '[[1], [2], [3]]'],
      ['rotate([])', '[]'],
      ['rotate([[1], [2]])', '[[2, 1]]'],
    ],
  },
  {
    name: 'edit_distance',
    does: 'Return the fewest single-character insertions, deletions and replacements that turn a into b.',
    code: `def edit_distance(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        previous, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            cost = min(row[j] + 1, row[j - 1] + 1, previous + (x != y))
            previous, row[j] = row[j], cost
    return row[-1]`,
    bug: ['previous, row[0] = row[0], i', 'previous = row[0]'],
    shows: ['edit_distance("abc", "c")', '2'],
    tests: [
      ['edit_distance("", "abc")', '3'],
      ['edit_distance("abc", "")', '3'],
      ['edit_distance("kitten", "sitting")', '3'],
      ['edit_distance("same", "same")', '0'],
      ['edit_distance("flaw", "lawn")', '2'],
    ],
  },
  {
    name: 'free_slots',
    does: 'Given busy (start, end) times, in any order and possibly overlapping, return the free (start, end) gaps between day_start and day_end.',
    code: `def free_slots(busy, day_start, day_end):
    out, at = [], day_start
    for start, end in sorted(busy):
        if start > at:
            out.append((at, min(start, day_end)))
        at = max(at, end)
        if at >= day_end:
            return out
    out.append((at, day_end))
    return out`,
    bug: ['at = max(at, end)', 'at = end'],
    shows: ['free_slots([(9, 15), (10, 11)], 8, 17)', '[(8, 9), (15, 17)]'],
    tests: [
      ['free_slots([], 8, 17)', '[(8, 17)]'],
      ['free_slots([(8, 17)], 8, 17)', '[]'],
      ['free_slots([(12, 13), (9, 10)], 9, 17)', '[(10, 12), (13, 17)]'],
      ['free_slots([(9, 10), (10, 11)], 9, 12)', '[(11, 12)]'],
    ],
  },
  {
    name: 'best_value',
    does: 'Return the greatest total value of items, given as (weight, value) pairs with weights above 0, that fit in a bag of the given capacity. Each item can be taken once.',
    code: `def best_value(items, capacity):
    best = [0] * (capacity + 1)
    for weight, value in items:
        for room in range(capacity, weight - 1, -1):
            best[room] = max(best[room], best[room - weight] + value)
    return best[capacity]`,
    bug: ['range(capacity, weight - 1, -1)', 'range(weight, capacity + 1)'],
    shows: ['best_value([(2, 3)], 6)', '3'],
    tests: [
      ['best_value([], 5)', '0'],
      ['best_value([(3, 4), (4, 5), (2, 3)], 6)', '8'],
      ['best_value([(7, 10)], 6)', '0'],
      ['best_value([(1, 1), (2, 6), (3, 10), (5, 16)], 7)', '22'],
    ],
  },
];

export interface BugProblem {
  problem: CodeProblem;
  prompt: string;
  /** The broken code, for the test that proves the hidden tests see the bug. */
  broken: string;
}

export const BUGFIX: readonly BugProblem[] = BROKEN.map((b) => {
  const broken = b.code.replace(b.bug[0], () => b.bug[1]);
  if (broken === b.code) throw new Error(`${b.name} has no bug.`);
  const checks = [b.shows, ...b.tests].map(([run, want]) => `    assert ${run} == ${want}`);
  return {
    broken,
    prompt: `This Python function has a bug.\n\n${b.does}\n\n\`\`\`python\n${broken}\n\`\`\`\n\nFor example, ${b.shows[0]} should give ${b.shows[1]}, but it does not. Fix the bug. Reply with the whole corrected function, its imports included, in one Python code block.`,
    problem: {
      id: `bugfix/${b.name}`,
      prompt: `${b.code.slice(0, b.code.indexOf(':\n', b.code.indexOf('def ')) + 1)}\n`,
      entryPoint: b.name,
      solution: b.code,
      test: `def check(${b.name}):\n${checks.join('\n')}`,
    },
  };
});
