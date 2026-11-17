# Contratos entre servicios de EntradasYa v1

Un **contrato** define cómo se comunican dos servicios: qué ruta se llama, qué JSON se envía y qué JSON se recibe. Si cada grupo respeta su contrato, los 8 servicios encajan aunque cada uno se programe por separado.

## Cómo leerlos

1. **Todos** leen [00-acuerdos-globales.md](00-acuerdos-globales.md): formato de datos, errores, JWT, puertos, logs y salud.
2. Cada grupo lee **su propio contrato** y los contratos **de los servicios que llama**.

| Grupo | Servicio | Su contrato | También debe leer |
|---|---|---|---|
| 1 | web | — | **Todos**: la web consume las rutas públicas de cada servicio |
| 2 | auth | [auth.md](auth.md) | — |
| 3 | events | [events.md](events.md) | — |
| 4 | orders | [orders.md](orders.md) | events, payments, tickets, notifications |
| 5 | payments | [payments.md](payments.md) | — |
| 6 | tickets | [tickets.md](tickets.md) | — |
| 7 | notifications | [notifications.md](notifications.md) | — |
| 8 | checkin | [checkin.md](checkin.md) | tickets |

## ¿Encontraste un problema en un contrato?

**No lo cambies por tu cuenta.** Avisa en el grupo del curso y sigue la sección 12 de los acuerdos globales.
