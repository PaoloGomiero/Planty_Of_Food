require("dotenv").config();

const express = require("express");
const cors = require("cors");
const { z } = require("zod");

const {
  getConversation,
  saveMessage
} = require("./conversationStore");

const { searchVeganRecipes } = require("./spoonacular");
const { generateReply, toPublicRecipe } = require("./llm");
const { searchRecipes } = require("./semanticSearch");

const {
  getStoredRecipes,
  saveRecipes
} = require("./recipeStore");

const app = express();

app.use(cors());
app.use(express.json());

// --- Validazione input (punto 4) ---
const sessionIdSchema = z.string().uuid();

const chatSchema = z.object({
  message: z.string().trim().min(1),
  sessionId: sessionIdSchema
});

const semanticSearchSchema = z.object({
  query: z.string().trim().min(1)
});

const aiTestSchema = z.object({
  message: z.string().min(1)
});

// Retrieve conversation history
app.get("/api/chat/history/:sessionId", (req, res) => {
  const sessionId = sessionIdSchema.parse(req.params.sessionId);

  res.json({
    history: getConversation(sessionId)
  });
});

// Shared AI assistant handler
async function handleAssistantChat(req, res) {
  const { message, sessionId } = chatSchema.parse(req.body);

  console.log("[Chat] User message:", message);

  // Retrieve previous conversation messages
  const history = getConversation(sessionId);

  // Save the new user message
  saveMessage(sessionId, "user", message);

  // Add current message to conversation context
  history.push({
    role: "user",
    content: message
  });

  // Generate response using Groq and RAG function calling
  const result = await generateReply(message, history);
  const reply = result.reply || String(result);

  // Save assistant response
  saveMessage(sessionId, "assistant", reply);

  res.json({
    reply,
    recipes: result.recipes ? result.recipes.map(toPublicRecipe) : [],
    history: getConversation(sessionId)
  });
}

// Both chat endpoints use the same AI assistant
app.post("/api/chat", handleAssistantChat);
app.post("/api/assistant-chat", handleAssistantChat);

// Search vegan recipes through Spoonacular and save locally
app.get("/api/recipes", async (req, res) => {
  const query = (req.query.query || "vegan").trim() || "vegan";

  console.log("Recipe search query:", query);

  const recipes = await searchVeganRecipes(query);
  const storedCount = saveRecipes(recipes);

  res.json({
    count: recipes.length,
    storedCount,
    recipes: recipes.map(toPublicRecipe)
  });
});

// Retrieve all locally stored recipes
app.get("/api/recipes/stored", (req, res) => {
  const recipes = getStoredRecipes();

  res.json({
    count: recipes.length,
    recipes: recipes.map(toPublicRecipe)
  });
});

// Test Groq without RAG
app.post("/api/ai-test", async (req, res) => {
  console.log("[AI TEST] Request received");

  const { message } = aiTestSchema.parse(req.body);

  const result = await generateReply(message);

  res.json({ reply: result.reply || String(result) });
});

// Semantic recipe search without generative AI
app.post("/api/semantic-search", async (req, res) => {
  const { query } = semanticSearchSchema.parse(req.body);

  console.log("[Semantic Search] Query:", query);

  const recipes = await searchRecipes(query);

  res.json({
    count: recipes.length,
    recipes: recipes.map(toPublicRecipe)
  });
});

// Backend health check
app.get("/api/health", (req, res) => {
  res.json({
    status: "success",
    message: "POF Backend is running 🌱"
  });
});

// --- Error handler centralizzato (punto 6) ---
app.use((err, req, res, next) => {
  const isValidationError =
    err instanceof z.ZodError ||
    err?.name === "ZodError" ||
    err?.name === "$ZodError" ||
    Array.isArray(err?.issues);

  if (isValidationError) {
    return res.status(400).json({ error: "Invalid request" });
  }

  // Il dettaglio resta solo nei log: al client va un messaggio generico.
  console.error("[Server] Error:", err);

  res.status(500).json({
    error: "Something went wrong. Please try again later."
  });
});


const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`POF server running on port ${PORT}`);
});
