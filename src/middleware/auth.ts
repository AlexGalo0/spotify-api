import { Request, Response, NextFunction } from 'express';
import { db } from '../db/index.js';
import { users } from '../db/schema.js';
import { eq } from 'drizzle-orm';

export interface AuthenticatedRequest extends Request {
  spotifyUserId?: string;
  spotifyToken?: string;
}

/**
 * Middleware que verifica el access token de las cookies.
 * Si está expirado, intenta refresh con Spotify usando el refresh_token de la DB.
 */
export const requireAuth = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  let accessToken = req.cookies?.spotify_access_token;

  // Fallback: Si el navegador bloqueó la cookie pero el frotend mandó el Bearer Token en el header
  if (!accessToken && req.headers.authorization?.startsWith('Bearer ')) {
    accessToken = req.headers.authorization.split(' ')[1];
  }

  if (accessToken) {
    // Token still valid in cookies or header
    req.spotifyToken = accessToken;
    return next();
  }

  // Token expired - try to refresh
  const refreshToken = req.cookies?.spotify_refresh_token;
  if (!refreshToken) {
    return res.status(401).json({ error: 'No autorizado. Inicia sesión nuevamente.' });
  }

  // Find user in DB by refresh token
  const user = await db.query.users.findFirst({
    where: eq(users.refreshToken, refreshToken)
  });

  if (!user) {
    return res.status(401).json({ error: 'No autorizado. Inicia sesión nuevamente.' });
  }

  try {
    const clientId = process.env.SPOTIFY_CLIENT_ID;
    const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;

    const response = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Authorization': 'Basic ' + Buffer.from(clientId + ':' + clientSecret).toString('base64')
      },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken
      })
    });

    const data = await response.json();

    if (data.error) {
      return res.status(401).json({ error: 'No autorizado. Inicia sesión nuevamente.' });
    }

    const newAccessToken = data.access_token;

    // Update cookies
    res.cookie('spotify_access_token', newAccessToken, {
      maxAge: data.expires_in * 1000,
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
      path: '/'
    });

    // Update DB
    await db.update(users)
      .set({ accessToken: newAccessToken })
      .where(eq(users.id, user.id));

    req.spotifyToken = newAccessToken;
    req.spotifyUserId = user.spotifyId;
    next();
  } catch (error) {
    console.error('Token refresh error:', error);
    return res.status(401).json({ error: 'No autorizado. Inicia sesión nuevamente.' });
  }
};
