import { Redis } from "ioredis";

// L'unique source de vérité.
let data = {
  users: {},
  market: {}
};

// Initialise le client Redis.
// Il va automatiquement chercher l'URL de connexion 
// dans la variable d'environnement 'REDIS_URL' que Render va nous donner.
let redis;
try {
  if (!process.env.REDIS_URL) {
    console.warn("Variable REDIS_URL non trouvée. Lancement en mode local (non persistant).");
  }
  redis = new Redis(process.env.REDIS_URL);
  
  redis.on('error', (err) => {
    console.error("Erreur de connexion Redis:", err);
  });
  
  redis.on('connect', () => {
    console.log("✅ Connecté à la base de données Redis.");
  });
  
} catch (e) {
  console.error("Impossible d'initialiser le client Redis:", e);
}

// Clé unique pour stocker nos données dans Redis
const REDIS_KEY = "crypto_lab_data_v1";

/**
 * Sauvegarde l'état actuel (utilisateurs + marché) dans Redis.
 * C'est maintenant 'asynchrone'.
 */
export async function save() {
  if (!redis || !redis.status === 'ready') {
    // console.warn("Redis non prêt, sauvegarde annulée.");
    return;
  }
  try {
    // On sauvegarde l'objet 'data' entier sous une seule clé
    await redis.set(REDIS_KEY, JSON.stringify(data));
    // console.log("Données sauvegardées dans Redis.");
  } catch (e) {
    console.error("ERREUR CRITIQUE LORS DE LA SAUVEGARDE REDIS:", e);
  }
}

/**
 * Charge les données depuis Redis au démarrage.
 * C'est maintenant 'asynchrone'.
 */
export async function load() {
  if (!redis || !redis.status === 'ready') {
     console.warn("Redis non prêt, chargement impossible pour le moment.");
     return;
  }

  try {
    const raw = await redis.get(REDIS_KEY);

    if (raw) {
      const parsedData = JSON.parse(raw);
      // On fusionne les données lues
      Object.assign(data, {
          users: parsedData.users || {},
          market: parsedData.market || {}
      });
      console.log(`Données (utilisateurs et marché) chargées avec succès depuis Redis.`);
      return;
    }
  } catch (parseError) {
    console.error("ERREUR CRITIQUE: Données Redis corrompues (parse error).", parseError);
    // On repart de zéro si les données sont illisibles
  }
  
  // Si rien dans Redis ou données corrompues
  console.log("Aucune donnée valide trouvée dans Redis. Création d'une nouvelle sauvegarde...");
  await save(); // Sauvegarde la structure vide { users: {}, market: {} }
}

/**
 * Donne accès à l'unique objet 'data'
 */
export function getData() {
  return data;
}