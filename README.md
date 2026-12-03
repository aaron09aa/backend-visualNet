# VisualNet — API del chatbot

API Express para el asistente del sitio VisualNet. El frontend y Supabase gestionan proyectos, mensajes, archivos y usuarios; esta API solo gestiona el chat.

## Desarrollo

Usar Node.js 24 LTS y npm. Copiar `.env.example` a `.env`, completar `OPENAI_API_KEY` y ejecutar:

```sh
npm ci
npm run dev
```

El puerto local es 3001. `FRONTEND_URL` debe ser el origen exacto del frontend, sin barra final (local: `http://localhost:5173`). Nunca publicar la clave de OpenAI ni usar prefijo `VITE_` para ella.

## API y pruebas

- `GET /api/health`: comprueba que el proceso responde; no verifica OpenAI.
- `POST /api/chat`: `{ "message": "Hola", "conversationHistory": [] }`. Historial opcional con elementos `{ "sender": "user" | "bot", "text": "..." }`.
- Mensajes de hasta 2000 caracteres, hasta 20 entradas de historial y cuerpo JSON de hasta 32 KiB. El primer límite alcanzado se aplica.
- 20 solicitudes por IP y minuto por proceso. No se confía en `X-Forwarded-For` enviado por el cliente.
- OpenAI tiene tiempo de espera de 20 segundos y no reintenta automáticamente.
- Sin clave, health responde y chat devuelve 503. Errores del proveedor devuelven 502 sin detalles internos.

```sh
npm test
npm audit
```

Las pruebas usan un proveedor simulado y no generan cargos ni envían mensajes a OpenAI.

## Vercel y límites de protección

`server.js` exporta la aplicación para Vercel y solo abre un puerto fuera de Vercel. Configurar `OPENAI_API_KEY` y `FRONTEND_URL` en el entorno correspondiente, incluido Preview si se utiliza. Probar `/api/health` y una conversación real después de configurar las credenciales.

El chat sigue siendo público. CORS y la comprobación de Origin no autentican clientes externos. El limitador en memoria es una defensa local: se reinicia con el proceso, no comparte contadores entre instancias y puede agrupar usuarios detrás de un proxy. Antes de exponer tráfico de producción, configurar límites distribuidos en el firewall de Vercel o un almacén compartido, y límites de gasto en el proyecto de OpenAI. No activar `trust proxy` de forma indiscriminada.

## Configuración histórica

El historial contiene commits que retiraron `.env` del seguimiento. Confirmar en el proveedor que cualquier clave previamente versionada fue revocada y sustituida; quitar el archivo del último commit no lo elimina del historial. No se han consultado ni reproducido sus valores.

## Registros seguros y cabeceras

Cada petición genera un X-Request-ID del servidor. Los registros de aplicación contienen solo requestId, ruta reconocida, método, estado y duración. No incluyen cuerpos, query strings, IPs, emails, tokens, cabeceras Authorization ni detalles del proveedor. Las rutas desconocidas se registran como unknown y devuelven JSON 404 sin reflejar la URL. La plataforma de hosting mantiene sus propios metadatos y políticas de retención.

Las respuestas llevan no-store y nosniff. Las pruebas incluyen correlación, sanitización y rechazo controlado de entradas. Estos registros facilitan diagnóstico, pero no sustituyen alertas, revisión de acceso ni protección distribuida del chat.
