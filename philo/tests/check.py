#!/usr/bin/env python3
"""Run ./philo on the standard cases and check its log.

Every log line must be "<ms> <id> <action>". For each run the checker verifies:
timestamps never go back, nothing is printed after a death, neighbours never
eat at the same time (they share a fork), a death is reported within 10 ms of
the deadline, no one dies when no one should, and with a meal count the
program stops once everyone has eaten enough.

Usage: tests/check.py [./philo]
"""
import re
import subprocess
import sys

PHILO = sys.argv[1] if len(sys.argv) > 1 else "./philo"
LINE = re.compile(r"^(\d+) (\d+) (has taken a fork|is eating|is sleeping|is thinking|died)$")
TOLERANCE = 10  # ms, how late a death may be reported
results = []


def run(args, seconds):
    try:
        p = subprocess.run([PHILO, *map(str, args)], capture_output=True, text=True, timeout=seconds)
        sanitizer(p.stderr)
        return p.stdout, p.returncode, False
    except subprocess.TimeoutExpired as e:
        out = e.stdout.decode() if isinstance(e.stdout, bytes) else (e.stdout or "")
        sanitizer(e.stderr.decode() if isinstance(e.stderr, bytes) else (e.stderr or ""))
        return out, None, True


SAN = []


def sanitizer(err):
    """Remember the first sanitizer report (TSan/ASan builds) for the current case."""
    m = re.search(r"SUMMARY: (\w+Sanitizer: [^\n]*)", err)
    if m:
        SAN.append(m[1].split(" /")[0] + " (" + m[1].rsplit("/", 1)[-1] + ")")


def check(name, ok, why=""):
    if SAN:
        ok, why = False, "; ".join(filter(None, [why, SAN[0]]))
        SAN.clear()
    results.append(ok)
    print(f"  {'ok  ' if ok else 'FAIL'}  {name}{'' if ok else ': ' + why}")


def parse(out):
    events, other = [], []
    for raw in out.splitlines():
        m = LINE.match(raw)
        if m:
            events.append((int(m[1]), int(m[2]), m[3]))
        else:
            other.append(raw)
    return events, other


def analyse(name, args, events):
    n, die, eat = args[0], args[1], args[2]
    problems = []
    last_ts = -1
    last_meal = {i: 0 for i in range(1, n + 1)}
    eating_since = {}
    meals = {i: 0 for i in range(1, n + 1)}
    death = None
    for ts, pid, act in events:
        if death is not None:
            problems.append(f"'{ts} {pid} {act}' printed after the death")
            break
        if ts < last_ts:
            problems.append(f"time went back: {last_ts} then {ts}")
        last_ts = ts
        if not 1 <= pid <= n:
            problems.append(f"unknown philosopher {pid}")
            continue
        if act == "is eating":
            if ts - last_meal[pid] > die + TOLERANCE:
                problems.append(f"{pid} ate at {ts}, {ts - last_meal[pid]} ms after its last meal (time_to_die {die})")
            for other in (pid % n + 1, (pid - 2) % n + 1):
                if other != pid and other in eating_since and ts < eating_since[other] + eat - 1:
                    problems.append(f"{pid} started eating at {ts} while neighbour {other} ate since {eating_since[other]}")
            eating_since[pid] = ts
            last_meal[pid] = ts
            meals[pid] += 1
        elif act == "died":
            death = (ts, pid)
            late = ts - (last_meal[pid] + die)
            if late > TOLERANCE:
                problems.append(f"{pid} died at {ts}, reported {late} ms after its deadline {last_meal[pid] + die}")
            if late < 0:
                problems.append(f"{pid} died at {ts}, before its deadline {last_meal[pid] + die}")
    return problems, death, meals


def case(args, *, dies, seconds=4):
    name = "./philo " + " ".join(map(str, args))
    out, code, timed_out = run(args, seconds)
    events, other = parse(out)
    stray = [l for l in other if not re.match(r"^\d+ philosophers have eaten \d+ time\(s\)$", l)]
    problems, death, meals = analyse(name, args, events)
    if stray:
        problems.append(f"unexpected output {stray[:2]}")
    if code is not None and code < 0:
        problems.append(f"killed by signal {-code}")
    if dies and death is None:
        problems.append("expected a death, none reported")
    if not dies and death is not None:
        problems.append(f"{death[1]} died at {death[0]}")
    if len(args) == 5 and not dies:
        hungry = [p for p, m in meals.items() if m < args[4]]
        if hungry:
            problems.append(f"philosophers {hungry[:5]} ate fewer than {args[4]} times")
        if timed_out:
            problems.append(f"still running after {seconds} s although everyone had eaten enough")
    check(name, not problems, "; ".join(problems[:3]))


def error_case(args):
    name = "./philo " + " ".join(map(str, args)) if args else "./philo (no arguments)"
    out, code, timed_out = run(args, 3)
    problems = []
    if timed_out:
        problems.append("did not exit")
    elif code is not None and code < 0:
        problems.append(f"crashed with signal {-code}")
    elif "Error" not in out:
        problems.append(f"printed {out.strip()[:40]!r}, want Error")
    check(name + " is refused", not problems, "; ".join(problems))


print("argument errors")
for bad in ([], [5, 800, 200], [5, 800, 200, 200, 7, 1], [1, 2, 3, "hh"], [1, 2, 3, -214748],
            [0, 800, 200, 200], [2147483648, 800, 200, 200], [5, 800, 200, "200x"]):
    error_case(bad)

print("runs")
case([1, 800, 200, 200], dies=True)
case([5, 800, 200, 200], dies=False)
case([5, 800, 200, 200, 7], dies=False, seconds=10)
case([4, 410, 200, 200], dies=False)
case([4, 310, 200, 100], dies=True)
case([2, 410, 200, 200, 5], dies=False, seconds=10)

print(f"{sum(results)}/{len(results)} checks passed")
sys.exit(0 if all(results) else 1)
