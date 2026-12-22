import type { CodeProblem } from '@duel/shared';

/**
 * The hard code pack: 20 Python functions, this project's own, each a page of rules that interact.
 * None needs an unusual algorithm; what they ask is that every rule is read and kept, which is
 * where models that solve all of HumanEval still differ. Each has a reference solution, which a
 * test runs against the hidden tests in the sandbox.
 */
interface HardProblem {
  name: string;
  entryPoint: string;
  prompt: string;
  solution: string;
  test: string;
}

const PROBLEMS: readonly HardProblem[] = [
  {
    name: 'duration',
    entryPoint: 'parse_duration',
    prompt: String.raw`
def parse_duration(text: str) -> int:
    """Return the number of seconds a duration such as "1h 30m" stands for.

    - Units are w, d, h, m and s (weeks, days, hours, minutes, seconds), in either case.
    - Each part is a number followed directly by its unit. Parts may be separated by spaces or not.
    - Units must appear from the largest to the smallest, and no unit twice.
    - Only the last part may have a decimal fraction, such as "1.5h". The total is rounded down
      to a whole second.
    - A leading "-" makes the whole duration negative (the rounding down is done before that).
    - Spaces around the text are ignored.
    - Anything else, an empty text included, raises ValueError.
    """
`,
    solution: String.raw`
import re
from fractions import Fraction


def parse_duration(text: str) -> int:
    sizes = {"w": 604800, "d": 86400, "h": 3600, "m": 60, "s": 1}
    rest = text.strip()
    negative = rest.startswith("-")
    if negative:
        rest = rest[1:]
    if not re.fullmatch(r"\d+(?:\.\d+)?[wdhmsWDHMS](?: *\d+(?:\.\d+)?[wdhmsWDHMS])*", rest, re.ASCII):
        raise ValueError(text)
    parts = re.findall(r"(\d+(?:\.\d+)?)([a-zA-Z])", rest)
    total = Fraction(0)
    last = None
    for i, (number, unit) in enumerate(parts):
        size = sizes[unit.lower()]
        if last is not None and size >= last:
            raise ValueError(text)
        if "." in number and i != len(parts) - 1:
            raise ValueError(text)
        last = size
        total += Fraction(number) * size
    seconds = int(total)
    return -seconds if negative else seconds
`,
    test: String.raw`
def check(candidate):
    assert candidate("1h 30m") == 5400
    assert candidate("1h30m") == 5400
    assert candidate("  2D 4H ") == 187200
    assert candidate("90s") == 90
    assert candidate("1.5h") == 5400
    assert candidate("1m 0.75s") == 60
    assert candidate("1w1d1h1m1s") == 694861
    assert candidate("-1m 30s") == -90
    assert candidate("-1.5s") == -1
    assert candidate("0s") == 0
    assert candidate("0.29m") == 17
    for bad in ["", "  ", "-", "5", "h", "1m 1h", "1h 1h", "1.5h 30m", "1h, 30m", "1 h", "1h30", "--1h", "1.h", ".5h", "1y", "1h -30m"]:
        try:
            candidate(bad)
        except ValueError:
            continue
        assert False, bad
`,
  },
  {
    name: 'bookings',
    entryPoint: 'free_slots',
    prompt: String.raw`
def free_slots(bookings: list[tuple[str, int, int]], opening: int, closing: int, length: int, cleaning: int) -> dict[str, list[tuple[int, int]]]:
    """Return, for each room, the gaps in which a meeting of 'length' minutes still fits.

    Each booking is (room, start, end) in minutes after midnight, with start < end. The end is not
    part of the booking. Bookings may overlap and come in any order.

    - After every booking the room is cleaned for 'cleaning' minutes, and cannot be used meanwhile.
      Cleaning is cut short by the start of the next booking, and it does not matter after closing.
    - The new meeting needs cleaning too: a gap that is followed by a booking must have room for
      the meeting and its cleaning. A gap that ends at closing needs room for the meeting only.
    - Only time from 'opening' to 'closing' counts. Bookings may lie partly or wholly outside it.
      The cleaning after a booking that ended before opening still blocks the room.
    - Each gap is given as (start, end), where end is the start of the next booking, or closing.
    - Every room that has a booking is a key, in alphabetical order, even with an empty list.
    """
`,
    solution: String.raw`
def free_slots(bookings, opening, closing, length, cleaning):
    rooms = {}
    for room, start, end in bookings:
        rooms.setdefault(room, []).append((start, end))
    result = {}
    for room in sorted(rooms):
        gaps = []
        free_from = opening
        for start, end in sorted(rooms[room]):
            if start >= closing:
                break
            if start > opening and start - free_from >= length + cleaning:
                gaps.append((free_from, start))
            free_from = max(free_from, end + cleaning)
        if closing - free_from >= length:
            gaps.append((free_from, closing))
        result[room] = gaps
    return result
`,
    test: String.raw`
def check(candidate):
    assert candidate([], 540, 1020, 30, 10) == {}
    assert candidate([("A", 600, 660)], 540, 1020, 30, 10) == {"A": [(540, 600), (670, 1020)]}
    assert candidate([("A", 600, 660)], 540, 1020, 50, 10) == {"A": [(540, 600), (670, 1020)]}
    assert candidate([("A", 600, 660)], 540, 1020, 51, 10) == {"A": [(670, 1020)]}
    assert candidate([("A", 600, 700), ("A", 620, 650), ("A", 700, 720)], 540, 800, 30, 10) == {"A": [(540, 600), (730, 800)]}
    got = candidate([("B", 500, 530), ("A", 0, 1440)], 535, 700, 60, 15)
    assert got == {"A": [], "B": [(545, 700)]}
    assert list(got) == ["A", "B"]
    assert candidate([("A", 980, 1000)], 540, 1020, 20, 10) == {"A": [(540, 980)]}
    assert candidate([("A", 980, 1000)], 540, 1020, 10, 10) == {"A": [(540, 980), (1010, 1020)]}
    assert candidate([("A", 1020, 1100)], 540, 1020, 480, 10) == {"A": [(540, 1020)]}
    assert candidate([("A", 1100, 1200), ("A", 300, 400)], 540, 1020, 30, 0) == {"A": [(540, 1020)]}
    assert candidate([("A", 600, 610), ("A", 645, 700)], 540, 720, 30, 5) == {"A": [(540, 600)]}
    assert candidate([("A", 600, 610), ("A", 650, 700)], 540, 720, 30, 5) == {"A": [(540, 600), (615, 650)]}
`,
  },
  {
    name: 'versions',
    entryPoint: 'version_matches',
    prompt: String.raw`
def version_matches(version: str, spec: str) -> bool:
    """Tell whether a version such as "1.4.2" is allowed by a spec such as "^1.2 || >=3,<4".

    - A version has one to three whole numbers separated by dots; missing ones are 0.
    - A spec is one or more alternatives separated by "||". One that fits is enough.
    - An alternative is one or more conditions separated by commas, and all must hold.
    - A condition is an operator and a version: "=", "!=", "<", "<=", ">", ">=", "^" or "~".
      Without an operator it means "=".
    - "~" allows changes to the last number that is written: ~1.2.3 is >=1.2.3 and <1.3.0,
      ~1.2 is >=1.2.0 and <1.3.0, ~1 is >=1.0.0 and <2.0.0.
    - "^" allows changes to the right of the first number that is not 0: ^1.2.3 is >=1.2.3 and
      <2.0.0, ^0.2.3 is >=0.2.3 and <0.3.0, ^0.0.3 is >=0.0.3 and <0.0.4. When every written
      number is 0, the last written number may change: ^0.0 is >=0.0.0 and <0.1.0.
    - "*" as a condition allows everything.
    - Spaces may stand around versions, operators and separators.
    """
`,
    solution: String.raw`
import re


def version_matches(version, spec):
    def numbers(text):
        return [int(part) for part in text.strip().split(".")]

    def full(parts):
        return tuple(parts + [0] * (3 - len(parts)))

    def bump(parts, index):
        return full(parts[:index] + [parts[index] + 1])

    have = full(numbers(version))

    def holds(condition):
        condition = condition.strip()
        if condition == "*":
            return True
        operator, text = re.fullmatch(r"(=|!=|<=|<|>=|>|\^|~)?\s*([\d.]+)", condition).groups()
        parts = numbers(text)
        want = full(parts)
        if operator in (None, "="):
            return have == want
        if operator == "!=":
            return have != want
        if operator == "<":
            return have < want
        if operator == "<=":
            return have <= want
        if operator == ">":
            return have > want
        if operator == ">=":
            return have >= want
        if operator == "~":
            index = min(len(parts) - 1, 1)
        else:
            index = next((i for i, n in enumerate(parts) if n != 0), len(parts) - 1)
        return want <= have < bump(parts, index)

    return any(all(holds(c) for c in option.split(",")) for option in spec.split("||"))
`,
    test: String.raw`
def check(candidate):
    assert candidate("1.4.2", "^1.2") is True
    assert candidate("2.0.0", "^1.2") is False
    assert candidate("1.1.9", "^1.2") is False
    assert candidate("0.2.9", "^0.2.3") is True
    assert candidate("0.3.0", "^0.2.3") is False
    assert candidate("0.0.3", "^0.0.3") is True
    assert candidate("0.0.4", "^0.0.3") is False
    assert candidate("0.0.9", "^0.0") is True
    assert candidate("0.1", "^0.0") is False
    assert candidate("0.9.9", "^0") is True
    assert candidate("1", "^0") is False
    assert candidate("1.2.9", "~1.2.3") is True
    assert candidate("1.3.0", "~1.2.3") is False
    assert candidate("1.2.0", "~1.2") is True
    assert candidate("1.3", "~1.2") is False
    assert candidate("1.9", "~1") is True
    assert candidate("2", "~1") is False
    assert candidate("3.5", "^1.2 || >=3,<4") is True
    assert candidate("4", "^1.2 || >= 3 , < 4") is False
    assert candidate("1.10.0", ">1.9") is True
    assert candidate("1", "1.0.0") is True
    assert candidate("1.0.1", "=1") is False
    assert candidate("5", "!=5, *") is False
    assert candidate("5.1", " != 5 , * ") is True
    assert candidate("7.7.7", "*") is True
    assert candidate("1.2", "<=1.2.0") is True
    assert candidate("4.0", "<4") is False
    assert candidate("4.0.0", ">4") is False
    assert candidate("4", ">=4.0") is True
`,
  },
  {
    name: 'league',
    entryPoint: 'league_table',
    prompt: String.raw`
def league_table(results: list[tuple[str, int, int, str]]) -> list[tuple[str, int, int]]:
    """Return a league table from match results (home, home_goals, away_goals, away).

    A win gives 3 points, a draw 1 each. The table lists (team, points, goal_difference), best
    first, ordered by:

    1. points, most first;
    2. among teams level on points: the points they won in the matches between the teams that are
       level with each other on points (all of them together, as one mini league), most first;
    3. goal difference over all matches, highest first;
    4. goals scored over all matches, most first;
    5. the team's name, in alphabetical order.

    Rule 2 is applied once to each group that is level on points; it is not applied again to a
    smaller group that is still level afterwards.
    """
`,
    solution: String.raw`
def league_table(results):
    points, difference, scored = {}, {}, {}
    for home, a, b, away in results:
        for team, own, other in ((home, a, b), (away, b, a)):
            points[team] = points.get(team, 0) + (3 if own > other else 1 if own == other else 0)
            difference[team] = difference.get(team, 0) + own - other
            scored[team] = scored.get(team, 0) + own
    mini = dict.fromkeys(points, 0)
    for home, a, b, away in results:
        if points[home] == points[away]:
            if a > b:
                mini[home] += 3
            elif b > a:
                mini[away] += 3
            else:
                mini[home] += 1
                mini[away] += 1
    order = sorted(points, key=lambda t: (-points[t], -mini[t], -difference[t], -scored[t], t))
    return [(team, points[team], difference[team]) for team in order]
`,
    test: String.raw`
def check(candidate):
    assert candidate([]) == []
    assert candidate([("A", 1, 0, "B")]) == [("A", 3, 1), ("B", 0, -1)]
    assert candidate([("B", 2, 2, "A")]) == [("A", 1, 0), ("B", 1, 0)]
    # Level on points: the head-to-head winner is above, whatever the goal difference.
    assert candidate([("A", 1, 0, "B"), ("B", 9, 0, "C"), ("C", 1, 0, "A")]) == [("B", 3, 8), ("A", 3, 0), ("C", 3, -8)]
    assert candidate([("A", 1, 0, "B"), ("B", 9, 0, "C"), ("C", 0, 0, "D"), ("D", 0, 5, "A"), ("B", 3, 0, "D")]) == [
        ("A", 6, 6), ("B", 6, 11), ("D", 1, -8), ("C", 1, -9)]
    # Goals scored, then the name.
    assert candidate([("A", 1, 1, "B"), ("C", 3, 3, "D")]) == [("C", 1, 0), ("D", 1, 0), ("A", 1, 0), ("B", 1, 0)]
    # Three teams level: only the matches between the three count in the mini league.
    assert candidate([("A", 1, 0, "B"), ("A", 1, 0, "C"), ("D", 3, 0, "A"), ("B", 0, 0, "C"), ("B", 5, 0, "D"), ("B", 0, 0, "D"), ("D", 0, 0, "B"), ("C", 6, 0, "D"), ("C", 1, 1, "D"), ("D", 1, 1, "C")]) == [
        ("D", 7, -8), ("A", 6, -1), ("C", 6, 5), ("B", 6, 4)]
    # Two separate groups level on points.
    assert candidate([("A", 1, 0, "B"), ("C", 2, 0, "A"), ("B", 0, 0, "C"), ("B", 7, 0, "E"), ("A", 1, 0, "E"), ("E", 2, 1, "C"), ("C", 0, 1, "F"), ("F", 0, 4, "B"), ("F", 2, 0, "A"), ("C", 1, 0, "E")]) == [
        ("B", 7, 10), ("C", 7, 1), ("F", 6, -1), ("A", 6, -2), ("E", 3, -8)]
`,
  },
  {
    name: 'template',
    entryPoint: 'render',
    prompt: String.raw`
def render(template: str, values: dict) -> str:
    """Fill in a template such as "Dear {name|title}, you owe {sum|default:nothing}.".

    - "{name}" is replaced by str(values["name"]). Spaces inside the braces, around the name and
      around the filters are ignored.
    - Filters follow after "|", and are applied from left to right to the text:
      "upper", "lower", "title" (str.title), "trim" (str.strip),
      "cut:N" (the first N characters), and "default:TEXT".
    - "default:TEXT" gives TEXT when the name is missing from values or its value is None. TEXT is
      everything up to the next "|" or "}", with the spaces around it removed; it may be empty.
      When there is a value, it does nothing. Filters to the left of it see an empty text when the
      value is missing.
    - A name that is missing or None with no "default" among its filters raises KeyError.
    - "{{" stands for "{" and "}}" for "}". A "}" alone outside braces is kept as it is.
    - An unknown filter, or a "{" that is never closed, raises ValueError.
    - Values are never treated as templates.
    """
`,
    solution: String.raw`
def render(template, values):
    out = []
    i = 0
    while i < len(template):
        if template.startswith("{{", i):
            out.append("{")
            i += 2
        elif template.startswith("}}", i):
            out.append("}")
            i += 2
        elif template[i] == "{":
            end = template.find("}", i)
            if end < 0:
                raise ValueError("unclosed brace")
            out.append(_fill(template[i + 1:end], values))
            i = end + 1
        else:
            out.append(template[i])
            i += 1
    return "".join(out)


def _fill(body, values):
    name, *filters = body.split("|")
    name = name.strip()
    value = values.get(name)
    missing = value is None
    text = "" if missing else str(value)
    handled = False
    for item in filters:
        kind, colon, argument = item.partition(":")
        kind = kind.strip()
        argument = argument.strip()
        if kind == "default" and colon:
            if missing and not handled:
                text = argument
            handled = True
        elif kind == "cut" and argument.isdigit():
            text = text[: int(argument)]
        elif colon:
            raise ValueError(item)
        elif kind == "upper":
            text = text.upper()
        elif kind == "lower":
            text = text.lower()
        elif kind == "title":
            text = text.title()
        elif kind == "trim":
            text = text.strip()
        else:
            raise ValueError(item)
    if missing and not handled:
        raise KeyError(name)
    return text
`,
    test: String.raw`
def check(candidate):
    assert candidate("Hi {name}!", {"name": "Bo"}) == "Hi Bo!"
    assert candidate("{ name | upper }", {"name": "bo"}) == "BO"
    assert candidate("{n}", {"n": 0}) == "0"
    assert candidate("{n|default:7}", {"n": 0}) == "0"
    assert candidate("{n|default: none yet }.", {}) == "none yet."
    assert candidate("{n|default:}", {"n": None}) == ""
    assert candidate("{n|default:abc|upper|cut:2}", {}) == "AB"
    assert candidate("{n|upper|default:abc}", {}) == "abc"
    assert candidate("{n|upper|default:abc}", {"n": "x"}) == "X"
    assert candidate("{n|cut:3|trim|title}", {"n": " ab cd"}) == "Ab"
    assert candidate("{{n}} {n}", {"n": "{x}"}) == "{n} {x}"
    assert candidate("a } b", {}) == "a } b"
    assert candidate("{{{n}}}", {"n": 1}) == "{1}"
    assert candidate("", {}) == ""
    assert candidate("{t|default:a:b}", {}) == "a:b"
    for template, values, error in [
        ("{n}", {}, KeyError),
        ("{n|upper}", {"n": None}, KeyError),
        ("{n|shout}", {"n": 1}, ValueError),
        ("abc {n", {"n": 1}, ValueError),
    ]:
        try:
            candidate(template, values)
        except error:
            continue
        assert False, template
`,
  },
  {
    name: 'cache',
    entryPoint: 'run_cache',
    prompt: String.raw`
def run_cache(capacity: int, commands: list[tuple]) -> list:
    """Run commands on a cache and return the result of every "get", in order.

    Each command starts with the time t, a whole number that never goes down:

    - (t, "put", key, value, ttl): store the value. It expires at time t + ttl: from that moment on
      the key counts as absent. A ttl of None never expires. Putting a key that is already present
      replaces its value and its ttl.
    - (t, "get", key): the value, or None when the key is absent.
    - (t, "drop", key): remove the key if it is present.

    When a put of a new key would make the cache hold more than 'capacity' entries, first every
    expired entry is removed. If it is still too full, the entry that was used least recently is
    removed. A put, and a get that found its key, are uses. A capacity of 0 stores nothing.
    """
`,
    solution: String.raw`
from collections import OrderedDict


def run_cache(capacity, commands):
    entries = OrderedDict()
    results = []

    def alive(key, now):
        if key not in entries:
            return False
        expires = entries[key][1]
        return expires is None or now < expires

    for now, kind, key, *rest in commands:
        if kind == "get":
            if alive(key, now):
                entries.move_to_end(key)
                results.append(entries[key][0])
            else:
                results.append(None)
        elif kind == "drop":
            entries.pop(key, None)
        elif capacity > 0:
            value, ttl = rest
            if not alive(key, now):
                entries.pop(key, None)
                if len(entries) >= capacity:
                    for other in [k for k in entries if not alive(k, now)]:
                        del entries[other]
                if len(entries) >= capacity:
                    entries.popitem(last=False)
            entries[key] = (value, None if ttl is None else now + ttl)
            entries.move_to_end(key)
    return results
`,
    test: String.raw`
def check(candidate):
    assert candidate(2, []) == []
    assert candidate(2, [(0, "put", "a", 1, None), (1, "get", "a"), (1, "get", "b")]) == [1, None]
    assert candidate(2, [(0, "put", "a", 1, 5), (4, "get", "a"), (5, "get", "a")]) == [1, None]
    assert candidate(2, [(0, "put", "a", 1, None), (0, "put", "b", 2, None), (1, "get", "a"), (2, "put", "c", 3, None), (3, "get", "a"), (3, "get", "b"), (3, "get", "c")]) == [1, 1, None, 3]
    # An expired entry goes before a live one that was used less recently.
    assert candidate(2, [(0, "put", "a", 1, None), (1, "put", "b", 2, 2), (5, "put", "c", 3, None), (6, "get", "a"), (6, "get", "b"), (6, "get", "c")]) == [1, None, 3]
    # Replacing a key evicts nothing, and changes its ttl.
    assert candidate(2, [(0, "put", "a", 1, 3), (0, "put", "b", 2, None), (1, "put", "a", 9, None), (8, "get", "a"), (8, "get", "b")]) == [9, 2]
    # A get that finds nothing is not a use; a failed get of an expired key neither.
    assert candidate(2, [(0, "put", "a", 1, None), (1, "put", "b", 2, None), (2, "get", "x"), (3, "put", "c", 3, None), (4, "get", "a"), (4, "get", "b")]) == [None, None, 2]
    assert candidate(0, [(0, "put", "a", 1, None), (0, "get", "a")]) == [None]
    assert candidate(1, [(0, "put", "a", 1, None), (0, "drop", "a"), (0, "drop", "a"), (1, "get", "a"), (1, "put", "b", 0, 1), (1, "get", "b"), (2, "get", "b")]) == [None, 0, None]
    assert candidate(1, [(0, "put", "a", None, None), (1, "put", "b", 2, 0), (1, "get", "b"), (1, "get", "a")]) == [None, None]
`,
  },
  {
    name: 'split-amount',
    entryPoint: 'split_amount',
    prompt: String.raw`
def split_amount(cents: int, weights: list[int], minimum: int = 0) -> list[int]:
    """Split an amount in cents over people in proportion to their weights.

    - The shares add up to exactly 'cents'.
    - First everyone gets the whole part of their exact share. The cents left over go one each to
      the people with the largest fractional parts; a tie goes to the larger weight, then to the
      person who comes first.
    - A negative amount is split like the positive one, with every share negated.
    - A person with weight 0 gets 0 and never a left-over cent.
    - With a 'minimum' above 0: every person with a weight above 0 whose share (its size, for a
      negative amount) comes out below the minimum gets exactly the minimum, and the rest of the
      amount is split again over the others by the same rules. This repeats until nobody is below.
    - ValueError when there are no weights above 0, when a weight is negative, or when the size of
      the amount is not enough to give everyone with a weight above 0 the minimum.
    """
`,
    solution: String.raw`
def split_amount(cents, weights, minimum=0):
    if any(w < 0 for w in weights) or not any(weights):
        raise ValueError("weights")
    size = abs(cents)
    people = [i for i, w in enumerate(weights) if w > 0]
    if size < minimum * len(people):
        raise ValueError("amount")
    shares = [0] * len(weights)
    active = list(people)
    left = size
    while active:
        total = sum(weights[i] for i in active)
        part = {i: left * weights[i] // total for i in active}
        spare = left - sum(part.values())
        order = sorted(active, key=lambda i: (-(left * weights[i] % total), -weights[i], i))
        for i in order[:spare]:
            part[i] += 1
        low = [i for i in active if part[i] < minimum]
        if not low:
            for i in active:
                shares[i] = part[i]
            break
        for i in low:
            shares[i] = minimum
            left -= minimum
        active = [i for i in active if i not in low]
    return [-s for s in shares] if cents < 0 else shares
`,
    test: String.raw`
def check(candidate):
    assert candidate(100, [1, 1, 1]) == [34, 33, 33]
    assert candidate(-100, [1, 1, 1]) == [-34, -33, -33]
    assert candidate(100, [1, 2, 3]) == [17, 33, 50]
    assert candidate(5, [1, 1, 0, 1]) == [2, 2, 0, 1]
    assert candidate(0, [3, 1]) == [0, 0]
    assert candidate(1, [1, 3, 3]) == [0, 1, 0]
    assert candidate(10, [1, 3]) == [2, 8]
    assert candidate(100, [1, 99], 10) == [10, 90]
    assert candidate(100, [1, 8, 91], 10) == [10, 10, 80]
    assert candidate(-100, [1, 8, 91], 10) == [-10, -10, -80]
    assert candidate(100, [2, 20, 78], 20) == [20, 20, 60]
    assert candidate(100, [0, 1, 0], 100) == [0, 100, 0]
    assert candidate(100, [1, 11, 88], 11) == [11, 11, 78]
    assert candidate(30, [1, 2, 3], 10) == [10, 10, 10]
    assert sum(candidate(99999, [7, 13, 1, 29, 3], 500)) == 99999
    for args in [(10, []), (10, [0, 0]), (10, [1, -1]), (10, [1, 1], 6), (-10, [1, 1], 6)]:
        try:
            candidate(*args)
        except ValueError:
            continue
        assert False, args
`,
  },
  {
    name: 'table',
    entryPoint: 'read_table',
    prompt: String.raw`
def read_table(text: str) -> list[list[str]]:
    """Read a small table format, without the csv module.

    - Cells are separated by ";" and rows by "\n". A "\n" at the very end of the text does not
      start another row.
    - Spaces around a cell are removed, except those inside quotes.
    - A cell whose first character after leading spaces is '"' is quoted: it runs to the closing
      quote and may hold ";" and "\n". Two quotes in a row inside it stand for one quote. After the
      closing quote only spaces may follow before the separator.
    - A '"' later in a cell that is not quoted is an ordinary character.
    - A row whose first character is "#" is a comment and is skipped, but not when that "#" is
      inside a quoted cell. Empty rows (nothing or only spaces) are skipped as well.
    - ValueError for a quote that is never closed, or for text after a closing quote.
    """
`,
    solution: String.raw`
def read_table(text):
    rows = []
    i, n = 0, len(text)
    while i < n:
        end = text.find("\n", i)
        end = n if end < 0 else end
        if text[i] == "#" or not text[i:end].strip(" "):
            i = end + 1
            continue
        row = []
        while True:
            while i < n and text[i] == " ":
                i += 1
            if i < n and text[i] == '"':
                i += 1
                cell = []
                while True:
                    if i >= n:
                        raise ValueError("quote is never closed")
                    if text[i] == '"':
                        if i + 1 < n and text[i + 1] == '"':
                            cell.append('"')
                            i += 2
                            continue
                        i += 1
                        break
                    cell.append(text[i])
                    i += 1
                while i < n and text[i] == " ":
                    i += 1
                if i < n and text[i] not in ";\n":
                    raise ValueError("text after a quoted cell")
                row.append("".join(cell))
            else:
                start = i
                while i < n and text[i] not in ";\n":
                    i += 1
                row.append(text[start:i].strip(" "))
            if i < n and text[i] == ";":
                i += 1
                continue
            i += 1
            break
        rows.append(row)
    return rows
`,
    test: String.raw`
def check(candidate):
    assert candidate("") == []
    assert candidate("a;b\nc;d\n") == [["a", "b"], ["c", "d"]]
    assert candidate(" a ; b c ;") == [["a", "b c", ""]]
    assert candidate('" a ";"b;c"') == [[" a ", "b;c"]]
    assert candidate('"x\ny" ; z\nw') == [["x\ny", "z"], ["w"]]
    assert candidate('"say ""hi""";1') == [['say "hi"', "1"]]
    assert candidate('5" pipe;ok') == [['5" pipe', "ok"]]
    assert candidate("# note\na\n\n   \n b\n") == [["a"], ["b"]]
    assert candidate(" # kept") == [["# kept"]]
    assert candidate('"a\n# b";c') == [["a\n# b", "c"]]
    assert candidate('"#a"') == [["#a"]]
    assert candidate('""') == [[""]]
    assert candidate(";") == [["", ""]]
    assert candidate('a;""""') == [["a", '"']]
    for bad in ['"abc', '"a" b;c', 'x;"y\n', '"a""']:
        try:
            candidate(bad)
        except ValueError:
            continue
        assert False, bad
`,
  },
  {
    name: 'editor',
    entryPoint: 'edit',
    prompt: String.raw`
def edit(commands: list[tuple]) -> str:
    """Run commands on an empty text with a cursor, and return the text with "|" at the cursor.

    - ("type", text): insert the text at the cursor, which ends up after it.
    - ("back", n): delete up to n characters before the cursor.
    - ("move", n): move the cursor by n characters, to the left when n is negative, stopping at
      the ends of the text.
    - ("undo",): take back the last change of the text that has not been taken back, and put the
      cursor where it was before that change.
    - ("redo",): make the last undone change again, and put the cursor where that change left it.

    Only commands that really changed the text can be undone: a move, an empty type and a back
    that deleted nothing cannot. Consecutive "type" commands count as one change, unless another
    command (of any kind, whether it did anything or not) came between them. A change of the text
    by "type" or "back" clears what could be redone; a move does not. Undo or redo with nothing to
    do is ignored.
    """
`,
    solution: String.raw`
def edit(commands):
    text, cursor = "", 0
    undo, redo = [], []
    typing = False
    for kind, *rest in commands:
        before = (text, cursor)
        if kind == "type":
            if rest[0]:
                text = text[:cursor] + rest[0] + text[cursor:]
                cursor += len(rest[0])
                redo.clear()
                if typing and undo:
                    undo[-1] = (undo[-1][0], (text, cursor))
                else:
                    undo.append((before, (text, cursor)))
                typing = True
            continue
        typing = False
        if kind == "back":
            count = min(max(rest[0], 0), cursor)
            if count:
                text = text[: cursor - count] + text[cursor:]
                cursor -= count
                redo.clear()
                undo.append((before, (text, cursor)))
        elif kind == "move":
            cursor = max(0, min(len(text), cursor + rest[0]))
        elif kind == "undo":
            if undo:
                change = undo.pop()
                redo.append(change)
                text, cursor = change[0]
        elif redo:
            change = redo.pop()
            undo.append(change)
            text, cursor = change[1]
    return text[:cursor] + "|" + text[cursor:]
`,
    test: String.raw`
def check(candidate):
    assert candidate([]) == "|"
    assert candidate([("type", "abc"), ("move", -1)]) == "ab|c"
    assert candidate([("type", "abc"), ("move", -9), ("type", "x")]) == "x|abc"
    assert candidate([("type", "ab"), ("type", "cd"), ("undo",)]) == "|"
    assert candidate([("type", "ab"), ("move", 0), ("type", "cd"), ("undo",)]) == "ab|"
    assert candidate([("type", "ab"), ("back", 0), ("type", "cd"), ("undo",)]) == "ab|"
    assert candidate([("type", "abcd"), ("back", 2), ("undo",)]) == "abcd|"
    assert candidate([("type", "abcd"), ("back", 9), ("undo",), ("redo",)]) == "|"
    assert candidate([("type", "abcd"), ("move", -2), ("back", 1), ("move", 9), ("undo",)]) == "ab|cd"
    assert candidate([("type", "ab"), ("undo",), ("move", 3), ("redo",)]) == "ab|"
    assert candidate([("type", "ab"), ("undo",), ("type", "x"), ("redo",)]) == "x|"
    assert candidate([("type", "ab"), ("undo",), ("back", 1), ("redo",)]) == "ab|"
    assert candidate([("type", "ab"), ("undo",), ("undo",), ("redo",), ("redo",)]) == "ab|"
    assert candidate([("type", "a"), ("undo",), ("redo",), ("type", "b"), ("undo",)]) == "a|"
    assert candidate([("type", "a"), ("move", -1), ("type", "b"), ("move", 1), ("back", 1), ("undo",), ("undo",)]) == "|a"
    assert candidate([("type", "ab"), ("type", ""), ("type", "c"), ("undo",)]) == "|"
`,
  },
  {
    name: 'schedule',
    entryPoint: 'next_run',
    prompt: String.raw`
def next_run(rule: str, now: str) -> str:
    """Return the first moment strictly after 'now' that a rule fits, as "YYYY-MM-DD HH:MM".

    'now' has the same form. The rule has three fields separated by spaces: minute (0-59), hour
    (0-23) and day of the week (1 is Monday, 7 is Sunday). Each field is a comma-separated list of:

    - "*", every value; "a", one value; "a-b", the values from a to b;
    - any of "*/n" and "a-b/n", every n-th value of the range counted from its first value.

    A range of days may wrap around the week, so "6-2" is Saturday to Tuesday, and "6-2/2" is
    Saturday and Monday. Ranges of minutes and hours do not wrap.
    """
`,
    solution: String.raw`
from datetime import datetime, timedelta


def next_run(rule, now):
    def values(field, low, high, wraps):
        chosen = set()
        for part in field.split(","):
            span, _, step = part.partition("/")
            step = int(step or 1)
            if span == "*":
                items = list(range(low, high + 1))
            elif "-" in span:
                first, last = map(int, span.split("-"))
                if wraps and first > last:
                    items = list(range(first, high + 1)) + list(range(low, last + 1))
                else:
                    items = list(range(first, last + 1))
            else:
                items = [int(span)]
            chosen.update(items[::step])
        return chosen

    minute, hour, day = rule.split()
    minutes = values(minute, 0, 59, False)
    hours = values(hour, 0, 23, False)
    days = values(day, 1, 7, True)
    moment = datetime.strptime(now, "%Y-%m-%d %H:%M") + timedelta(minutes=1)
    while not (moment.isoweekday() in days and moment.hour in hours and moment.minute in minutes):
        moment += timedelta(minutes=1)
    return moment.strftime("%Y-%m-%d %H:%M")
`,
    test: String.raw`
def check(candidate):
    assert candidate("* * *", "2026-12-22 10:00") == "2026-12-22 10:01"
    assert candidate("0 9 *", "2026-12-22 09:00") == "2026-12-23 09:00"
    assert candidate("0 9 *", "2026-12-22 08:59") == "2026-12-22 09:00"
    assert candidate("30 7 1", "2026-12-22 10:00") == "2026-12-28 07:30"
    assert candidate("*/20 * *", "2026-12-22 10:40") == "2026-12-22 11:00"
    assert candidate("5-59/20 * *", "2026-12-22 10:25") == "2026-12-22 10:45"
    assert candidate("0,15 8-10,20 2", "2026-12-22 10:15") == "2026-12-22 20:00"
    assert candidate("59 23 4", "2026-12-31 23:59") == "2027-01-07 23:59"
    assert candidate("0 0 6-2", "2026-12-22 00:00") == "2026-12-26 00:00"
    assert candidate("0 0 6-2/2", "2026-12-26 00:00") == "2026-12-28 00:00"
    assert candidate("0 0 6-2/2", "2026-12-28 00:00") == "2027-01-02 00:00"
    assert candidate("0 12 */3", "2026-12-21 12:00") == "2026-12-24 12:00"
    assert candidate("0 0 1", "2028-02-28 00:00") == "2028-03-06 00:00"
`,
  },
  {
    name: 'ranges',
    entryPoint: 'compress',
    prompt: String.raw`
def compress(numbers: list[int]) -> str:
    """Write whole numbers in a short form, such as "1-4, 7, 10-20/5".

    - Sort the numbers and drop repeats first. The parts are separated by ", ".
    - Going from the smallest number up, take the longest run that starts at the current number and
      has equal steps between its members. The step is set by the current number and the next one.
    - A run of three or more members is written "a-b" when the step is 1, and "a-b/step" otherwise.
      Take its members away and go on after it.
    - When that run has fewer than three members, write only the current number, and go on with the
      next one.
    - A negative number is written in brackets wherever it appears, such as "(-3)-(-1), 0".
    - No numbers give an empty text.
    """
`,
    solution: String.raw`
def compress(numbers):
    items = sorted(set(numbers))

    def show(n):
        return f"({n})" if n < 0 else str(n)

    parts = []
    i = 0
    while i < len(items):
        end = i
        if i + 1 < len(items):
            step = items[i + 1] - items[i]
            end = i + 1
            while end + 1 < len(items) and items[end + 1] - items[end] == step:
                end += 1
        if end - i >= 2:
            text = f"{show(items[i])}-{show(items[end])}"
            parts.append(text if step == 1 else f"{text}/{step}")
            i = end + 1
        else:
            parts.append(show(items[i]))
            i += 1
    return ", ".join(parts)
`,
    test: String.raw`
def check(candidate):
    assert candidate([]) == ""
    assert candidate([5]) == "5"
    assert candidate([2, 1]) == "1, 2"
    assert candidate([3, 1, 2, 2]) == "1-3"
    assert candidate([1, 2, 3, 4, 7, 10, 15, 20]) == "1-4, 7, 10-20/5"
    assert candidate([1, 3, 4, 5]) == "1, 3-5"
    assert candidate([1, 2, 4, 6, 8]) == "1, 2-8/2"
    assert candidate([-3, -2, -1, 1]) == "(-3)-(-1), 1"
    assert candidate([-4, -2, 0, 2]) == "(-4)-2/2"
    assert candidate([-5, 5]) == "(-5), 5"
    assert candidate([1, 2, 3, 5, 7, 9]) == "1-3, 5-9/2"
    assert candidate([0, 10, 20, 21, 22]) == "0-20/10, 21, 22"
`,
  },
  {
    name: 'patch',
    entryPoint: 'apply_edits',
    prompt: String.raw`
def apply_edits(lines: list[str], edits: list[tuple]) -> list[str]:
    """Apply edits to a list of lines and return the new list. The input is not changed.

    Every line number is 1-based and means the ORIGINAL lines, whatever the other edits do:

    - ("delete", a, b): remove lines a to b, both included.
    - ("replace", a, b, new): put the lines of the list 'new' in the place of lines a to b.
    - ("insert", a, new): put 'new' after line a; a = 0 means before the first line.

    Edits come in any order. Several inserts after the same line keep the order in which they are
    given. An insert after line a stands before whatever replaces line a + 1, and after whatever
    replaces lines up to a.

    ValueError when a line number is out of range, when a > b, when two deletes or replaces share
    a line, or when an insert falls strictly inside a deleted or replaced block (after line a of a
    block a to b with a < b counts as inside; after line b does not).
    """
`,
    solution: String.raw`
def apply_edits(lines, edits):
    count = len(lines)
    owner = [None] * (count + 2)
    blocks = []
    inserts = {}
    for edit in edits:
        if edit[0] == "insert":
            _, a, new = edit
            if not 0 <= a <= count:
                raise ValueError(edit)
            inserts.setdefault(a, []).extend(new)
        else:
            a, b = edit[1], edit[2]
            if not 1 <= a <= b <= count:
                raise ValueError(edit)
            for n in range(a, b + 1):
                if owner[n] is not None:
                    raise ValueError(edit)
                owner[n] = len(blocks)
            blocks.append((a, b, list(edit[3]) if edit[0] == "replace" else []))
    for a in inserts:
        if 1 <= a < count and owner[a] is not None and owner[a] == owner[a + 1]:
            raise ValueError(a)
    out = list(inserts.get(0, []))
    for n in range(1, count + 1):
        if owner[n] is None:
            out.append(lines[n - 1])
        elif blocks[owner[n]][0] == n:
            out.extend(blocks[owner[n]][2])
        out.extend(inserts.get(n, []))
    return out
`,
    test: String.raw`
def check(candidate):
    base = ["a", "b", "c", "d", "e"]
    assert candidate(base, []) == base
    assert candidate(base, [("delete", 2, 3)]) == ["a", "d", "e"]
    assert candidate(base, [("replace", 1, 1, ["x", "y"]), ("delete", 5, 5)]) == ["x", "y", "b", "c", "d"]
    assert candidate(base, [("insert", 0, ["s"]), ("insert", 5, ["t"])]) == ["s", "a", "b", "c", "d", "e", "t"]
    assert candidate(base, [("insert", 2, ["1"]), ("delete", 1, 1), ("insert", 2, ["2"])]) == ["b", "1", "2", "c", "d", "e"]
    assert candidate(base, [("insert", 3, ["i"]), ("replace", 4, 5, ["n"]), ("replace", 2, 3, ["m"])]) == ["a", "m", "i", "n"]
    assert candidate(base, [("replace", 2, 4, [])]) == ["a", "e"]
    assert candidate([], [("insert", 0, ["z"])]) == ["z"]
    assert candidate(base, [("insert", 3, ["i"]), ("delete", 3, 3)]) == ["a", "b", "i", "d", "e"]
    assert base == ["a", "b", "c", "d", "e"]
    for bad in [
        [("delete", 0, 1)],
        [("delete", 3, 2)],
        [("delete", 5, 6)],
        [("insert", 6, ["x"])],
        [("delete", 1, 3), ("replace", 3, 4, ["x"])],
        [("insert", 2, ["x"]), ("delete", 2, 3)],
        [("replace", 1, 5, ["x"]), ("insert", 1, ["y"])],
    ]:
        try:
            candidate(base, bad)
        except ValueError:
            continue
        assert False, bad
`,
  },
  {
    name: 'workers',
    entryPoint: 'assign_jobs',
    prompt: String.raw`
def assign_jobs(jobs: list[tuple[str, int, int]], workers: int) -> dict[str, tuple[int, int, int]]:
    """Plan jobs on workers and return {name: (worker, start, end)}.

    Each job is (name, arrival, length). Workers are numbered from 1. Time moves forward, and
    whenever a worker is free and at least one job has arrived and waits, a job starts:

    - the waiting job with the shortest length goes first; a tie goes to the one that arrived
      earlier, then to the one that comes first in the alphabet;
    - it goes to the free worker who has worked the least time in total so far; a tie goes to the
      lowest number.

    A job that arrives at the very moment a worker becomes free can be chosen at that moment. A
    started job is never interrupted. A job of length 0 starts and ends at the same time, and its
    worker is free again at once. The result lists the jobs in the order they started.
    """
`,
    solution: String.raw`
def assign_jobs(jobs, workers):
    free_at = [0] * workers
    worked = [0] * workers
    waiting = list(jobs)
    plan = {}
    now = min((arrival for _, arrival, _ in jobs), default=0)
    while waiting:
        ready = [job for job in waiting if job[1] <= now]
        idle = [w for w in range(workers) if free_at[w] <= now]
        if ready and idle:
            job = min(ready, key=lambda j: (j[2], j[1], j[0]))
            worker = min(idle, key=lambda w: (worked[w], w))
            name, _, length = job
            plan[name] = (worker + 1, now, now + length)
            free_at[worker] = now + length
            worked[worker] += length
            waiting.remove(job)
            continue
        moments = [t for t in free_at if t > now] + [job[1] for job in waiting if job[1] > now]
        now = min(moments)
    return plan
`,
    test: String.raw`
def check(candidate):
    assert candidate([], 2) == {}
    assert candidate([("a", 3, 2)], 1) == {"a": (1, 3, 5)}
    assert candidate([("a", 0, 5), ("b", 0, 2), ("c", 1, 1)], 1) == {"b": (1, 0, 2), "c": (1, 2, 3), "a": (1, 3, 8)}
    got = candidate([("a", 0, 4), ("b", 0, 2), ("c", 1, 3), ("d", 2, 1)], 2)
    assert got == {"b": (1, 0, 2), "a": (2, 0, 4), "d": (1, 2, 3), "c": (1, 3, 6)}
    assert list(got) == ["b", "a", "d", "c"]
    # The freest worker is the one with the least work so far, not the lowest number.
    assert candidate([("a", 0, 3), ("b", 0, 5), ("c", 10, 1), ("d", 20, 4), ("e", 30, 1)], 2) == {
        "a": (1, 0, 3), "b": (2, 0, 5), "c": (1, 10, 11), "d": (1, 20, 24), "e": (2, 30, 31)}
    # Arriving just as a worker becomes free.
    assert candidate([("a", 0, 4), ("b", 1, 9), ("c", 4, 1)], 1) == {"a": (1, 0, 4), "c": (1, 4, 5), "b": (1, 5, 14)}
    assert candidate([("z", 0, 0), ("y", 0, 0), ("x", 0, 2)], 1) == {"y": (1, 0, 0), "z": (1, 0, 0), "x": (1, 0, 2)}
    assert candidate([("b", 1, 2), ("a", 2, 2), ("c", 0, 5)], 1) == {"c": (1, 0, 5), "b": (1, 5, 7), "a": (1, 7, 9)}
`,
  },
  {
    name: 'money',
    entryPoint: 'parse_money',
    prompt: String.raw`
def parse_money(text: str) -> tuple[str, int]:
    """Read an amount of money and return (currency, amount in cents).

    - The currency is one of "€", "$", "£", "EUR", "USD", "GBP" (codes in either case), before or
      after the number, with or without spaces between. It is returned as the code in capitals.
    - The number may use "." and "," for thousands and decimals either way round. When both appear,
      the one that comes last is the decimal mark, and it may appear only once.
    - When only one of the two appears: more than once means it separates thousands. Once, it is a
      decimal mark if one or two digits follow it, and separates thousands if exactly three do.
    - A space or "'" between digits also separates thousands.
    - Every group after a thousands separator has exactly three digits, and the first group one to
      three. Only one kind of thousands separator may be used in a number.
    - Decimals have one or two digits; "1.5" is 150 cents. There must be a digit before the mark.
    - Brackets around the whole text, or a "-" at its very start or directly before the number,
      make the amount negative. Both at once is an error, and so are two "-".
    - Spaces around the whole text are ignored. Everything else raises ValueError.
    """
`,
    solution: String.raw`
import re


def parse_money(text):
    codes = {"€": "EUR", "$": "USD", "£": "GBP", "EUR": "EUR", "USD": "USD", "GBP": "GBP"}
    rest = text.strip()
    signs = 0
    if rest.startswith("(") and rest.endswith(")"):
        signs += 1
        rest = rest[1:-1].strip()
    if rest.startswith("-"):
        signs += 1
        rest = rest[1:].lstrip()
    unit = r"(€|\$|£|EUR|USD|GBP)"
    number = r"(-?)(\d(?:[\d.,' ]*\d)?)"
    before = re.fullmatch(unit + r" *" + number, rest, re.I | re.ASCII)
    after = re.fullmatch(number + r" *" + unit, rest, re.I | re.ASCII)
    if before:
        symbol, minus, digits = before.groups()
    elif after:
        minus, digits, symbol = after.groups()
    else:
        raise ValueError(text)
    signs += minus == "-"
    if signs > 1:
        raise ValueError(text)
    dots, commas = digits.count("."), digits.count(",")
    mark = None
    if dots and commas:
        mark = "." if digits.rfind(".") > digits.rfind(",") else ","
        if digits.count(mark) > 1:
            raise ValueError(text)
    elif dots + commas == 1:
        one = "." if dots else ","
        tail = len(digits) - digits.index(one) - 1
        if tail in (1, 2):
            mark = one
        elif tail != 3:
            raise ValueError(text)
    whole, _, cents = digits.partition(mark) if mark else (digits, "", "")
    if mark and not re.fullmatch(r"\d{1,2}", cents, re.ASCII):
        raise ValueError(text)
    separators = set(re.findall(r"\D", whole))
    if len(separators) > 1:
        raise ValueError(text)
    if separators:
        groups = whole.split(separators.pop())
        if not 1 <= len(groups[0]) <= 3 or any(len(g) != 3 for g in groups[1:]):
            raise ValueError(text)
        whole = "".join(groups)
    amount = int(whole) * 100 + int((cents or "0").ljust(2, "0"))
    return codes[symbol.upper()], -amount if signs else amount
`,
    test: String.raw`
def check(candidate):
    assert candidate("€12") == ("EUR", 1200)
    assert candidate("12.50 usd") == ("USD", 1250)
    assert candidate("£ 1,234.56") == ("GBP", 123456)
    assert candidate("1.234,56 EUR") == ("EUR", 123456)
    assert candidate("1.5€") == ("EUR", 150)
    assert candidate("$1,234") == ("USD", 123400)
    assert candidate("$1.234") == ("USD", 123400)
    assert candidate("1.234.567 €") == ("EUR", 123456700)
    assert candidate("1 234 567,8 €") == ("EUR", 123456780)
    assert candidate("USD 1'000.00") == ("USD", 100000)
    assert candidate("($5.00)") == ("USD", -500)
    assert candidate("-£3") == ("GBP", -300)
    assert candidate("£-3") == ("GBP", -300)
    assert candidate("  -0,5 eur ") == ("EUR", -50)
    assert candidate("0.05 GBP") == ("GBP", 5)
    assert candidate("123,456 $") == ("USD", 12345600)
    for bad in ["", "12", "€", "12 34 €", "€1,23,456", "€1.2345", "€.50", "€5.", "(-€5)", "($5", "$5)", "-€-5", "€1,234.567", "€ 1.234 567", "€12 USD", "1234,567.89.1 €", "$1,2345.00", "YEN 5"]:
        try:
            candidate(bad)
        except ValueError:
            continue
        assert False, bad
`,
  },
  {
    name: 'dominoes',
    entryPoint: 'tilings',
    prompt: String.raw`
def tilings(rows: list[str]) -> int:
    """Count the ways to cover the free squares of a board with 1 by 2 dominoes.

    The board is given as texts of equal length, where "." is a free square and "#" a blocked one.
    Every free square is covered by exactly one domino, and a domino lies flat or upright on two
    free squares. In addition, no domino may lie upright in the first column or in the last one.

    A board without free squares, or without rows, has 1 way. Boards are up to 12 by 12.
    """
`,
    solution: String.raw`
def tilings(rows):
    if not rows or not rows[0]:
        return 1
    width = len(rows[0])
    states = {0: 1}
    for r, row in enumerate(rows):
        for c in range(width):
            after = {}
            for mask, ways in states.items():
                covered = mask >> c & 1
                rest = mask & ~(1 << c)
                if row[c] == "#":
                    if not covered:
                        after[rest] = after.get(rest, 0) + ways
                    continue
                if covered:
                    after[rest] = after.get(rest, 0) + ways
                    continue
                if 0 < c < width - 1 and r + 1 < len(rows) and rows[r + 1][c] == ".":
                    down = rest | 1 << c
                    after[down] = after.get(down, 0) + ways
                if c + 1 < width and row[c + 1] == "." and not mask >> (c + 1) & 1:
                    flat = rest | 1 << (c + 1)
                    after[flat] = after.get(flat, 0) + ways
            states = after
    return states.get(0, 0)
`,
    test: String.raw`
def check(candidate):
    assert candidate([]) == 1
    assert candidate(["##", "##"]) == 1
    assert candidate([".."]) == 1
    assert candidate(["."]) == 0
    assert candidate(["..", ".."]) == 1
    assert candidate([".", "."]) == 0
    assert candidate(["....", "...."]) == 1
    assert candidate(["#..#", "#..#"]) == 2
    assert candidate(["#.#", "#.#"]) == 1
    assert candidate(["...", "..."]) == 0
    assert candidate(["......", "......"]) == 2
    assert candidate(["#...", "...."]) == 0
    assert candidate(["#...", "#..."]) == 1
    assert candidate(["." * 12] * 12) == _brute(12, 12)


def _brute(height, width):
    # The same count by whole rows: which columns a row's upright dominoes reach down into.
    inner = [m for m in range(1 << width) if not m & 1 and not m >> (width - 1) & 1]

    def even_gaps(mask):
        run = 0
        for c in range(width + 1):
            if c == width or mask >> c & 1:
                if run % 2:
                    return False
                run = 0
            else:
                run += 1
        return True

    good = [even_gaps(m) for m in range(1 << width)]
    ways = {0: 1}
    for row in range(height):
        after = {}
        for above, n in ways.items():
            for below in inner if row + 1 < height else [0]:
                if not above & below and good[above | below]:
                    after[below] = after.get(below, 0) + n
        ways = after
    return ways.get(0, 0)
`,
  },
  {
    name: 'outline',
    entryPoint: 'number_outline',
    prompt: String.raw`
def number_outline(lines: list[str]) -> list[str]:
    """Number an outline whose depth is given by indentation.

    - Leading spaces give the depth, two for each level. An odd number of spaces, or a line more
      than one level deeper than the item before it, raises ValueError. So does a first item that
      is indented.
    - Items are numbered "1", "1.1", "1.1.1" and so on. The result has the number, a space and the
      text of the item, without indentation and without spaces at the end.
    - A blank line (only spaces) stays in the result as "" and changes nothing.
    - An item that starts with "!" is not numbered and uses no number: it is given as "- " and its
      text without the "!" and the spaces after it. It counts as an item for the depth rule, and
      items below it are numbered as if they belonged to the numbered item before it on its level.
      If there is none, they belong to number 0.
    - An item that starts with "=N " (N a whole number), such as "=5 Results", takes the number N
      on its level, and the ones after it count on from there. The "=N " is not part of the text.
    """
`,
    solution: String.raw`
import re


def number_outline(lines):
    out = []
    counters = []
    before = -1
    for line in lines:
        text = line.strip(" ")
        if not text:
            out.append("")
            continue
        spaces = len(line) - len(line.lstrip(" "))
        depth = spaces // 2
        if spaces % 2 or depth > before + 1:
            raise ValueError(line)
        before = depth
        del counters[depth + 1:]
        if len(counters) == depth:
            counters.append(0)
        if text.startswith("!"):
            out.append("- " + text[1:].lstrip(" "))
            continue
        fixed = re.match(r"=(\d+) +", text)
        if fixed:
            counters[depth] = int(fixed.group(1))
            text = text[fixed.end():]
        else:
            counters[depth] += 1
        out.append(".".join(map(str, counters)) + " " + text)
    return out
`,
    test: String.raw`
def check(candidate):
    assert candidate([]) == []
    assert candidate(["A", "B"]) == ["1 A", "2 B"]
    assert candidate(["A", "  B", "  C  ", "    D", "E", "  F"]) == ["1 A", "1.1 B", "1.2 C", "1.2.1 D", "2 E", "2.1 F"]
    assert candidate(["A", "   ", "  B"]) == ["1 A", "", "1.1 B"]
    assert candidate(["A", "! note", "B"]) == ["1 A", "- note", "2 B"]
    assert candidate(["A", "  B", "!x", "  C"]) == ["1 A", "1.1 B", "- x", "1.1 C"]
    assert candidate(["!x", "  C", "D"]) == ["- x", "0.1 C", "1 D"]
    assert candidate(["=5 Results", "Next", "  =3 a", "  b"]) == ["5 Results", "6 Next", "6.3 a", "6.4 b"]
    assert candidate(["=x", "A"]) == ["1 =x", "2 A"]
    assert candidate(["A", "  !n", "    c", "  d"]) == ["1 A", "- n", "1.0.1 c", "1.1 d"]
    for bad in [["  A"], ["A", " B"], ["A", "    B"], ["A", "  B", "C", "    D"]]:
        try:
            candidate(bad)
        except ValueError:
            continue
        assert False, bad
`,
  },
  {
    name: 'route',
    entryPoint: 'cheapest_trip',
    prompt: String.raw`
def cheapest_trip(roads: list[tuple[str, str, int]], fuel: dict[str, int], start: str, goal: str, tank: int) -> int | None:
    """Return the lowest fuel cost of a trip from start to goal, or None when there is none.

    Each road (a, b, distance) can be driven both ways and uses 1 litre per unit of distance. The
    tank holds 'tank' litres and is empty at the start. 'fuel' gives the price of a litre in the
    towns that sell it; in the others nothing can be bought. In a town that sells fuel any whole
    number of litres can be bought, up to a full tank. Towns and roads may be visited more than
    once. Fuel left at the goal is worth nothing. There may be several roads between two towns.
    """
`,
    solution: String.raw`
import heapq


def cheapest_trip(roads, fuel, start, goal, tank):
    near = {}
    for a, b, distance in roads:
        near.setdefault(a, []).append((b, distance))
        near.setdefault(b, []).append((a, distance))
    best = {(start, 0): 0}
    queue = [(0, start, 0)]
    while queue:
        cost, town, litres = heapq.heappop(queue)
        if town == goal:
            return cost
        if best[(town, litres)] < cost:
            continue
        options = []
        if town in fuel and litres < tank:
            options.append((cost + fuel[town], town, litres + 1))
        for other, distance in near.get(town, []):
            if distance <= litres:
                options.append((cost, other, litres - distance))
        for option in options:
            key = (option[1], option[2])
            if option[0] < best.get(key, float("inf")):
                best[key] = option[0]
                heapq.heappush(queue, option)
    return None
`,
    test: String.raw`
def check(candidate):
    assert candidate([], {}, "a", "a", 10) == 0
    assert candidate([("a", "b", 5)], {"a": 2}, "a", "b", 10) == 10
    assert candidate([("a", "b", 5)], {"b": 2}, "a", "b", 10) is None
    assert candidate([("a", "b", 11)], {"a": 2}, "a", "b", 10) is None
    # Fill up where it is cheap, up to the tank.
    assert candidate([("a", "b", 5), ("b", "c", 7)], {"a": 1, "b": 9}, "a", "c", 10) == 10 + 18
    assert candidate([("a", "b", 5), ("b", "c", 7)], {"a": 1, "b": 9}, "a", "c", 12) == 12
    # A detour to a cheaper town and back.
    assert candidate([("a", "x", 1), ("a", "b", 10)], {"a": 10, "x": 1}, "a", "b", 11) == 10 + 11
    assert candidate([("a", "b", 4), ("a", "b", 3), ("b", "c", 3)], {"a": 5}, "a", "c", 6) == 30
    assert candidate([("a", "b", 3), ("c", "d", 1)], {"a": 1, "c": 1}, "a", "d", 9) is None
    assert candidate([("a", "b", 2), ("b", "c", 2), ("a", "c", 9)], {"a": 3, "b": 1}, "a", "c", 9) == 8
`,
  },
  {
    name: 'logs',
    entryPoint: 'merge_logs',
    prompt: String.raw`
def merge_logs(logs: dict[str, list[tuple[int, str]]], window: int) -> list[str]:
    """Merge the logs of several servers into one list of lines.

    'logs' maps a server name to its entries (time, message), sorted by time.

    - Entries are ordered by time, then by server name, then by their order in that server's log.
    - The same message from different servers is one event when each entry comes at most 'window'
      after the event's FIRST entry. A server can be in an event only once: when it repeats the
      message, the repeat starts a new event (or joins a later one it is not in yet). An entry
      joins the oldest event it can join.
    - Each event is one line, "TIME SERVERS MESSAGE", where TIME is the time of its first entry and
      SERVERS the names in alphabetical order, joined with "+". Events are listed in the order of
      their first entries.
    - When every server in 'logs' is in the event and there are at least two, SERVERS is "all".
    """
`,
    solution: String.raw`
def merge_logs(logs, window):
    entries = sorted(
        (time, server, index, message)
        for server, log in logs.items()
        for index, (time, message) in enumerate(log)
    )
    events = []
    for time, server, _, message in entries:
        for event in events:
            if event[2] == message and time - event[0] <= window and server not in event[1]:
                event[1].add(server)
                break
        else:
            events.append((time, {server}, message))
    lines = []
    for time, servers, message in events:
        everyone = len(logs) >= 2 and len(servers) == len(logs)
        lines.append(f"{time} {'all' if everyone else '+'.join(sorted(servers))} {message}")
    return lines
`,
    test: String.raw`
def check(candidate):
    assert candidate({}, 5) == []
    assert candidate({"a": [(1, "up")]}, 5) == ["1 a up"]
    assert candidate({"b": [(1, "up")], "a": [(3, "up")]}, 2) == ["1 all up"]
    assert candidate({"b": [(1, "up")], "a": [(4, "up")]}, 2) == ["1 b up", "4 a up"]
    assert candidate({"b": [(1, "x")], "a": [(1, "y")]}, 0) == ["1 a y", "1 b x"]
    # The window is measured from the first entry, not the last.
    assert candidate({"a": [(0, "m")], "b": [(3, "m")], "c": [(6, "m")]}, 4) == ["0 a+b m", "6 c m"]
    # A repeat from the same server starts another event, which others may join later.
    assert candidate({"a": [(0, "m"), (1, "m")], "b": [(2, "m"), (3, "m")], "c": []}, 5) == ["0 a+b m", "1 a+b m"]
    assert candidate({"a": [(0, "m"), (0, "n"), (0, "m")]}, 9) == ["0 a m", "0 a n", "0 a m"]
    assert candidate({"b": [(5, "z")], "a": [(5, "z")], "c": [(5, "q")]}, 0) == ["5 a+b z", "5 c q"]
    assert candidate({"a": [(0, "m")], "b": []}, 1) == ["0 a m"]
`,
  },
  {
    name: 'roman',
    entryPoint: 'roman_sum',
    prompt: String.raw`
def roman_sum(expression: str) -> str:
    """Work out a sum of Roman numerals such as "XIV + VI - IX" and return it as a Roman numeral.

    - The expression has numerals joined by "+" and "-", worked out from left to right, with any
      number of spaces around them. Numerals may be in upper or lower case, but not mixed within
      one numeral. The result is in upper case.
    - Numerals are 1 to 3999 in the one standard form: "IIII", "VX", "IC" and "XM" are not valid.
    - "N" (or "n") stands for zero, both in the expression and as a result.
    - A result below zero is written with "-" in front, such as "-IV". A running total may go
      below zero or above 3999 on the way.
    - ValueError when a numeral or the form of the expression is not valid, or when the result is
      above 3999 or below -3999.
    """
`,
    solution: String.raw`
import re


def roman_sum(expression):
    table = [(1000, "M"), (900, "CM"), (500, "D"), (400, "CD"), (100, "C"), (90, "XC"),
             (50, "L"), (40, "XL"), (10, "X"), (9, "IX"), (5, "V"), (4, "IV"), (1, "I")]

    def write(n):
        if n == 0:
            return "N"
        out = ""
        for value, letters in table:
            while n >= value:
                out += letters
                n -= value
        return out

    def read(text):
        if text not in (text.upper(), text.lower()) or not re.fullmatch(r"[A-Za-z]+", text):
            raise ValueError(text)
        letters = text.upper()
        if letters == "N":
            return 0
        rest, total = letters, 0
        for value, symbol in table:
            while rest.startswith(symbol):
                total += value
                rest = rest[len(symbol):]
        if rest or total > 3999 or write(total) != letters:
            raise ValueError(text)
        return total

    parts = re.split(r"([+-])", expression)
    total = read(parts[0].strip(" "))
    for sign, part in zip(parts[1::2], parts[2::2]):
        value = read(part.strip(" "))
        total += value if sign == "+" else -value
    if abs(total) > 3999:
        raise ValueError(expression)
    return ("-" if total < 0 else "") + write(abs(total))
`,
    test: String.raw`
def check(candidate):
    assert candidate("XIV + VI - IX") == "XI"
    assert candidate("x") == "X"
    assert candidate("  mcmxciv+vi ") == "MM"
    assert candidate("V - V") == "N"
    assert candidate("n - iv") == "-IV"
    assert candidate("I-II+III") == "II"
    assert candidate("MMMCMXCIX + X - X") == "MMMCMXCIX"
    assert candidate("N") == "N"
    assert candidate("N - MMMCMXCIX") == "-MMMCMXCIX"
    for bad in ["", "IIII", "VX", "IC", "XM", "Xi", "X +", "+ X", "X X", "X + + I", "MMMM", "MMMCMXCIX + I", "5 + V", "- X", "LL", "IXI", "X * I", "NN"]:
        try:
            candidate(bad)
        except ValueError:
            continue
        assert False, bad
`,
  },
  {
    name: 'ledger',
    entryPoint: 'settle',
    prompt: String.raw`
def settle(expenses: list[tuple[str, int, list[str]]]) -> list[tuple[str, str, int]]:
    """Work out who pays whom after a shared trip. Return payments (from, to, cents).

    Each expense is (payer, cents, people): the payer paid for all the people listed, who share it
    equally. The payer may or may not be among them. Cents that cannot be shared equally are paid
    one each by the people who come first in the list. A person listed twice has two shares.

    Then the debts are settled like this until nobody owes anything:

    - take the person who owes the most and the person who is owed the most; a tie goes to the name
      that comes first in the alphabet;
    - the first pays the second as much as possible: the smaller of the two amounts;
    - repeat with the amounts that are left.

    The payments are returned in the order they are made. An expense with nobody listed raises
    ValueError.
    """
`,
    solution: String.raw`
def settle(expenses):
    balance = {}
    for payer, cents, people in expenses:
        if not people:
            raise ValueError(payer)
        balance[payer] = balance.get(payer, 0) + cents
        share, spare = divmod(cents, len(people))
        for i, person in enumerate(people):
            balance[person] = balance.get(person, 0) - share - (1 if i < spare else 0)
    payments = []
    while any(balance.values()):
        debtor = min(balance, key=lambda p: (balance[p], p))
        creditor = min(balance, key=lambda p: (-balance[p], p))
        amount = min(-balance[debtor], balance[creditor])
        payments.append((debtor, creditor, amount))
        balance[debtor] += amount
        balance[creditor] -= amount
    return payments
`,
    test: String.raw`
def check(candidate):
    assert candidate([]) == []
    assert candidate([("a", 100, ["a"])]) == []
    assert candidate([("a", 100, ["a", "b"])]) == [("b", "a", 50)]
    assert candidate([("a", 100, ["b"])]) == [("b", "a", 100)]
    assert candidate([("a", 100, ["b", "c", "a"])]) == [("b", "a", 34), ("c", "a", 33)]
    assert candidate([("a", 90, ["a", "b", "c"]), ("b", 30, ["a", "b", "c"])]) == [("c", "a", 40), ("b", "a", 10)]
    assert candidate([("a", 100, ["b", "c"]), ("d", 100, ["b", "c"])]) == [("b", "a", 100), ("c", "d", 100)]
    assert candidate([("a", 10, ["b", "b", "c"])]) == [("b", "a", 7), ("c", "a", 3)]
    assert candidate([("x", 300, ["p", "q", "r"]), ("y", 120, ["p", "q"]), ("p", 40, ["r"])]) == [
        ("q", "x", 160), ("r", "x", 140), ("p", "y", 120)]
    assert candidate([("a", 5, ["b"]), ("b", 5, ["a"])]) == []
    try:
        candidate([("a", 5, [])])
    except ValueError:
        return
    assert False
`,
  },
];

/** The problems as the grader takes them; the solution here is the whole function. */
export const CODE_HARD: ReadonlyArray<CodeProblem> = PROBLEMS.map((problem) => ({
  id: `code-hard/${problem.name}`,
  prompt: problem.prompt.trim(),
  entryPoint: problem.entryPoint,
  test: problem.test.trim(),
  solution: problem.solution.trim(),
}));
