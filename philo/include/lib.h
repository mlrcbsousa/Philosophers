#ifndef LIB_H
# define LIB_H

# include <stdlib.h>
# include <sys/time.h>
# include <unistd.h>

# include "ft_boolean.h"

t_bool	ft_isdigit(int c);
t_bool	ft_isnumber_u(char *str);
long	ft_timenow(void);

#endif
