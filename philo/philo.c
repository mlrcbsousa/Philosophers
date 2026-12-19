/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   philo.c                                            :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: msousa <mlrcbsousa@gmail.com>              +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2022/03/11 00:37:31 by msousa            #+#    #+#             */
/*   Updated: 2022/03/11 00:46:07 by msousa           ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

#include "philo.h"

/* A positive int written as plain digits, or -1 */
static int	parse_arg(char *str)
{
	long	value;
	int		digits;

	if (!ft_isnumber_u(str))
		return (-1);
	value = 0;
	digits = 0;
	while (str[digits] && digits < 11)
		value = value * 10 + str[digits++] - '0';
	if (str[digits] || value <= 0 || value > 2147483647)
		return (-1);
	return ((int)value);
}

static t_bool	app_init(t_app *self, int argc, char **argv)
{
	int	i;

	self->times_must_eat = 0;
	if (argc != 4 && argc != 5)
		return (FALSE);
	self->count = parse_arg(argv[0]);
	self->time_to_die = parse_arg(argv[1]);
	self->time_to_eat = parse_arg(argv[2]);
	self->time_to_sleep = parse_arg(argv[3]);
	if (argc == 5)
		self->times_must_eat = parse_arg(argv[4]);
	if (self->count < 0 || self->time_to_die < 0 || self->time_to_eat < 0
		|| self->time_to_sleep < 0 || self->times_must_eat < 0)
		return (FALSE);
	self->stop = FALSE;
	self->philo = malloc(sizeof(t_philo) * self->count);
	self->forks = malloc(sizeof(pthread_mutex_t) * self->count);
	if (!self->philo || !self->forks)
		return (FALSE);
	pthread_mutex_init(&self->m_state, NULL);
	i = 0;
	while (i < self->count)
		pthread_mutex_init(self->forks + i++, NULL);
	return (TRUE);
}

/* Stops the simulation once; philo is the one who died, or NULL when
** everyone has eaten enough */
static void	stop(t_app *self, t_philo *philo)
{
	pthread_mutex_lock(&self->m_state);
	if (!self->stop && philo)
		printf("%ld %d died\n", ft_timenow() - self->starttime, philo->id);
	else if (!self->stop)
		printf("%d philosophers have eaten %d time(s)\n", self->count,
			self->times_must_eat);
	self->stop = TRUE;
	pthread_mutex_unlock(&self->m_state);
}

/* Runs on the main thread: one pass over every philosopher */
static t_bool	monitor_done(t_app *self)
{
	int		i;
	int		fed;
	t_bool	starved;
	t_philo	*philo;

	i = -1;
	fed = 0;
	while (++i < self->count)
	{
		philo = self->philo + i;
		pthread_mutex_lock(&philo->m_meal);
		starved = ft_timenow() - philo->last_meal > self->time_to_die;
		fed += (self->times_must_eat
				&& philo->times_eaten >= self->times_must_eat);
		pthread_mutex_unlock(&philo->m_meal);
		if (starved)
		{
			stop(self, philo);
			return (TRUE);
		}
	}
	if (fed == self->count)
		stop(self, NULL);
	return (fed == self->count);
}

int	main(int argc, char **argv)
{
	t_app	self;
	t_philo	*philo;
	int		i;

	if (!app_init(&self, argc - 1, argv + 1))
		return (printf("Error\n"), 1);
	self.starttime = ft_timenow();
	i = -1;
	while (++i < self.count)
	{
		philo = self.philo + i;
		*philo = (t_philo){&self, i + 1, 0, self.starttime, 0,
			self.forks + i, self.forks + (i + 1) % self.count, {{0}}};
		if ((i + 1) % self.count < i)
			philo->fork_first = self.forks + (i + 1) % self.count;
		if ((i + 1) % self.count < i)
			philo->fork_second = self.forks + i;
		pthread_mutex_init(&philo->m_meal, NULL);
		pthread_create(&philo->thread, NULL, routine, philo);
	}
	while (!monitor_done(&self))
		usleep(500);
	while (i--)
		pthread_join(self.philo[i].thread, NULL);
	return (free(self.philo), free(self.forks), 0);
}
