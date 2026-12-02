import { initStore } from '../server/store.js';
import { createApp } from '../server/app.js';

let appPromise;

function getApp() {
  if (!appPromise) {
    appPromise = initStore().then((store) => createApp({ store }));
  }
  return appPromise;
}

export default async function handler(req, res) {
  try {
    const app = await getApp();
    return app(req, res);
  } catch (err) {
    appPromise = null;
    console.error('Errore inizializzazione API Vercel:', err);
    res.status(503).json({
      error:
        err instanceof Error
          ? err.message
          : 'Errore configurazione backend su Vercel.'
    });
  }
}
