/**
 * LinguaLive's small local server.
 *
 * It serves the website and makes the private LiveAvatar request. Keeping this
 * request here means the browser never receives the API key from .env.
 */
const http = require("http");
const fs = require("fs");
const path = require("path");

const projectFolder = __dirname;
const port = 3000;

function loadPrivateSettings() {
  const settingsPath = path.join(projectFolder, ".env");
  if (!fs.existsSync(settingsPath)) return;

  for (const line of fs.readFileSync(settingsPath, "utf8").split(/\r?\n/)) {
    const cleanLine = line.trim();
    if (!cleanLine || cleanLine.startsWith("#")) continue;
    const equalsAt = cleanLine.indexOf("=");
    if (equalsAt < 1) continue;
    const key = cleanLine.slice(0, equalsAt).trim();
    const value = cleanLine.slice(equalsAt + 1).trim().replace(/^['"]|['"]$/g, "");
    if (!process.env[key]) process.env[key] = value;
  }
}

loadPrivateSettings();

// Each scenario maps to its saved LiveAvatar Voice Agent. A Voice Agent already
// contains Claire's French voice, language, and matching conversation context.
const scenarioVoiceAgents = {
  "new-friend": "LIVEAVATAR_NEW_FRIEND_VOICE_AGENT_ID",
  "cafe-barista": "LIVEAVATAR_CAFE_VOICE_AGENT_ID",
};

function sendJson(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

function serveFile(request, response) {
  const requestPath = request.url === "/" ? "/index.html" : decodeURIComponent(request.url.split("?")[0]);
  const safePath = path.resolve(projectFolder, `.${requestPath}`);
  if (!safePath.startsWith(projectFolder)) {
    response.writeHead(403).end("Not found");
    return;
  }

  const contentTypes = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript" };
  fs.readFile(safePath, (error, content) => {
    if (error) {
      response.writeHead(404).end("Not found");
      return;
    }
    response.writeHead(200, { "Content-Type": `${contentTypes[path.extname(safePath)] || "text/plain"}; charset=utf-8` });
    response.end(content);
  });
}

async function createLiveAvatarEmbed(request, response) {
  let body = "";
  request.on("data", (chunk) => { body += chunk; });
  request.on("end", async () => {
    try {
      const { scenarioId } = JSON.parse(body || "{}");
      const voiceAgentSettingName = scenarioVoiceAgents[scenarioId];
      const apiKey = process.env.LIVEAVATAR_API_KEY;
      const avatarId = process.env.LIVEAVATAR_AVATAR_ID;
      const voiceAgentId = voiceAgentSettingName && process.env[voiceAgentSettingName];

      if (!apiKey || !avatarId || !voiceAgentId) {
        sendJson(response, 503, { message: "LiveAvatar is not configured yet. Please complete your private LinguaLive settings file." });
        return;
      }

      const liveAvatarResponse = await fetch("https://api.liveavatar.com/v2/embeddings", {
        method: "POST",
        headers: { "X-API-KEY": apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          avatar_id: avatarId,
          voice_agent_id: voiceAgentId,
          orientation: "horizontal",
          is_sandbox: process.env.LIVEAVATAR_SANDBOX !== "false",
        }),
      });
      const liveAvatarData = await liveAvatarResponse.json();
      const embedUrl = liveAvatarData?.data?.url;

      if (!liveAvatarResponse.ok || !embedUrl) {
        console.error("LiveAvatar did not create an embed:", liveAvatarResponse.status, liveAvatarData?.message);
        sendJson(response, 502, { message: "Claire could not start. Please check the avatar and Voice Agent settings, then try again." });
        return;
      }

      sendJson(response, 200, { url: embedUrl });
    } catch (error) {
      console.error("LiveAvatar connection error:", error.message);
      sendJson(response, 500, { message: "Claire could not connect. Please try again." });
    }
  });
}

http.createServer((request, response) => {
  if (request.method === "POST" && request.url === "/api/liveavatar/embed") {
    createLiveAvatarEmbed(request, response);
    return;
  }
  if (request.method === "GET" && request.url === "/api/health") {
    sendJson(response, 200, { ready: Boolean(process.env.LIVEAVATAR_API_KEY) });
    return;
  }
  if (request.method === "GET") serveFile(request, response);
  else response.writeHead(405).end("Method not allowed");
}).listen(port, () => {
  console.log(`LinguaLive is ready at http://localhost:${port}`);
});
