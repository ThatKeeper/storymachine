# Decisiones

## Del autor
- **D-01** Las reglas y el lore se conservan literalmente. Las contradicciones se guardan como pendientes, sin elegir una versión.
- **D-02** Lo que se importa entra como borrador o como propuesta; nada es canon hasta que el autor lo decide.
- **D-03** Hechizos, maldiciones, reliquias, pactos, descanso y alquimia aparecen en «Próximamente».
- **D-07** «Acción Mayor» y «Acción Regular» son la misma.
- **D-09** El Tier 8 de Guerrero es Campeón del Acero (35 de Fuerza).
- **D-10** Los textos para Discord se reparten en 2.000 caracteres y es el autor quien marca la aprobación del staff.

## Técnicas
- **D-04** Un archivo SQLite es un mundo. Cada cambio se registra y se puede deshacer.
- **D-05** La aplicación calcula y Claude solo redacta. Claude nunca escribe en el mundo: propone.
- **D-06** Las fichas y documentos marcados como privados no se envían a Claude.
- **D-08** Los avisos (requisitos, continuidad, puntos de más) informan, no bloquean.

- **D-11** La aplicación principal es una web en Vercel. El núcleo corre en el navegador y el mundo se guarda en IndexedDB; el servidor solo entrega la aplicación. No hay sincronización entre equipos. (Cambiado por D-30.)
- **D-12** La web y los documentos incluidos son públicos, sin contraseña. Lo que cada persona escribe se queda en su navegador. (Cambiado por D-30.)
- **D-13** En la web, Claude se usa copiando y pegando en claude.ai, porque una web no puede acceder a Claude Code.
- **D-14** Razas, bestiario y genética se leen de los documentos copiados del vault, sin reescribirlos. Los mundos ya creados reciben los documentos que les falten, sin tocar lo demás.
- **D-15** Un solo aspecto, negro y oro, con la estructura de Prisma. Se retiraron Zafiro y Disordia.

- **D-16** Los personajes tienen sección propia, con creador, hoja y trama. Las fichas rápidas de «Mundo» siguen sirviendo para personajes secundarios.
- **D-17** La trama de un personaje son bloques unidos, siempre hacia delante. Es independiente de la cronología: un bloque solo pasa a ella cuando el autor lo pide.
- **D-18** (autor) El dado de una estadística es su base, que solo crece con los puntos de nivel. Raza, clase, genética y otros bonos se suman aparte: 1d5+3, no 1d8.
- **D-19** (autor) El códice, las fichas y los documentos se leen como un foro por bloques: publicaciones con etiquetas e hilos de bloques plegables.
- **D-20** (autor) Los personajes que salen de los documentos son de lore: solo muestran lo que allí se cuenta. Pueden pasarse a los propios, y lo que ya tuvieran no se borra.
- **D-21** Lo obtenido (objetos, escaramuzas, magias, réquiems) vive con la hoja. El catálogo se lee de los documentos. Los huecos y cargas usan la estadística con sus bonos.
- **D-22** (autor) Excepción a D-08, estas dos sí bloquean: las clases principales solo se toman en los niveles 0, 5, 10, 15 y 20, una por nivel, y una subclase exige tener su clase principal. La principal de una subclase es la de su primera estadística. Lo guardado antes se conserva con aviso.
- **D-23** (autor) Cualquier entrada admite fotos.
- **D-24** (autor) Las fotos de lo que sale de los documentos se guardan en un almacén de Vercel y las ve todo el que entra. Cambiarlas exige una clave (`CLAVE_FOTOS`), porque la web es pública. Las de personajes y fichas propias se quedan en el navegador de cada uno. (Lo último, cambiado por D-30.)
- **D-25** (autor) El equipo se añade pegando la ficha de Discord o con un asistente. Lo que siempre se aplica («+1d5 a carisma», «+10 de vida») se suma solo; lo que depende de la situación se muestra y se aplica a mano. Los límites de armas, escudos y ranuras avisan, no bloquean.
- **D-26** (autor) Los dados iguales se juntan (1d5+3+1d5 se escribe y se tira como 2d5+3) y las pasivas de clase que siempre se aplican entran en el dado: Guerrero, Vanguardia y Dominio Arcano (Arconte T4). Se leen del texto de la clase. Las que dependen de la situación se listan, no se suman.
- **D-27** (autor) La Constitución que da lo puesto no suma vida, solo defensa; sí la suman la base, raza, clases y genética, y los efectos que dicen «vida máxima». La calidad de una pieza importada puede ir a la estadística que se elija.
- **D-28** (autor) El laboratorio enfrenta dos bandos de personajes y criaturas, hasta 16 en total. Cada criatura pelea en autocacería (1d2 al empezar su turno: 1, su ataque físico; 2, Arcano; las habilidades, en cuanto le sirven) o en modo normal, eligiendo lo que más le conviene. Los personajes siempre eligen lo más estratégico. Las habilidades se leen de su texto; cada una enseña lo que se entendió y se puede quitar.
- **D-29** (autor) El Mapa del Mundo Conocido de `ThatKeeper/DnD-tools` vive dentro de la aplicación (`src/mapa`), sin su rastreador de combate. Cada nombre del mapa es un lugar con ficha: nombre, sitio y tipo son los mismos en los dos lados. Las tres notas al margen («¡No navegar!» y compañía) no son lugares. Los nombres entran como canon por ser del autor, sin resumen: el mapa no dice nada más de ellos. Marcadores, rutas y etiquetas se guardan con el mundo y van en sus copias.
- **D-30** (autor) Hay un solo mundo para todos, en una base Postgres conectada en Vercel. Cualquiera que entra lee, crea, cambia y borra, sin clave; las fotos de los documentos conservan la suya. Se fusiona campo a campo y gana lo último que llega. Los datos antiguos de cada navegador se suben solos y nunca pisan lo que ya hay. Lo borrado queda marcado en la base, no eliminado.
- **D-31** (autor) En el laboratorio cuenta todo menos la magia y las invocaciones, y el dado final sale de las piezas puestas. Las criaturas no esquivan ni usan el ataque de sacrificio salvo que una habilidad suya lo permita. Cada combatiente tiene su propio comportamiento, que se elige en su ficha. La acción menor va antes que la regular cuando la aprovecha. Sentencia Latente (Ejecutor) y Presencia del Adalid empiezan activas en el turno 0 sin gastar acción.
- **D-32** (autor) En el laboratorio, a quien está en sigilo no se le puede atacar hasta que lo encuentran o sale por sí mismo. Tampoco le llegan ataques en área, golpes desviados ni estados de sus rivales. Esconderse es acción regular; con el Errante, menor.
- **D-33** (autor) Quien tiene una habilidad para sumar otra estadística al Detectar Sigilo suma los puntos, no un dado: 20 de Inteligencia y 10 de Arcano son 1d20+3.
- **D-36** (autor) «+1d» y «+1dx» son un dado más de los que ya se tiran: 3d20 pasa a 4d20. Dominio del Territorio (Golgoth) cuenta si pelea en su territorio, al atacar y al defender. Vigía de los Pactos (Sabuesos Entrópicos) cuenta contra el rival que se marque como Pacto Quebrado en su ficha del laboratorio; huir al morir el marcado no se simula.
- **D-35** (autor) Con más de un enemigo a la vista, el Ejecutor marca a uno, ataca a otro hasta juntar las 3 cargas de Sentencia Latente y entonces le da su golpe más fuerte. Se puede quitar en su ficha del laboratorio. Marca a quien menos urge matar, guarda el golpe fuerte solo el último turno de carga, y no espera si no llega a otro o si el marcado está por debajo del 20 % de vida.
- **D-34** (autor) La vida de una criatura sale solo de su Constitución, sin los demás dados ni el bono: con 3d20+15 son 20 × 5 = 100.

## Interpretaciones de reglas
Los documentos no lo precisan y hubo que elegir. Si alguna no es la tuya, se cambia.
- El tope de 50 se aplica a la estadística base, no a los bonos.
- Los requisitos de clase se comparan con la estadística base; los desafíos usan el total.
- La defensa máxima suma 1d de Fuerza y no se acumula.
- Los bonos fijos no forman parte de la base, así que no cuentan para requisitos ni para el tope de 50.
- Los modificadores de desafío y la iniciativa usan base más bonos; la vida, lo mismo salvo el equipo. El crítico y la pifia miran solo el dado.
- Los daños Psíquico y Sagrado ignoran los bonos fijos de Constitución, como dicen los documentos. Contundente y Perforante reducen solo el dado de Constitución.
- Los Puntos de Rasgo sobrantes se avisan pero no se bloquean: el documento prohíbe superar 0 y a la vez permite gastarlos más adelante por narración.
- Un dado de equipo («+1d5 a carisma») se suma a cualquier tirada de esa estadística en la hoja y al atacar o defender con ella, no a los desafíos.
- «+1d5» sin estadística, en un arma suma al atacar con ella; en una armadura o un escudo, al defender.
- El dado de una pasiva acompaña a la estadística principal de la tirada, no a la segunda de un arma a dos manos.
- Dominio Arcano (Arconte T4) cuenta los puntos base de Arcano.
- La segunda estadística la pone el tipo, el texto («+1/2 de Fuerza») o el autor con el selector; esto último manda.
- La mitad de la segunda estadística se calcula sobre su base y se redondea hacia abajo, con mínimo 1.
- Las mejoras del yunque suman a la misma estadística que la calidad. Al llegar a +5 se abre una ranura de mineral más.
- La reducción de 5 de las armaduras pesadas se resta al final, después de defensa y crítico. Un instrumento cambia su daño solo si el personaje tiene Armamento Danzante.
- El equipo guardado ocupa un hueco de la mochila; el puesto, ninguno.
- Laboratorio: la vida de una criatura no está en los documentos. Se usa la Constitución × 5, sin bono (D-34), y se puede cambiar en cada criatura.
- Laboratorio: con varios dados (3d25), es crítico pasar del 75 % del total posible, pifia si todos salen 1 y defensa máxima si todos salen al máximo.
- Laboratorio: el 1d2 decide el ataque básico. Una mejora ligada a una estadística solo se usa si salió ese tipo de ataque. El ataque de sacrificio queda para el modo normal.
- Laboratorio: cuentan también los réquiems que lleva en repertorio, los genes y los minerales con efecto propio en combate. Los réquiems que tiene sin llevar aparecen sin marcar.
- Laboratorio: un personaje pega con la estadística que más daño espera hacer. Otra solo si esa no llega a nadie o si rinde al menos un 15 % más.
- Laboratorio: «un aliado» incluye al propio cantor, salvo que el texto lo excluya (como Elyra). Confirmado por el autor. Gracia Vital es la excepción: no da sobrearmadura a quien cura. «1d(CHA)/2» es la mitad del dado y de su bono fijo.
- Laboratorio: la curación de Fuente de Vida se reparte: primero al aliado que está peor y lo que sobra, al siguiente.
- Laboratorio: la Fuerza que quita Presencia Aplastante se descuenta desde el principio del combate.
- La sobrearmadura no se defiende, no se suma y, desde que se rompe, su dueño espera 5 turnos para llevar otra. Vale en la mesa y en el laboratorio.
- Laboratorio: todos empiezan a 0 metros. La distancia inicial se puede cambiar en la escena. Las invocaciones y los hechizos no se simulan, y la habilidad que depende de ellos lo dice. De los objetos de un uso cuentan las flechas; las pociones y las plantas no, porque los documentos no dicen qué hacen.
- Sigilo: se tira 1d20 con Inteligencia contra el escondite del lugar (10 si no se cambia). Los personajes pueden esconderse si su equipo lo permite; las criaturas, solo si su ficha lo dice. Buscar puede cualquiera.
- Sigilo: el documento no dice qué protege. Se entiende que a quien está escondido solo le llegan los ataques en área.
- Sigilo: vale atacar con cualquier estadística. Solo el primer golpe, o todo el ataque en área, salta la defensa. En Tormenta de Ejecución el rival se defiende de cada golpe, como dice su texto.
- Sigilo: «-1 el CD para entrar en sigilo» de los Kionomo es un turno menos de espera, como en el resto de acciones. Lo mismo dicen los Ninfeé, pero la casta no se guarda en la ficha y no se cuenta.
- Sigilo: dos armas con Thalvior suman las dos, igual que los demás dados del equipo.
- Laboratorio: esconderse gasta la acción regular, como dice el documento, salvo para quien tiene una habilidad que lo hace con la menor. En la escena se puede poner como menor para todos.
- Laboratorio: Daga Relámpago desde el sigilo solo cuenta como oculto su primer golpe. El segundo es un ataque normal, acierte o falle el primero y aunque lleve Factor Sorpresa. Confirmado por el autor.
- Laboratorio: Sentencia Latente cuenta el turno 0 como su primera acumulación. Presencia del Adalid solo gasta la acción menor al cambiar de enemigo marcado.
- Laboratorio: Presencia, réquiems y demás efectos sobre «el grupo» alcanzan a todo el bando. «Réquiem disonante» son los 30 réquiems.
- Laboratorio: las escaramuzas saltan solas cuando se da su condición, una por ronda. Las que un personaje no tiene se pueden probar y empiezan sin marcar.
- Laboratorio: la comida y la bebida se toman antes del combate. La Constitución que dan suma a la defensa y no a la vida, igual que la del equipo.
- Laboratorio: un mineral que mueve al usuario sin gastar acción le da esos metros la próxima vez que ande. Los que protegen a los aliados cercanos suman 1 a su defensa. Mystralita cuenta la mitad del daño, como Thaen. Cada mineral dice en su línea lo que se ha contado.
- Laboratorio: al sumar otra estadística para buscar se juntan los puntos y luego se divide entre 10. La Ecolocalización Depredadora del Golgoth suma otra vez su Inteligencia. El mineral que suma Destreza al buscar sigue la misma cuenta.
- Laboratorio: Imitador de Voces (Acechador del Abismo) se usa una vez por combate, Carisma contra Arcano.
- Laboratorio: «en territorio aliado» y la madriguera de la Araña Goliath cuentan según el territorio elegido en la escena.

## Sin automatizar
- Las habilidades de clase se muestran en la mesa, pero sus efectos se aplican a mano. Solo el laboratorio las usa.
- Carnífice (segundo objetivo), Sísmico (área), Temporal, Ácido y el crítico Radiante aparecen como nota en el registro.

## Aplazado
Economía, civilizaciones, grafo, campañas y cifrado del archivo.
