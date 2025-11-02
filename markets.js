import { getData, save } from "./data.js";

// Obtenir la référence à l'objet 'data' entier
const data = getData(); 
// 'market' est maintenant un alias direct pour data.market
const market = data.market; 

// Facteur de spread (ex: 0.01% de chaque côté)
const SPREAD_FACTOR = 0.0001;
const MAX_HISTORY = 20000; 

// Liste complète de TOUTES les cryptos de index.html
const defaultMarket = {
  BTC: { price: 106000 },
  ETH: { price: 3650 },
  BNB: { price: 1115 },
  SOL: { price: 200 },
  XRP: { price: 0.72 },
  ADA: { price: 0.41 },
  DOGE: { price: 0.089 },
  AVAX: { price: 25 },
  DOT: { price: 6.5 },
  LTC: { price: 74 },
  LINK: { price: 12.6 },
  MATIC: { price: 0.98 },
  TRX: { price: 0.09 },
  ATOM: { price: 9.5 },
  TON: { price: 2.9 },
  NEAR: { price: 3.8 },
  SHIB: { price: 0.000007 },
  ASTER: { price: 0.87 },
  PUMP: { price: 0.004 }
};

export function initMarket() {
  // 'load()' a déjà été appelé
  if (Object.keys(market).length === 0) {
    console.log("Marché vide, initialisation avec les 19 symboles par défaut.");
    Object.assign(market, defaultMarket); 
    
    for (const sym in market) {
      market[sym].hold = false;
      market[sym].activePump = null;
      market[sym].basePrice = market[sym].price; 
      market[sym].history = []; 
    }
    save(); 
  }

  let needsSave = false;
  for(const sym in defaultMarket) {
    if (!market[sym]) {
      console.log(`Ajout du symbole manquant au marché: ${sym}`);
      market[sym] = { 
        ...defaultMarket[sym], 
        hold: false, 
        activePump: null, 
        basePrice: defaultMarket[sym].price,
        history: [] 
      };
      needsSave = true;
    }
    
    if (typeof market[sym].hold === 'undefined') {
      market[sym].hold = false;
      needsSave = true;
    }
    if (typeof market[sym].activePump === 'undefined') {
      market[sym].activePump = null;
      needsSave = true;
    }
    if (typeof market[sym].basePrice === 'undefined') {
      market[sym].basePrice = market[sym].price;
      needsSave = true;
    }
    if (!market[sym].history) {
      market[sym].history = [];
      needsSave = true;
    }
  }
  if (needsSave) save();
}

export function tickMarket() {
  for (const sym in market) { 
    
    if (market[sym] && typeof market[sym].price === 'number') {
      
      const st = market[sym]; 
      if (st.hold) {
        continue; 
      }

      const last = st.price;
      const drift = (Math.random() - 0.5) * 0.002;
      let next = Math.max(0.000001, last * (1 + drift));

      if (st.activePump) {
        const pumpAmount = st.activePump.perStep;
        next = next * (1 + pumpAmount); 
        st.activePump.stepsLeft--;
        if (st.activePump.stepsLeft <= 0) {
          st.activePump = null; 
        }
      }
      
      st.price = next;
      
      if (!st.history) st.history = []; 
      st.history.push({ t: Date.now(), v: next });
      
      if (st.history.length > MAX_HISTORY) {
         st.history.splice(0, st.history.length - MAX_HISTORY);
      }
    }
  }
  
  // **** MODIFICATION CRITIQUE : ON NE SAUVEGARDE PLUS ICI ****
  // save(); // <- SUPPRIMÉ
}

export function getMarketSnapshot() {
  const snapshot = {};
  for (const sym in market) {
    const st = market[sym];
    if (st && typeof st.price === 'number') {
      snapshot[sym] = {
        price: st.price, 
        bid: st.price * (1 - SPREAD_FACTOR), 
        ask: st.price * (1 + SPREAD_FACTOR),
        history: st.history || [] 
      };
    }
  }
  return snapshot; 
}


export function handleMarketAction(payload) {
  const { action, sym, percent, duration } = payload;
  const st = market[sym]; 

  if (!st) {
    console.warn(`Action admin reçue pour symbole inconnu: ${sym}`);
    return;
  }

  if (action === "pump") {
    const frac = percent / 100;
    if (frac === 0) return;
    const TICK_MS = 1000; 
    const steps = Math.max(3, Math.round(duration * (1000 / TICK_MS)));
    st.activePump = { perStep: frac / steps, stepsLeft: steps };
    console.log(`ACTION: PUMP/DUMP ${sym} de ${percent}% sur ${duration}s`);
  } 
  else if (action === "toggle_hold") {
    st.hold = !st.hold;
    if (st.hold) {
      st.activePump = null; 
    }
    console.log(`ACTION: HOLD pour ${sym} est maintenant ${st.hold}`);
  } 
  else if (action === "reset") {
    st.price = st.basePrice; 
    st.hold = false;
    st.activePump = null;
    st.history = []; 
    console.log(`ACTION: RESET de ${sym} à ${st.basePrice}`);
  }
  
  save(); // On sauvegarde ici, car c'est une action manuelle importante
}