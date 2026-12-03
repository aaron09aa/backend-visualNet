import express from 'express';
import cors from 'cors';
import { randomUUID } from 'node:crypto';
import { SYSTEM_PROMPT } from './prompt.js';

export function createApp({ client, frontendUrl = 'http://localhost:5173', rateLimit = 20, windowMs = 60_000, now = Date.now, logger = () => {} } = {}) {
    const app = express();
    const requests = new Map();
    app.disable('x-powered-by');
    app.use((req, res, next) => {
        const requestId = randomUUID();
        const started = now();
        res.set({ 'X-Request-ID': requestId, 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
        res.once('finish', () => {
            const route = ['/api/chat', '/api/health'].includes(req.path) ? req.path : 'unknown';
            // Never log bodies, queries, emails, credentials, IPs or provider exceptions.
            try { logger({ requestId, route, method: req.method, status: res.statusCode, durationMs: Math.max(0, now() - started) }); } catch { /* logging must not break requests */ }
        });
        next();
    });
    app.use(cors({ origin: frontendUrl, methods: ['GET', 'POST', 'OPTIONS'], allowedHeaders: ['Content-Type'] }));
    app.use(express.json({ limit: '32kb' }));
    app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
    app.post('/api/chat', async (req, res) => {
        if (req.get('origin') && req.get('origin') !== frontendUrl) {
            return res.status(403).json({ success: false, error: 'Origen no permitido' });
        }
        const time = now();
        for (const [key, value] of requests) {
            if (value.reset <= time) requests.delete(key);
        }
        const key = req.ip;
        if (!requests.has(key) && requests.size >= 10_000) {
            return res.status(503).json({ success: false, error: 'Chat temporalmente no disponible' });
        }
        const entry = requests.get(key) || { count: 0, reset: time + windowMs };
        entry.count += 1;
        requests.set(key, entry);
        if (entry.count > rateLimit) {
            res.set('Retry-After', String(Math.ceil((entry.reset - time) / 1000)));
            return res.status(429).json({ success: false, error: 'Demasiadas solicitudes. Intenta de nuevo más tarde.' });
        }
        const { message, conversationHistory = [] } = req.body || {};
        if (typeof message !== 'string' || !message.trim() || message.length > 2000 ||
            !Array.isArray(conversationHistory) || conversationHistory.length > 20 ||
            conversationHistory.some(item => !item || !['user', 'bot'].includes(item.sender) ||
                typeof item.text !== 'string' || !item.text.trim() || item.text.length > 2000)) {
            return res.status(400).json({ success: false, error: 'Mensaje o historial inválido' });
        }
        if (!client) return res.status(503).json({ success: false, error: 'Chat temporalmente no disponible' });
        try {
            const completion = await client.chat.completions.create({
                model: 'gpt-4o-mini',
                messages: [
                    { role: 'system', content: SYSTEM_PROMPT },
                    ...conversationHistory.map(item => ({ role: item.sender === 'user' ? 'user' : 'assistant', content: item.text })),
                    { role: 'user', content: message.trim() },
                ],
                max_tokens: 300,
                temperature: 0.7,
            });
            res.json({ success: true, response: completion.choices[0]?.message?.content || 'No pude procesar tu solicitud.' });
        } catch {
            res.status(502).json({ success: false, error: 'No se pudo obtener una respuesta. Intenta más tarde.' });
        }
    });
    app.use((_req, res) => res.status(404).json({ success: false, error: 'Ruta no encontrada' }));
    app.use((error, _req, res, _next) => {
        const status = error.type === 'entity.too.large' ? 413 : error.type === 'entity.parse.failed' ? 400 : 500;
        res.status(status).json({ success: false, error: status === 413 ? 'Solicitud demasiado grande' : 'Solicitud no procesable' });
    });
    return app;
}
