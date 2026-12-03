import 'dotenv/config';
import OpenAI from 'openai';
import { createApp } from './app.js';

const client = process.env.OPENAI_API_KEY
    ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 20_000, maxRetries: 0 })
    : null;
const app = createApp({ client, frontendUrl: process.env.FRONTEND_URL, logger: entry => console.info(JSON.stringify(entry)) });

if (!process.env.VERCEL) {
    const port = process.env.PORT || 3001;
    app.listen(port, () => console.log('VisualNet backend escuchando en puerto ' + port));
}
export default app;
