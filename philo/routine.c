/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   routine.c                                          :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: msousa <mlrcbsousa@gmail.com>              +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2022/03/11 00:37:39 by msousa            #+#    #+#             */
/*   Updated: 2022/03/11 00:47:17 by msousa           ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

#include "philo.h"

t_bool	is_stopped(t_app *self)
{
	t_bool	stop;

	pthread_mutex_lock(&self->m_state);
	stop = self->stop;
	pthread_mutex_unlock(&self->m_state);
	return (stop);
}

/* Sleeps ms milliseconds, waking early once the simulation stops */
void	wait_ms(t_app *self, long ms)
{
	long	end;

	end = ft_timenow() + ms;
	while (ft_timenow() < end && !is_stopped(self))
		usleep(500);
}

/* The eating timestamp is taken once, under m_state, and used for both
** last_meal and the log line, so the monitor and the log always agree */
static void	log_state_change(t_philo *philo, t_state state)
{
	static char	*logs[4] = {"has taken a fork", "is eating", "is sleeping",
		"is thinking"};
	t_app		*self;
	long		now;

	self = philo->self;
	pthread_mutex_lock(&self->m_state);
	now = ft_timenow();
	if (state == EAT)
	{
		pthread_mutex_lock(&philo->m_meal);
		philo->last_meal = now;
		pthread_mutex_unlock(&philo->m_meal);
	}
	if (!self->stop)
		printf("%ld %d %s\n", now - self->starttime, philo->id, logs[state]);
	pthread_mutex_unlock(&self->m_state);
}

/* Forks are always taken lowest index first, so no waiting cycle can form */
static void	eat(t_app *self, t_philo *philo)
{
	pthread_mutex_lock(philo->fork_first);
	log_state_change(philo, FORK);
	if (philo->fork_first == philo->fork_second)
	{
		wait_ms(self, (long)self->time_to_die * 2);
		pthread_mutex_unlock(philo->fork_first);
		return ;
	}
	pthread_mutex_lock(philo->fork_second);
	log_state_change(philo, FORK);
	log_state_change(philo, EAT);
	wait_ms(self, self->time_to_eat);
	pthread_mutex_lock(&philo->m_meal);
	philo->times_eaten++;
	pthread_mutex_unlock(&philo->m_meal);
	pthread_mutex_unlock(philo->fork_second);
	pthread_mutex_unlock(philo->fork_first);
}

/* With an odd count, thinking long enough lets the hungriest neighbour in */
void	*routine(void *data)
{
	t_philo	*philo;
	t_app	*self;
	long	think;

	philo = (t_philo *)data;
	self = philo->self;
	think = 0;
	if (self->count % 2)
		think = self->time_to_eat * 2 - self->time_to_sleep;
	if (think < 0)
		think = 0;
	if (philo->id % 2 == 0)
		wait_ms(self, self->time_to_eat / 2);
	while (!is_stopped(self))
	{
		eat(self, philo);
		log_state_change(philo, SLEEP);
		wait_ms(self, self->time_to_sleep);
		log_state_change(philo, THINK);
		wait_ms(self, think);
	}
	return (NULL);
}
