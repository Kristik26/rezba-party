import { getEffectiveFirebaseConfig } from "../config/firebase-config.js";
import { LocalTransport } from "./local-transport.js";
import { FirebaseTransport } from "./firebase-transport.js";

export function createTransport(preferMode = "auto") {
  const fbCfg = getEffectiveFirebaseConfig();
  if (preferMode === "firebase" && fbCfg) {
    return new FirebaseTransport(fbCfg);
  }
  if (preferMode === "auto" && fbCfg) {
    return new FirebaseTransport(fbCfg);
  }
  return new LocalTransport();
}
