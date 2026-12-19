# The program lives in philo/ (its own Makefile); this one adds the docs site
# and the visualiser.

all:		## build philo/philo
			$(MAKE) -C philo

test:		## log checks on the standard cases (philo/tests/check.py)
			$(MAKE) -C philo test

tsan:		## the same checks on a ThreadSanitizer build
			$(MAKE) -C philo tsan

style:		## norminette
			norminette philo

web:		## the visualiser (web/dist)
			cd web && npm ci && npm run build

docs:		web  ## docs site in site/ (visualiser at /demo/)
			cd website && npm ci && npm run build
			rm -rf site && cp -r website/out site

docs-serve:	web  ## live-reload docs at http://localhost:3000
			cd website && npm ci && npm run dev

e2e:		docs  ## Playwright on the built site (SITE_URL=... for the live one)
			cd web && npx playwright test

clean:
			$(MAKE) -C philo clean

fclean:
			$(MAKE) -C philo fclean
			rm -rf site

re:			fclean all

help:		## list targets
			@grep -E '^[a-z0-9-]+:.*##' Makefile | sed 's/:.*##/\t/' | expand -t 14

.PHONY:		all test tsan style web docs docs-serve e2e clean fclean re help
