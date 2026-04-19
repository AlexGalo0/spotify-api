import { Router } from 'express';
import { db } from '../db/index.js';
import { users } from '../db/schema.js';
import { eq } from 'drizzle-orm';

const router = Router();

const getFrontendURL = () => {
  return (process.env.FRONTEND_URL || 'http://127.0.0.1:5173').split(',')[0].replace('localhost', '127.0.0.1');
};

router.get('/login', (req, res) => {
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const redirectUri = process.env.SPOTIFY_REDIRECT_URI;
  const scope = 'user-read-private user-read-email user-library-read user-library-modify playlist-modify-public playlist-modify-private playlist-read-private playlist-read-collaborative user-top-read user-read-recently-played';

  const spotifyAuthUrl = `https://accounts.spotify.com/authorize?response_type=code&client_id=${clientId}&scope=${encodeURIComponent(scope)}&redirect_uri=${encodeURIComponent(redirectUri!)}`;
  res.redirect(spotifyAuthUrl);
});

router.get('/callback', async (req, res) => {
  const code = req.query.code || null;
  const redirectUri = process.env.SPOTIFY_REDIRECT_URI;
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;

  try {
    const response = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Authorization': 'Basic ' + Buffer.from(clientId + ':' + clientSecret).toString('base64')
      },
      body: new URLSearchParams({
        code: code as string,
        redirect_uri: redirectUri as string,
        grant_type: 'authorization_code'
      })
    });

    const data = await response.json();

    if (data.error) {
      console.error("Spotify Token Error:", data.error, data.error_description);
      return res.redirect(`${getFrontendURL()}/?error=auth_failed`);
    }

    // OBTENER DATOS DEL PERFIL PARA UPSERT EN DB
    const userProfileRes = await fetch('https://api.spotify.com/v1/me', {
       headers: { 'Authorization': `Bearer ${data.access_token}` }
    });
    const profile = await userProfileRes.json();

    // PERSISTENCIA EN SUPABASE
    const userData = {
      spotifyId: profile.id,
      email: profile.email,
      displayName: profile.display_name,
      avatarUrl: profile.images?.[0]?.url,
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
    };

    // Buscamos si el usuario ya existe para mantener su ID interno
    const existingUser = await db.query.users.findFirst({
      where: eq(users.spotifyId, profile.id)
    });

    if (existingUser) {
      await db.update(users)
        .set(userData)
        .where(eq(users.spotifyId, profile.id));
    } else {
      await db.insert(users).values({
        id: crypto.randomUUID(),
        ...userData
      });
    }

    // Seteo de Cookies
    res.cookie('spotify_access_token', data.access_token, { 
      maxAge: data.expires_in * 1000, 
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
      path: '/' 
    });
    res.cookie('spotify_refresh_token', data.refresh_token, { 
      maxAge: 30 * 24 * 60 * 60 * 1000, 
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
      path: '/' 
    });

    res.redirect(`${getFrontendURL()}/dashboard`);
  } catch (error) {
    console.error('Error in auth callback:', error);
    res.redirect(`${getFrontendURL()}/?error=auth_failed`);
  }
});

// Endpoint para el frontend para obtener el token activo
router.get('/me', (req, res) => {
  const token = req.cookies?.spotify_access_token;
  if (!token) return res.status(401).json({ error: "No autorizado" });
  res.json({ token });
});

// Logout endpoint
router.post('/logout', (req, res) => {
  res.clearCookie('spotify_access_token', { path: '/' });
  res.clearCookie('spotify_refresh_token', { path: '/' });
  res.json({ message: "Logged out successfully" });
});

export default router;
