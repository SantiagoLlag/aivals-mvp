# Design system de la vitrina (ejecutivo, baja carga cognitiva)

Vive en `app/vitrina/vitrina.css` (tokens y componentes con prefijo `vt-`) y `components/vitrina/`. Solo aplica bajo `/vitrina` (flag `FF_VITRINA`); el panel del psicólogo no cambia.

## Para qué sirve
Vender servicios a personas expertas en evaluación que no quieren aprender una plataforma. Cada pantalla contesta una sola pregunta y termina en una sola acción.

## Reglas
1. **Una decisión por pantalla.** La portada solo pide elegir una pieza. Cada pieza solo pide recorrer su demo.
2. **Mismo esqueleto en todas las piezas**: promesa, tres datos, tres preguntas, demo, quién hace qué. Lo aprendido en una pieza sirve para las demás (reconocer en vez de recordar).
3. **Grupos de tres.** Tres datos, tres preguntas, tres capas. Nunca más de cuatro elementos por grupo.
4. **Tres capas con lugar, color e ícono fijos**, siempre en este orden:
   - Evidencia, sin IA: fondo blanco, ícono de calculadora.
   - Interpretación, la propone la IA: fondo teal claro, ícono de destello.
   - Dictamen, lo decide la evaluadora: fondo ocre claro, ícono de pluma.
   El color dice quién lo produjo, nunca si es bueno o malo.
5. **Sin veredictos.** No hay puntaje global, ranking ni semáforo. Las escalas 1 a 5 se muestran como puntos; las de 0 a 100 como barras con su marca de referencia.
6. **Detalle a un clic.** Lo esencial se ve sin interactuar; el detalle aparece al elegir (divulgación progresiva).
7. **Toda afirmación de la IA lleva su cita.** La evidencia textual se resalta en el original.

## Dos modos
| Modo | Dónde | Para qué | Fondo |
|---|---|---|---|
| Escenario | Portada | Elegir | Teal oscuro `#0d2730`, texto hueso `#f3efe6`, señal ocre `#e0a458` |
| Documento | Piezas y reporte | Leer evidencia | Papel `#f7f7f4`, tinta `#1a1d21`, marca `#11303a` |

## Tipografía
- IBM Plex Sans para todo. Newsreader itálica solo para la promesa de cada pieza. Plex Mono para etiquetas y cifras.
- Escala: 14, 15, 16, 17, 22, 28 y 46 px. **Mínimo 14 px.** Única excepción: la etiqueta mono en mayúsculas, a 12 px con tracking amplio.
- Líneas de 68 caracteres como máximo.

## Íconos y movimiento
- Un solo juego: SVG de línea de 24 px, trazo 1.5 (`components/vitrina/ui.tsx`). Sin emojis.
- Transiciones de 200 a 600 ms solo para mostrar un cambio de estado (barra que crece, turno que entra). Se apagan con `prefers-reduced-motion`.

## Accesibilidad
- Objetivos táctiles de 40 px o más, foco visible en ocre, controles con `aria-pressed`.
- Contraste AA en texto de ambos modos.
