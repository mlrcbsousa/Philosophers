// A millisecond-by-millisecond model of philo/: the same rules as the C, without
// threads, so a run is repeatable and can be drawn and scrubbed.
//
// - Philosopher i (1-based) sits between fork i and fork i % n + 1 and always
//   takes the lower-numbered one first, so no waiting cycle can form. With one
//   philosopher both are the same fork: it takes it, waits, and dies.
// - Even ids start time_to_eat / 2 ms late, so neighbours don't collide at once.
// - A fork is a mutex: whoever asked first gets it when it is put down.
// - After eating: put both forks down, sleep, think. With an odd number of
//   philosophers, thinking lasts 2 * time_to_eat - time_to_sleep ms (at least
//   0), which lets the hungriest neighbour in; with an even number, 0.
// - A philosopher dies when now - last meal start > time_to_die (the C's
//   monitor checks the same condition). Nothing is printed after a death.
// - With a meal count, the run ends once every philosopher has eaten that many
//   times.

export type Params = { n: number; die: number; eat: number; sleep: number; must?: number };
export type Action = "has taken a fork" | "is eating" | "is sleeping" | "is thinking" | "died";
export type Event = { t: number; id: number; act: Action };
export type State = "start" | "waiting" | "eating" | "sleeping" | "thinking" | "done" | "dead";
export type Span = { id: number; state: State; from: number; to: number };
export type Result = { events: Event[]; spans: Span[]; meals: number[]; death: Event | null; end: number; full: boolean };

type Philo = { id: number; state: State; since: number; until: number; lastMeal: number; meals: number; held: number };

export function validate(p: Params): string | null {
  const ints = [p.n, p.die, p.eat, p.sleep, ...(p.must === undefined ? [] : [p.must])];
  if (ints.some((v) => !Number.isInteger(v) || v < 0 || v > 2147483647)) return "every argument must be a whole number from 0 to 2147483647";
  if (p.n < 1 || p.n > 200) return "between 1 and 200 philosophers";
  if (p.must === 0) return "the meal count must be at least 1";
  return null;
}

export function simulate(p: Params, limit = 20_000): Result {
  const { n, die, eat, sleep, must } = p;
  const forks: (number | null)[] = Array(n + 1).fill(null); // fork k -> holder id
  const queue: number[][] = Array.from({ length: n + 1 }, () => []);
  const ph: Philo[] = Array.from({ length: n }, (_, i) => ({ id: i + 1, state: "start", since: 0, until: (i + 1) % 2 ? 0 : Math.floor(eat / 2), lastMeal: 0, meals: 0, held: 0 }));
  const events: Event[] = [];
  const spans: Span[] = [];
  let death: Event | null = null;
  const first = (x: Philo) => Math.min(x.id, (x.id % n) + 1);
  const second = (x: Philo) => Math.max(x.id, (x.id % n) + 1);
  const think = n % 2 ? Math.max(0, 2 * eat - sleep) : 0;

  const log = (t: number, x: Philo, act: Action) => { if (!death) events.push({ t, id: x.id, act }); };
  const enter = (t: number, x: Philo, state: State, until = Infinity) => {
    if (x.since < t) spans.push({ id: x.id, state: x.state, from: x.since, to: t });
    x.state = state; x.since = t; x.until = until;
  };

  // Ask for the next fork; true once both are held.
  const want = (t: number, x: Philo): boolean => {
    while (x.held < 2) {
      const f = x.held === 0 ? first(x) : second(x);
      if (forks[f] === null && (queue[f].length === 0 || queue[f][0] === x.id)) {
        if (queue[f][0] === x.id) queue[f].shift();
        forks[f] = x.id; x.held++;
        log(t, x, "has taken a fork");
      } else {
        if (!queue[f].includes(x.id)) queue[f].push(x.id);
        return false;
      }
    }
    return true;
  };
  const startEating = (t: number, x: Philo) => { log(t, x, "is eating"); x.lastMeal = t; enter(t, x, "eating", t + eat); };

  let t = 0;
  let full = false;
  for (; t <= limit; t++) {
    // 1. timed transitions, in id order: eating -> sleeping (forks down), sleeping -> thinking, start -> waiting
    for (const x of ph) {
      if (x.state === "eating" && t >= x.until) {
        x.meals++;
        forks[first(x)] = null; forks[second(x)] = null; x.held = 0;
        log(t, x, "is sleeping");
        enter(t, x, "sleeping", t + sleep);
      } else if (x.state === "sleeping" && t >= x.until) {
        log(t, x, "is thinking");
        enter(t, x, "thinking", t + think);
      }
    }
    // 2. whoever is free to ask for forks does so (the longest waiting first, per fork queue)
    for (let pass = 0; pass < 2; pass++)
      for (const x of ph) {
        if (x.state === "start" && t >= x.until) enter(t, x, "waiting");
        if (x.state === "thinking" && t >= x.until) enter(t, x, "waiting");
        if (x.state === "waiting" && want(t, x)) startEating(t, x);
      }
    // 3. deaths (the C's guard: now >= last meal + time_to_die), first id wins
    if (!death)
      for (const x of ph)
        if (t > x.lastMeal + die) {
          log(t, x, "died");
          death = { t, id: x.id, act: "died" };
          enter(t, x, "dead");
          break;
        }
    if (death) break;
    if (must && ph.every((x) => x.meals >= must)) { full = true; break; }
  }
  const end = Math.min(t, limit);
  for (const x of ph) spans.push({ id: x.id, state: x.state, from: x.since, to: Math.max(end, x.since) });
  return { events, spans: spans.filter((s) => s.to > s.from || s.state === "dead"), meals: ph.map((x) => x.meals), death, end, full };
}

/** The same checks as philo/tests/check.py, on a simulated log. */
export function check(p: Params, r: Result): string[] {
  const problems: string[] = [];
  const eatingSince = new Map<number, number>();
  let last = -1;
  let dead = false;
  const lastMeal = new Map<number, number>();
  for (const e of r.events) {
    if (dead) { problems.push(`${e.t} ${e.id} ${e.act} after the death`); break; }
    if (e.t < last) problems.push(`time went back at ${e.t}`);
    last = e.t;
    if (e.act === "is eating") {
      for (const o of [(e.id % p.n) + 1, ((e.id - 2 + p.n) % p.n) + 1])
        if (o !== e.id && eatingSince.has(o) && e.t < eatingSince.get(o)! + p.eat - 1) problems.push(`${e.id} and ${o} ate at once at ${e.t}`);
      eatingSince.set(e.id, e.t);
      lastMeal.set(e.id, e.t);
    }
    if (e.act === "died") {
      dead = true;
      const late = e.t - ((lastMeal.get(e.id) ?? 0) + p.die);
      if (late < 0 || late > 10) problems.push(`${e.id} died ${late} ms from its deadline`);
    }
  }
  return problems;
}
