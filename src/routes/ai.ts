import { Router, Request, Response } from 'express';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

/**
 * POST /api/ai/describe-playlist
 * 
 * Body: {
 *   playlistName: string,
 *   tracks: [{ name: string, artists: [{ name: string }] }]
 * }
 */
router.post('/describe-playlist', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { playlistName, tracks } = req.body;

    if (!tracks || !Array.isArray(tracks)) {
      return res.status(400).json({ error: 'Se necesitan tracks para generar descripción.' });
    }

    const geminiKey = process.env.GEMINI_API_KEY;
    if (!geminiKey) {
      return res.status(500).json({ error: 'Gemini API key no configurada.' });
    }

    const trackNames = tracks.slice(0, 50).map((t: any) => {
      const artist = t.track?.artists?.[0]?.name || 'Desconocido';
      return `${t.track?.name} por ${artist}`;
    }).join(', ');

    const genAI = new GoogleGenerativeAI(geminiKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });

    const prompt = `Eres un copywriter musical experto en Spotify.
Tu tarea es generar UNA descripción MUY CORTA (mínimo 1 frase, máximo 2 frases breves, máximo 150 caracteres en total) atractiva y con mucha "vibra" (vibe) para la siguiente playlist de Spotify.

Nombre de la playlist: "${playlistName || 'Sin nombre'}"
Canciones representativas en la lista: ${trackNames}

IMPORTANTE: 
1. Responde ÚNICAMENTE con el texto de la descripción.
2. NO uses comillas al principio ni al final.
3. Puedes usar emojis si quedan bien con la vibra (1 o 2 máximo).
4. No suenes a bot, suena natural y "cool".`;

    const result = await model.generateContent(prompt);
    let responseText = result.response.text().trim();
    
    // Clean up quotes if Gemini accidentally adds them
    if (responseText.startsWith('"') && responseText.endsWith('"')) {
       responseText = responseText.slice(1, -1);
    }

    res.json({ description: responseText });
  } catch (error) {
    console.error('Describe playlist error:', error);
    res.status(500).json({ error: 'Error al generar la descripción.' });
  }
});

/**
 * POST /api/ai/chat
 * 
 * Body: {
 *   message: string,
 *   history: [{ role: 'user'|'model', parts: [{ text: string }] }],
 *   userContext: { topArtists: string[], topTracks: string[] }
 * }
 */
router.post('/chat', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { message, history, userContext } = req.body;

    if (!message) {
      return res.status(400).json({ error: 'El mensaje es requerido.' });
    }

    const geminiKey = process.env.GEMINI_API_KEY;
    if (!geminiKey) {
      return res.status(500).json({ error: 'Gemini API key no configurada.' });
    }

    const genAI = new GoogleGenerativeAI(geminiKey);
    const model = genAI.getGenerativeModel({ 
        model: 'gemini-2.0-flash',
        systemInstruction: `Eres "SpotyAI", el asistente musical personal integrado en SpotifyHelper. 
Eres amable, tienes mucho conocimiento técnico musical, y te comunicas de manera relajada, moderna y directa.

A continuación tienes el CONTEXTO MUSICAL SECRETO de la persona con la que hablas (lo que más escucha en Spotify últimamente). Úsalo discretamente para darle recomendaciones súper personalizadas cuando te pida música o si preguntas sobre sus gustos. Si te pide que le recomiendes canciones de un género que no escucha, recomiéndale basándote en un punto medio o simplemente sugiere cosas geniales.

CONTEXTO MUSICAL DEL USUARIO (Top Artistas): 
${userContext?.topArtists?.join(', ') || 'No hay datos de artistas'}

CONTEXTO MUSICAL DEL USUARIO (Top Tracks):
${userContext?.topTracks?.join(', ') || 'No hay datos de canciones'}

REGLAS:
- Mantén las respuestas fluidas (no reveles que conoces sus datos exactos como "Como veo en tu top artistas...", di cosas como "Sabiendo que te encanta X..." o "Por el tipo de onda de X que sueles escuchar...").
- Mantén el formato Markdown útil (negritas, listas) si quieres destacar cosas.
- NUNCA recomiendes que escuchen en otra plataforma, siempre en Spotify.
- Responde en español.`
    });

    // We start a chat session. Gemini expects history format: { role: 'user' | 'model', parts: [{ text: string }] }
    // We make sure the history is correctly formatted and exclude system prompt from the dynamic user input.
    const chat = model.startChat({
      history: history || [],
    });

    const result = await chat.sendMessage(message);
    const responseText = result.response.text();

    res.json({ text: responseText });
  } catch (error) {
    console.error('Chat error:', error);
    res.status(500).json({ error: 'Error al comunicarse con la IA.' });
  }
});

export default router;
