import crypto from "crypto";
// Importe le gestionnaire de données centralisé
import { getData, save } from "./data.js";

// Obtenir la référence à l'objet 'data' entier
const data = getData();
// 'users' est maintenant un alias direct pour data.users
const users = data.users;

export function signupUser(username, password) {
  if (users[username]) return { ok: false, msg: "L'utilisateur existe déjà" };
  
  const hash = crypto.createHash("sha256").update(password).digest("hex"); 
  const token = crypto.randomBytes(24).toString("hex");
  const isAdmin = (username === 'admin');
  
  users[username] = {
    username,
    password: hash,
    token,
    balance: 100, // Solde de départ de 100
    positions: [],
    trades: [],
    isAdmin: isAdmin, 
  };
  save(); // On sauvegarde ici, l'inscription est rare et importante
  return { ok: true, token, user: users[username] };
}

export function loginUser(username, password) {
  const u = users[username]; 
  if (!u) return { ok: false, msg: "Utilisateur non trouvé" };
  const hash = crypto.createHash("sha256").update(password).digest("hex");
  if (u.password !== hash) return { ok: false, msg: "Mauvais mot de passe" };
  return { ok: true, token: u.token, user: u };
}

export function getUserByToken(token) {
  const u = Object.values(users).find((x) => x.token === token); 
  return u ? { ok: true, user: u } : { ok: false, msg: "Token invalide" };
}

export function updateUser(user) {
  if (!user.username || !users[user.username]) return;
  
  users[user.username] = { ...users[user.username], ...user }; 
  
  // **** MODIFICATION CRITIQUE : ON REMET LA SAUVEGARDE ****
  // Maintenant que data.js utilise une sauvegarde atomique,
  // on peut appeler save() ici sans danger.
  // C'est ce qui sauvegarde ton solde et tes positions après un trade.
  save(); 
}

/**
 * Renvoie le Top 5 des utilisateurs triés par 'balance'
 */
export function getLeaderboard() {
  const allUsers = Object.values(users);
  
  const sanitized = allUsers.map(u => ({
    username: u.username,
    balance: u.balance
  }));
  
  sanitized.sort((a, b) => b.balance - a.balance);
  
  return sanitized.slice(0, 5);
}