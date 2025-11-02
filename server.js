import express from "express";
import { WebSocketServer } from "ws";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { initMarket, tickMarket, getMarketSnapshot, handleMarketAction } from "./markets.js";
import { loginUser, signupUser, updateUser, getUserByToken, getLeaderboard } from "./users.js";

// **** MODIFIÉ : On importe 'save' pour l'utiliser ici ****
import { load as loadData, save as saveData } from "./data.js"; 

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 8080;

const app = express();
app.use(express.json());

app.use(express.static(__dirname));

const wss = new WebSocketServer({ noServer: true });
const clients = new Set();

// ▼▼▼ MODIFICATION : Démarrage asynchrone ▼▼▼
async function startServer() {
  await loadData(); // Attend que les données soient chargées de Redis
  initMarket();     // Initialise le marché AVEC les données chargées

  console.log("Marché initialisé, démarrage des intervals.");
// ▲▲▲ FIN DE LA MODIFICATION ▲▲▲

  function broadcast(obj) {
    const msg = JSON.stringify(obj);
    for (const c of clients) if (c.readyState === 1) c.send(msg);
  }

  // ▼▼▼ MODIFICATION : Intervalle du marché passé à 2.5 secondes ▼▼▼
  // Tick du marché (n'appelle plus save)
  const marketInterval = setInterval(() => {
    tickMarket();
    broadcast({ type: "market_update", data: getMarketSnapshot() });
  }, 2500); // Était 1000
  // ▲▲▲ FIN DE LA MODIFICATION ▲▲▲

  // Tick du Leaderboard
  const leaderboardInterval = setInterval(() => {
    broadcast({ type: "leaderboard_update", data: getLeaderboard() });
  }, 10000); 

  // Checkpoint de sauvegarde toutes les 30 secondes
  const saveInterval = setInterval(() => {
    console.log("Checkpoint: Sauvegarde des données...");
    saveData();
  }, 30000);

  const server = app.listen(PORT, () =>
    console.log(`✅ Serveur lancé : http://localhost:${PORT}`)
  );

  server.on("upgrade", (req, socket, head) => {
    wss.handleUpgrade(req, socket, head, (ws) => {
      clients.add(ws);
      ws.on("close", () => clients.delete(ws));
      
      // Envoie l'état actuel du marché (avec l'historique complet)
      ws.send(JSON.stringify({ type: "market_init", data: getMarketSnapshot() }));

      ws.on("message", (msg) => {
        try {
          const data = JSON.parse(msg);
          if (data.type === "login") {
            ws.send(JSON.stringify({ type: "login_result", data: loginUser(data.username, data.password) }));
          } else if (data.type === "signup") {
            ws.send(JSON.stringify({ type: "signup_result", data: signupUser(data.username, data.password) }));
          } else if (data.type === "update_user") {
            // Appelle maintenant save() atomiquement (grâce à la modif de users.js)
            updateUser(data.user); 
          } else if (data.type === "get_user") {
            ws.send(JSON.stringify({ type: "user_data", data: getUserByToken(data.token) }));
          
          } else if (data.type === "admin_market_action") {
            const token = data.token;
            const auth = getUserByToken(token);
            
            if (auth.ok && auth.user.isAdmin) {
              handleMarketAction(data.payload);
              console.log(`Action admin reçue de ${auth.user.username}:`, data.payload.action);
            } else {
              ws.send(JSON.stringify({ type: "admin_error", data: "Non autorisé" }));
            }
          
          } else if (data.type === "admin_broadcast") {
            const token = data.token;
            const auth = getUserByToken(token);
            
            if (auth.ok && auth.user.isAdmin) {
               console.log(`Admin Annonce: ${data.message}`);
               broadcast({ type: "admin_announcement", data: { message: data.message } });
            }
          }

        } catch (e) {
          console.error("Erreur WS:", e);
        }
      });
    });
  });

  // **** MODIFIÉ : Gestion de la fermeture gracieuse (Version 2.0 - Plus sûre) ****

  function gracefulShutdown() {
    console.log("\n🛑 Signal de fermeture reçu (Ctrl+C).");
    
    // 1. Arrêter tous les timers pour empêcher de nouveaux ticks/saves
    console.log("Arrêt des timers (marché, leaderboard, checkpoint)...");
    clearInterval(marketInterval);
    clearInterval(leaderboardInterval);
    clearInterval(saveInterval);

    // 2. FAIRE LA SAUVEGARDE EN PREMIER (Synchrone)
    // C'est l'opération la plus critique. Le script ne continuera pas
    // tant que cette sauvegarde n'est pas terminée.
    console.log("Sauvegarde finale des données en cours (synchrone)...");
    try {
      saveData();
      console.log("✅ Sauvegarde terminée avec succès.");
    } catch (e) {
      console.error("❌ ERREUR LORS DE LA SAUVEGARDE FINALE:", e);
    }
    
    // 3. Maintenant que les données sont en sécurité, on ferme les serveurs.
    console.log("Fermeture du serveur HTTP et WebSocket...");
    server.close(() => {
      console.log("Serveur HTTP fermé.");
    });
    
    wss.close(() => {
      console.log("Serveur WebSocket fermé.");
    });

    // 4. Quitter le processus
    setTimeout(() => {
      console.log("Au revoir !");
      process.exit(0);
    }, 100); // Laisse 100ms pour que les logs s'affichent
  }

  // Intercepte Ctrl+C
  process.on('SIGINT', gracefulShutdown); 
  // Intercepte les signaux 'kill'
  process.on('SIGTERM', gracefulShutdown);
} // Fin de la fonction startServer()

// ▼▼▼ AJOUT : Lancement du serveur ▼▼▼
startServer();