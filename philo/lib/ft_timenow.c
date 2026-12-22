#include "lib.h"

long	ft_timenow(void)
{
	long			time_ms;
	struct timeval	time;

	gettimeofday(&time, NULL);
	time_ms = (time.tv_sec * 1000) + (time.tv_usec / 1000);
	return (time_ms);
}
