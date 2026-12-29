/**
 * Konfigurace Firebase Realtime Database pro online multiplayer.
 *
 * Jak ji vyplnit:
 * 1. V Firebase Console (https://console.firebase.google.com) vytvoř projekt.
 * 2. Aktivuj Realtime Database (vytvoř databázi a vlož pravidla z database.rules.json).
 * 3. V Nastavení projektu -> Vaše aplikace -> Web (</>) zkopíruj objekt firebaseConfig
 *    a vlož hodnoty níže (včetně databaseURL!).
 *
 * Poznámka: Firebase údaje lze vložit i přímo ve hře přes tlačítko "Nastavení Firebase",
 * což se uloží do localStorage daného prohlížeče bez nutnosti upravovat tento soubor.
 */
export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyAxKu2BdR2Afo7foJyijrcx6uSU9-bF_qQ",
  authDomain: "rezba-party-k26.firebaseapp.com",
  databaseURL: "https://rezba-party-k26-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "rezba-party-k26",
  storageBucket: "rezba-party-k26.firebasestorage.app",
  messagingSenderId: "277294813704",
  appId: "1:277294813704:web:dc1c6e0d563ae64cdd77bd"
};

const STORAGE_KEY = "rezba_firebase_config";

export function isFirebaseConfigured(cfg) {
  if (!cfg || typeof cfg !== "object") return false;
  return Boolean(
    typeof cfg.apiKey === "string" && cfg.apiKey.trim().length > 8 &&
    typeof cfg.databaseURL === "string" && /^https:\/\/.+\.(firebaseio\.com|firebasedatabase\.app)/i.test(cfg.databaseURL.trim()) &&
    typeof cfg.projectId === "string" && cfg.projectId.trim().length > 2
  );
}

export function getSavedFirebaseConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return isFirebaseConfigured(parsed) ? normalizeFirebaseConfig(parsed) : null;
  } catch {
    return null;
  }
}

export function normalizeFirebaseConfig(cfg) {
  return {
    apiKey: String(cfg?.apiKey || "").trim(),
    authDomain: String(cfg?.authDomain || "").trim(),
    databaseURL: String(cfg?.databaseURL || "").trim().replace(/\/+$/, ""),
    projectId: String(cfg?.projectId || "").trim(),
    storageBucket: String(cfg?.storageBucket || "").trim(),
    messagingSenderId: String(cfg?.messagingSenderId || "").trim(),
    appId: String(cfg?.appId || "").trim(),
  };
}

export function getEffectiveFirebaseConfig() {
  const saved = getSavedFirebaseConfig();
  if (saved) return saved;
  if (isFirebaseConfigured(FIREBASE_CONFIG)) {
    return normalizeFirebaseConfig(FIREBASE_CONFIG);
  }
  return null;
}

export function saveRuntimeFirebaseConfig(cfg) {
  const normalized = normalizeFirebaseConfig(cfg);
  if (!isFirebaseConfigured(normalized)) {
    throw new Error("Neplatná Firebase konfigurace. Vyplň alespoň apiKey, databaseURL a projectId.");
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  return normalized;
}

export function clearRuntimeFirebaseConfig() {
  localStorage.removeItem(STORAGE_KEY);
}

export function buildConfigFileSnippet(cfg) {
  const n = normalizeFirebaseConfig(cfg);
  return `export const FIREBASE_CONFIG = ${JSON.stringify(n, null, 2)};`;
}
