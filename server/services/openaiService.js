// All communication with Gemini lives here.
// The API key stays on the server.
const { GoogleGenAI } = require("@google/genai");
const { httpError } = require("../middleware/errorMiddleware");

let client = null;

// Create the Gemini client lazily so the server can still start
// even if the API key has not been configured yet.
function getClient() {
    if (!process.env.GEMINI_API_KEY) {
        throw httpError(
            503,
            "The AI service is not configured. Ask the administrator to set GEMINI_API_KEY."
        );
    }

    if (!client) {
        client = new GoogleGenAI({
            apiKey: process.env.GEMINI_API_KEY,
        });
    }

    return client;
}

// Builds the system prompt: behaviour rules + the college information
// found for this question.
function buildSystemPrompt(contextEntries) {
    const collegeName = process.env.COLLEGE_NAME || "the college";

    const context = contextEntries.length ?
        contextEntries
        .map(
            (e, i) =>
            `${i + 1}. [${e.category}] Q: ${e.question}\n   A: ${e.answer}`
        )
        .join("\n") :
        "(No matching college information was found for this question.)";

    return `You are an AI assistant for ${collegeName}. Answer student questions using the available college information below.

Rules:
- Use ONLY the college information provided below for official facts. Do not invent college policies, fees, timings, faculty information, dates, phone numbers or other official information.
- If the information is unavailable or incomplete, clearly tell the student that the information is not available and suggest contacting the college administration.
- Use the earlier messages in the conversation to understand follow-up questions (for example, "What about weekends?" refers to the topic just discussed).
- If a question is ambiguous, ask one short clarifying question.
- Keep responses clear, helpful, concise and student-friendly. Use plain text (short sentences or simple "-" lists); do not use Markdown headings or tables.
- If the student greets you, greet them back and offer to help with college questions. If a question is unrelated to the college, politely say you can only help with college-related topics.
- Some entries may be marked [Sample]; treat them as the available information.

College information:
${context}`;
}

/**
 * @param {Array<{role:string, content:string}>} history
 * @param {string} userMessage
 * @param {Array} contextEntries
 * @returns {Promise<string>} the assistant's reply text
 */
async function generateReply(history, userMessage, contextEntries) {
    const gemini = getClient();

    // Gemini model
    const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

    // Keep only the last 10 messages to control token usage.
    const recent = history
        .slice(-10)
        .map((m) => `${m.role}: ${m.content}`)
        .join("\n");

    const prompt = `${buildSystemPrompt(contextEntries)}

Previous conversation:
${recent || "(No previous conversation.)"}

Student's new question:
${userMessage}

Answer the student directly.`;

    let response;

    try {
        response = await gemini.models.generateContent({
            model,
            contents: prompt,
        });
    } catch (err) {
        console.error("Gemini error:", err.status || "", err.message);

        if (err.status === 401 || err.status === 403) {
            throw httpError(
                502,
                "The Gemini API key was rejected. Please check GEMINI_API_KEY."
            );
        }

        if (err.status === 429) {
            throw httpError(
                429,
                "The Gemini AI service is busy or its free quota has been reached. Please try again later."
            );
        }

        if (err.status === 404) {
            throw httpError(
                502,
                `The Gemini model "${model}" is not available for this API key.`
            );
        }

        if (err.status) {
            throw httpError(
                502,
                "The Gemini AI service is temporarily unavailable. Please try again."
            );
        }

        throw httpError(
            502,
            "Could not reach the Gemini AI service. Please check the server's internet connection."
        );
    }

    const text = response.text ? response.text.trim() : "";

    if (!text) {
        throw httpError(
            502,
            "Gemini returned an empty response. Please try again."
        );
    }

    return text;
}

module.exports = {
    generateReply,
    buildSystemPrompt,
};