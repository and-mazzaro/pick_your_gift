import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import 'dotenv/config';
import { initDatabase } from './db.js';
import { createApp } from './app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const dbPath = process.env.DB_PATH || path.join(rootDir, 'data', 'wishlist.db');
const port = Number(process.env.PORT || 3001);

const { db, verifyRolePassword, updateRolePassword } = initDatabase(dbPath);
const app = createApp({ db, verifyRolePassword, updateRolePassword });

const distDir = path.join(rootDir, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*path}', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(port, () => {
  console.log(`RottaNoi server attivo su http://localhost:${port}`);
});
