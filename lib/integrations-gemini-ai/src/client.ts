import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.AI_INTEGRATIONS_GEMINI_API_KEY;
const baseUrl = process.env.AI_INTEGRATIONS_GEMINI_BASE_URL;

export const geminiConfigured = Boolean(apiKey && baseUrl);

export const ai = new GoogleGenAI({
  apiKey: apiKey ?? "not-configured",
  httpOptions: {
    apiVersion: "",
    baseUrl: baseUrl ?? "http://127.0.0.1",
  },
});
