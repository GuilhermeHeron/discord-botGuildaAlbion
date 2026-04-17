import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, 'data', 'database.json');

function loadDB() {
  try {
    const data = fs.readFileSync(DB_PATH, 'utf-8');
    const db = JSON.parse(data);
    if (!db.dgPosts) db.dgPosts = {};
    return db;
  } catch (e) {
    return { users: {}, roleta: [], dgPosts: {} };
  }
}

function ensureDgPosts(db) {
  if (!db.dgPosts) db.dgPosts = {};
  return db.dgPosts;
}

function saveDB(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf-8');
}

export function getPontos(userId) {
  const db = loadDB();
  return db.users[userId]?.pontos ?? 0;
}

export function setPontos(userId, pontos) {
  const db = loadDB();
  if (!db.users[userId]) db.users[userId] = { pontos: 0 };
  db.users[userId].pontos = Math.max(0, pontos);
  saveDB(db);
  return db.users[userId].pontos;
}

export function addPontos(userId, qtd) {
  const db = loadDB();
  if (!db.users[userId]) db.users[userId] = { pontos: 0 };
  db.users[userId].pontos = Math.max(0, (db.users[userId].pontos || 0) + qtd);
  saveDB(db);
  return db.users[userId].pontos;
}

export function getRoleta() {
  const db = loadDB();
  return db.roleta ?? [];
}

export function addItemRoleta(item) {
  const db = loadDB();
  if (!db.roleta) db.roleta = [];
  db.roleta.push(item);
  saveDB(db);
  return db.roleta;
}

export function getDB() {
  return loadDB();
}

export function getDgPost(messageId) {
  const db = loadDB();
  return ensureDgPosts(db)[messageId] ?? null;
}

export function saveDgPost(messageId, data) {
  const db = loadDB();
  ensureDgPosts(db)[messageId] = data;
  saveDB(db);
}

export function deleteDgPost(messageId) {
  const db = loadDB();
  if (ensureDgPosts(db)[messageId]) {
    delete db.dgPosts[messageId];
    saveDB(db);
  }
}

/** Retorna todos os posts DG criados por um usuário (para apagar a DG anterior ao criar nova). */
export function getDgPostsByCreator(creatorId) {
  const db = loadDB();
  const posts = ensureDgPosts(db);
  return Object.entries(posts)
    .filter(([, data]) => data.creatorId === creatorId)
    .map(([messageId, data]) => ({ messageId, channelId: data.channelId }));
}
