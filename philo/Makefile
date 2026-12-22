CFLAGS	= -Wall -Wextra -Werror -pthread
CC		= gcc
RM		= rm -f
INC		= -Iinclude
OBJ		= ${SRC:.c=.o}
SRC		= 	philo.c \
			routine.c \
			lib/ft_isdigit.c \
			lib/ft_isnumber_u.c \
			lib/ft_timenow.c

NAME	= philo

${NAME}:	${OBJ}
			${CC} ${CFLAGS} ${OBJ} -o $@

%.o:%.c
			${CC} ${CFLAGS} ${INC} -c $< -o $@

all:		${NAME}

test:		${NAME}
			python3 tests/check.py ./${NAME}

tsan:
			${CC} ${CFLAGS} -g -fsanitize=thread ${INC} ${SRC} -o ${NAME}_tsan
			TSAN_OPTIONS=halt_on_error=1 python3 tests/check.py ./${NAME}_tsan

clean:
			${RM} ${OBJ}

fclean:		clean
			${RM} ${NAME} ${NAME}_tsan

re: 		fclean all

debug:		INC += -DDEBUG_MODE
debug:		CFLAGS += -g -fsanitize=address
debug:		clean
debug:		all

.PHONY : 	all clean fclean re test tsan debug
