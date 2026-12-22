# shared-table

The dining philosophers in C. Philosophers sit around a table with one fork between each pair; to eat they need both forks next to them, then they sleep, then they think, and if one goes too long without eating they die. Each philosopher is a POSIX thread, each fork a mutex taken lowest number first, and the main thread reports starvation within a millisecond.

> Personal learning project: threads, mutexes and timing, in C.

**[Watch a table in the browser](https://mlrcbsousa.github.io/shared-table/demo/)** · **[Documentation](https://mlrcbsousa.github.io/shared-table/)**

[![Tests](https://github.com/mlrcbsousa/shared-table/actions/workflows/test.yml/badge.svg)](https://github.com/mlrcbsousa/shared-table/actions/workflows/test.yml)
[![Docs](https://github.com/mlrcbsousa/shared-table/actions/workflows/pages.yml/badge.svg)](https://github.com/mlrcbsousa/shared-table/actions/workflows/pages.yml)

![The visualiser: five philosophers at a table, forks in use, and a timeline of eating, sleeping and waiting](docs/assets/visualiser.png)

## Quick start

```bash
make                          # builds philo/philo
./philo/philo 5 800 200 200   # philosophers, time_to_die, time_to_eat, time_to_sleep [, meals]
./philo/philo 4 310 200 100   # one philosopher dies at 311 ms
make test                     # runs the classic cases and checks the log
make tsan                     # the same checks under ThreadSanitizer
make help                     # all targets
```

Each line of output is `<ms> <philosopher> <action>`: `has taken a fork`, `is eating`, `is sleeping`, `is thinking` or `died`.

## Layout

| Path | What |
| --- | --- |
| `philo/` | the program and its Makefile |
| `philo/tests/check.py` | runs the classic cases and checks the log: on-time deaths, no shared forks, meal counts, bad arguments |
| `web/` | the visualiser: a TypeScript model of the same rules, with Playwright tests |
| `docs/`, `website/` | the documentation site |

## AI usage

An AI assistant helped write the docs site, the browser visualiser, the log checker tests and the explanations in the docs.
