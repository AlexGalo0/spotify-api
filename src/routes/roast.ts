import { Router, Request, Response } from 'express';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

/**
 * POST /api/roast
 * 
 * Body: {
 *   playlistName: string,
 *   playlistDescription: string,
 *   tracks: [{ name: string, artists: [{ name: string }], album: { name: string } }],
 *   audioFeatures: { [trackId]: { danceability, energy, valence, tempo, ... } }
 * }
 */
router.post('/', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { playlistName, playlistDescription, tracks, audioFeatures } = req.body;

    if (!tracks || !Array.isArray(tracks) || tracks.length === 0) {
      return res.status(400).json({ error: 'Se necesitan tracks para analizar.' });
    }

    const geminiKey = process.env.GEMINI_API_KEY;
    if (!geminiKey) {
      return res.status(500).json({ error: 'Gemini API key no configurada.' });
    }

    // Build track summaries for Gemini
    const trackSummaries = tracks.slice(0, 50).map((t: any, i: number) => {
      const artists = t.track?.artists?.map((a: any) => a.name).join(', ') || 'Desconocido';
      const trackName = t.track?.name || 'Desconocido';
      const albumName = t.track?.album?.name || '';
      const features = audioFeatures?.[t.track?.id] || null;
      let featureStr = '';
      if (features) {
        featureStr = ` [Energía: ${Math.round(features.energy * 100)}%, Danceability: ${Math.round(features.danceability * 100)}%, Mood: ${features.valence > 0.6 ? 'feliz' : features.valence < 0.3 ? 'melancólico' : 'neutral'}, BPM: ${Math.round(features.tempo)}]`;
      }
      return `${i + 1}. ${trackName} - ${artists} (${albumName})${featureStr}`;
    });

    const trackList = trackSummaries.join('\n');

    const genAI = new GoogleGenerativeAI(geminiKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });

    const prompt = `Eres un DJ experto y crítico musical con personalidad divertida y un toque de sarcasmo cariñoso.

Analiza la siguiente playlist y genera un "roast/análisis de vibes" creativo.

**Playlist:** ${playlistName || 'Sin nombre'}
**Descripción:** ${playlistDescription || 'Sin descripción'}
**Total de canciones:** ${tracks.length}

**Canciones:**
${trackList}

Responde SIEMPRE en este formato JSON (sin markdown, sin código, solo JSON puro):
{
  "title": "Un título creativo y divertido para el análisis",
  "vibe": "Describe la vibra general de la playlist en 1-2 frases",
  "genres": ["género1", "género2", "género3"],
  "personality": "¿Qué dice esta playlist sobre la personalidad del usuario? (2-3 frases, divertido)",
  "roast": "Un roast cariñoso y divertido (3-5 frases, ingenioso pero no ofensivo)",
  "mood": "¿Para qué momento/actividad es perfecta esta playlist?",
  "suggestions": ["Sugerencia 1", "Sugerencia 2", "Sugerencia 3"],
  "score": 7.5,
  "scoreLabel": "Puntuación del 1 al 10"
}

IMPORTANTE: Responde SOLO con JSON válido. Nada de texto antes o después. El score debe ser un número decimal (ej: 7.5).`;

    const result = await model.generateContent(prompt);
    const responseText = result.response.text();

    // Parse JSON from response (handle potential markdown code blocks)
    let parsed;
    try {
      let cleanJson = responseText.trim();
      // Remove markdown code blocks if present
      const codeBlockMatch = cleanJson.match(/```(?:json)?\s*([\s\S]*?)```/);
      if (codeBlockMatch) {
        cleanJson = codeBlockMatch[1].trim();
      }
      parsed = JSON.parse(cleanJson);
    } catch (parseError) {
      console.error('Failed to parse Gemini response:', parseError);
      console.error('Raw response:', responseText);
      return res.status(500).json({ error: 'Error al procesar la respuesta de Gemini.' });
    }

    res.json(parsed);
  } catch (error) {
    console.error('Roast error:', error);
    res.status(500).json({ error: 'Error al generar el roast.' });
  }
});

export default router;
