import "dotenv/config";
import { GoogleGenAI } from "@google/genai";
import express from "express";
import cors from "cors";

const app = express();

/* -------------------------------
   CORS (Production Optimized)
-------------------------------- */
app.use(
  cors({
    origin: [
      "http://localhost:8080",
      "http://127.0.0.1:8080",
      "http://127.0.0.1:5500",
    ],
    credentials: true,
  })
);

app.use(express.json());

/* -------------------------------
   Gemini Config
-------------------------------- */
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const GEMINI_MODEL = "gemini-2.5-flash";
const PORT = process.env.PORT || 3000;

/* -------------------------------
   Health Check
-------------------------------- */
app.get("/health", (req, res) => {
  res.json({
    status: "OK",
    message: "Server is running",
    timestamp: new Date().toISOString(),
  });
});

/* -------------------------------
   Chat v1 (Basic)
-------------------------------- */
app.post("/chat", async (req, res) => {
  try {
    const { message } = req.body;

    if (!message) return res.status(400).json({ error: "Message is required" });

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [{ role: "user", parts: [{ text: message }] }],
    });

    const reply =
      response.candidates?.[0]?.content?.parts?.[0]?.text ||
      "No response generated";

    res.json({ reply });
  } catch (error) {
    console.error("Chat v1 Error:", error);
    res.status(500).json({ error: "Failed to generate response" });
  }
});

/* -------------------------------
   Chat v2 (With Conversation History)
-------------------------------- */
app.post("/chat-v2", async (req, res) => {
  try {
    const { message, history = [] } = req.body;

    if (!message) return res.status(400).json({ error: "Message is required" });

    const contents = [
      ...history.map((msg) => ({
        role: msg.role === "user" ? "user" : "model",
        parts: [{ text: msg.content }],
      })),
      { role: "user", parts: [{ text: message }] },
    ];

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents,
    });

    const reply =
      response.candidates?.[0]?.content?.parts?.[0]?.text ||
      "No response generated";

    res.json({ reply, model: GEMINI_MODEL });
  } catch (error) {
    console.error("Chat v2 Error:", error);
    res.status(500).json({ error: "Failed to generate response" });
  }
});

/* -------------------------------
   Start Server (IPv4 Forced)
-------------------------------- */
app.listen(PORT, "0.0.0.0", () => {
  console.log("=======================================");
  console.log(`🚀 Server running on PORT ${PORT}`);
  console.log(`🔍 Health check: http://localhost:${PORT}/health`);
  console.log("=======================================");
});
