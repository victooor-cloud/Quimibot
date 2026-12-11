/** Persistência local (localStorage) do histórico de conversas e das preferências. */
const KEY = 'quimibot:v1';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || { chats: [], prefs: {} }; } catch { return { chats: [], prefs: {} }; } };
const write = d => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* cheio ou bloqueado */ } };

export const listChats = () => load().chats.slice().sort((a, b) => b.ts - a.ts);
export const getChat = id => load().chats.find(c => c.id === id) || null;
export function saveChat(chat) {
  const d = load(); const i = d.chats.findIndex(c => c.id === chat.id);
  if (i >= 0) d.chats[i] = chat; else d.chats.push(chat);
  d.chats = d.chats.slice(-60); write(d);
}
export const getPref = (k, def) => { const v = load().prefs[k]; return v === undefined ? def : v; };
export function setPref(k, v) { const d = load(); d.prefs[k] = v; write(d); }
