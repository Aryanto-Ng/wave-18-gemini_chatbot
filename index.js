import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const GEMINI_MODEL = "gemini-2.5-flash";

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const PORT = 3000;

app.listen(PORT, () => console.log(`Server ready on http://localhost:${PORT}`));

app.post('/api/chat', async(req, res) =>{
    const { conversation } = req.body;
    try{
        if (!Array.isArray(conversation)) { throw new Error('Messages must be in array'); };

        const contents = conversation.map(({ role, text }) => ({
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
        res.status(200).json({ result: response.text });
    }
    catch(e){
        res.status(500).json({ error: e.message });
    }
});