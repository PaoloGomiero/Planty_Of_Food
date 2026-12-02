const fs = require("fs");
const path = require("path");

const dataDirectory = path.join(__dirname, "data");
const dataFile = path.join(dataDirectory, "conversations.json");

if (!fs.existsSync(dataDirectory)) {
  fs.mkdirSync(dataDirectory, { recursive: true });
}

if (!fs.existsSync(dataFile)) {
  fs.writeFileSync(dataFile, JSON.stringify({}, null, 2));
}

function readConversations() {
  return JSON.parse(fs.readFileSync(dataFile, "utf8"));
}

function writeConversations(conversations) {
  fs.writeFileSync(
    dataFile,
    JSON.stringify(conversations, null, 2)
  );
}

// Converte l'oggetto letto dal JSON in una Map, così una chiave come
// "__proto__" è un semplice valore e non tocca il prototype.
function toMap(obj) {
  return new Map(Object.entries(obj));
}

// Ricostruisce un oggetto senza chiavi pericolose, per la serializzazione.
function toPlainObject(map) {
  return Object.fromEntries(map);
}

function getConversation(sessionId) {
  const conversations = toMap(readConversations());
  return conversations.get(sessionId) || [];
}

function saveMessage(sessionId, role, content) {
  const conversations = toMap(readConversations());

  const messages = conversations.get(sessionId) || [];

  messages.push({
    role,
    content,
    timestamp: new Date().toISOString()
  });

  conversations.set(sessionId, messages);

  writeConversations(toPlainObject(conversations));
}

module.exports = {
  getConversation,
  saveMessage
};
