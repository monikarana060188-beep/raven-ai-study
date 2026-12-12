// Netlify serverless function. Keep OPENAI_API_KEY in Netlify environment variables.
exports.handler = async (event) => {
  const headers = {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS"
  };
  const reply = (statusCode, payload) => ({ statusCode, headers, body: JSON.stringify(payload) });
  if (event.httpMethod === "OPTIONS") return reply(200, {});
  if (event.httpMethod !== "POST") return reply(405, { error: "Method not allowed." });
  if (!process.env.OPENAI_API_KEY) return reply(503, { error: "AI setup is not finished yet. Add OPENAI_API_KEY in Netlify environment variables, then redeploy." });
  try {
    const body = JSON.parse(event.body || "{}");
    const question = String(body.question || "").trim().slice(0, 1500);
    const mode = body.mode === "explain" ? "explain" : "chat";
    const language = ["Hindi", "English", "Hinglish"].includes(body.language) ? body.language : "Hinglish";
    const level = String(body.level || "School student — simple explanation").slice(0, 100);
    if (!question) return reply(400, { error: "Please enter a question." });
    const instructions = [
      "You are Raven AI, a helpful and safe study assistant for school students.",
      "Keep answers age-appropriate, accurate, encouraging, and easy to understand.",
      "Never ask for passwords, API keys, addresses, or other private information.",
      "Do not provide dangerous instructions. If uncertain, say so clearly.",
      "Reply in " + language + ".",
      mode === "explain"
        ? "Explain the topic in a clear structure: simple meaning, how it works, an everyday example, and 3 key points. Use the learner level: " + level + "."
        : "Answer the student's question clearly. Use short steps or examples when useful. Learner level: " + level + "."
    ].join("\n");
    const apiResponse = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + process.env.OPENAI_API_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
        instructions,
        input: question,
        max_output_tokens: 700
      })
    });
    const data = await apiResponse.json();
    if (!apiResponse.ok) {
      const message = data && data.error && data.error.message ? data.error.message : "AI provider request failed.";
      return reply(apiResponse.status === 429 ? 429 : 502, { error: message });
    }
    let answer = data.output_text || "";
    if (!answer && Array.isArray(data.output)) {
      answer = data.output.flatMap(item => item.content || []).filter(part => part.type === "output_text").map(part => part.text).join("\n");
    }
    if (!answer) return reply(502, { error: "The AI returned an empty response. Please try again." });
    return reply(200, { answer });
  } catch (error) {
    return reply(500, { error: "Something went wrong. Please try again." });
  }
};