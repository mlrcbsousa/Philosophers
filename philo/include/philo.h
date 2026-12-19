/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   philo.h                                            :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: msousa <mlrcbsousa@gmail.com>              +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2022/03/11 00:38:05 by msousa            #+#    #+#             */
/*   Updated: 2022/03/11 00:42:05 by msousa           ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

#ifndef PHILO_H
# define PHILO_H

# include <pthread.h>
# include <stdio.h>

# include "lib.h"

// Enums
typedef enum e_state
{
	FORK,
	EAT,
	SLEEP,
	THINK
}	t_state;

// Structs
typedef struct s_app	t_app;
typedef struct s_philo	t_philo;

/* m_meal guards last_meal and times_eaten */
struct s_philo
{
	t_app			*self;
	int				id;
	int				times_eaten;
	long			last_meal;
	pthread_t		thread;
	pthread_mutex_t	*fork_first;
	pthread_mutex_t	*fork_second;
	pthread_mutex_t	m_meal;
};

/* m_state guards stop and every printf, so nothing prints after a death */
struct s_app
{
	int				count;
	int				time_to_die;
	int				time_to_eat;
	int				time_to_sleep;
	int				times_must_eat;
	long			starttime;
	t_bool			stop;
	t_philo			*philo;
	pthread_mutex_t	*forks;
	pthread_mutex_t	m_state;
};

// Functions
void	*routine(void *data);
t_bool	is_stopped(t_app *self);
void	wait_ms(t_app *self, long ms);

#endif
