import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import crypto from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const GEMINI_MODEL = "gemini-2.5-flash";

// In-memory store for conversations. In production, use a database.
const conversations = {};

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const PORT = 3000;
app.listen(PORT, () => console.log(`Server ready on http://localhost:${PORT}`));

// Create a new session
app.get('/api/chat/new-session', (req, res) => {
    const sessionId = crypto.randomUUID();
    conversations[sessionId] = [];
    res.json({ sessionId });
});

// Get history for a specific session
app.get('/api/chat/history/:sessionId', (req, res) => {
    const { sessionId } = req.params;
    res.json({ history: conversations[sessionId] || [] });
});

// Delete a specific session
app.delete('/api/chat/:sessionId', (req, res) => {
    const { sessionId } = req.params;
    if (conversations[sessionId]) {
        delete conversations[sessionId];
        res.json({ message: 'Session deleted' });
    } else {
        res.status(404).json({ error: 'Session not found' });
    }
});

// List all session IDs
app.get('/api/chat/sessions', (req, res) => {
    const sessions = Object.entries(conversations).map(([id, history]) => {
        const firstUserMsg = history.find(m => m.role === 'user');
        const title = firstUserMsg 
            ? (firstUserMsg.text.length > 25 ? firstUserMsg.text.substring(0, 25) + '...' : firstUserMsg.text)
            : 'New Chat';
        return { id, title };
    });
    res.json({ sessions });
});

app.post('/api/chat', async (req, res) => {
    const { sessionId, userMessage } = req.body;
    
    try {
        if (!sessionId) { return res.status(400).json({ error: 'Session ID is required' }); }
        if (!conversations[sessionId]) { conversations[sessionId] = []; }

        const history = conversations[sessionId];
        
        // Add user message to history
        history.push({ role: 'user', text: userMessage });

        const contents = history.map(({ role, text }) => ({
            role: role === 'user' ? 'user' : 'model',
            parts: [{ text }],
        }));

        const response = await ai.models.generateContent({
            model: GEMINI_MODEL,
            contents,
            config: {
                temperature: 0.9,
                systemInstruction: "Kamu adalah travel assistant yang membantu pengguna merencanakan perjalanan mereka. Berikan rekomendasi destinasi, tips perjalanan, dan informasi terkait lainnya sesuai kebutuhan pengguna. Jawaban harus informatif, ramah, dan membantu pengguna merencanakan perjalanan yang menyenangkan. Jawaban hanya seputar tentang perjalanan, jangan keluar dari topik tersebut. Jika pertanyaan tidak terkait dengan perjalanan, jawab dengan sopan bahwa kamu hanya bisa membantu dengan pertanyaan seputar perjalanan. Penyusunan jawaban harus dalam bentuk poin-poin agar mudah dipahami."
            },
        });

        const aiResponse = response.text;
        history.push({ role: 'model', text: aiResponse });

        res.status(200).json({ result: aiResponse });
    }
    catch(e){
        res.status(500).json({ error: e.message });
    }
});