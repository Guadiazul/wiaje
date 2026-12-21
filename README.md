# Wiaje

Pendientes del viaje (qué hacer y qué comprar), como app para el celu. Parte de Wawapps.

- App: https://guadiazul.github.io/wiaje/
- Planilla "Wiaje": pestaña **Tareas** (A ID · B Lista · C Tarea · D Para cuándo · E Nota · F Hecha · G Hecha el · H Actualizado) y pestaña **Viaje** (destino, ida, vuelta).
- Login con Google compartido con WASTOS y Witácora (`localStorage mf_token`, mismo cliente). Si la ventana de Google no abre, entra por redirección: para eso `https://guadiazul.github.io/wiaje/` tiene que estar en "URI de redireccionamiento autorizados" del cliente OAuth.
- Funciona sin conexión: guarda en el celu (`wiaje_v2`) y sube a la planilla cuando hay internet. Gana el último cambio (columna H).
- Desde el botón de apps (arriba a la derecha) se abren WASTOS y Witácora.
