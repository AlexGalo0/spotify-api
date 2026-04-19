import { pgTable, text, timestamp, integer, primaryKey, boolean } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: text("id").primaryKey(), // We'll generate a UUID or use a standard ID
  spotifyId: text("spotify_id").notNull().unique(),
  email: text("email"),
  displayName: text("display_name"),
  avatarUrl: text("avatar_url"),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const tracks = pgTable("tracks", {
  id: text("id").primaryKey(), // Spotify Track ID
  name: text("name").notNull(),
  artist: text("artist").notNull(),
  album: text("album"),
  albumImageUrl: text("album_image_url"),
  previewUrl: text("preview_url"),
});

export const backups = pgTable("backups", {
  id: text("id").primaryKey(), // UUID
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  month: integer("month").notNull(),
  year: integer("year").notNull(),
  totalTracks: integer("total_tracks").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const backupTracks = pgTable("backup_tracks", {
  backupId: text("backup_id").notNull().references(() => backups.id, { onDelete: "cascade" }),
  trackId: text("track_id").notNull().references(() => tracks.id, { onDelete: "cascade" }),
  addedAt: timestamp("added_at").notNull(), // Spotify added_at original timestamp
}, (t) => [
  primaryKey({ columns: [t.backupId, t.trackId] }),
]);
