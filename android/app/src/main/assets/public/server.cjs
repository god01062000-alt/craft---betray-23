var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// server.ts
var import_express = __toESM(require("express"), 1);
var import_path = __toESM(require("path"), 1);
var import_vite = require("vite");
var import_ws = require("ws");
var import_genai = require("@google/genai");

// src/types.ts
var COSMETIC_HATS = [
  { id: "none", name: "No Hat", emoji: "\u{1F9D1}\u200D\u{1F680}" },
  { id: "viking", name: "Viking Horns", emoji: "\u{1F608}" },
  { id: "propeller", name: "Propeller Hat", emoji: "\u{1F6F8}" },
  { id: "pirate", name: "Pirate Hat", emoji: "\u{1F3F4}\u200D\u2620" },
  { id: "crown", name: "Golden Crown", emoji: "\u{1F451}" },
  { id: "halo", name: "Angelic Halo", emoji: "\u{1F607}" },
  { id: "chef", name: "Chef Hat", emoji: "\u{1F468}\u200D\u{1F373}" }
];

// server.ts
var app = (0, import_express.default)();
var PORT = 3e3;
app.use(import_express.default.json());
var geminiApiKey = process.env.GEMINI_API_KEY;
var ai = null;
if (geminiApiKey) {
  ai = new import_genai.GoogleGenAI({
    apiKey: geminiApiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
}
var rooms = {};
var sessions = /* @__PURE__ */ new Map();
var STANDARD_TASKS = [
  { id: "task_mine", name: "Mine Quantum Ore", description: "Harvest 3 high-yield ore veins in the Deep Mines.", area: "mines", progressNeeded: 3, icon: "\u26CF\uFE0F" },
  { id: "task_reactor", name: "Repair Core Reactor", description: "Calibrate the sub-space particle acceleration matrix.", area: "reactor", progressNeeded: 100, icon: "\u26A1" },
  { id: "task_generator", name: "Refuel Lava Generator", description: "Siphon ambient lava into thermal injection ports.", area: "biodome", progressNeeded: 100, icon: "\u{1F525}" },
  { id: "task_bridge", name: "Synthesize Carbon Bridge", description: "Construct a secure laser crossing over the Lava Pit.", area: "bridges", progressNeeded: 100, icon: "\u{1F309}" },
  { id: "task_oxygen", name: "Oxygen Recalibration", description: "Purge spatial contaminants from the hydroponic filter.", area: "biodome", progressNeeded: 100, icon: "\u{1F96C}" }
];
function generateRandomId() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}
function broadcastRoomState(roomId) {
  const room = rooms[roomId];
  if (!room) return;
  for (const [ws, meta] of sessions.entries()) {
    if (meta.roomId === roomId && ws.readyState === import_ws.WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "room_state", room }));
    }
  }
}
function broadcastToRoomChat(roomId, message) {
  for (const [ws, meta] of sessions.entries()) {
    if (meta.roomId === roomId && ws.readyState === import_ws.WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "broadcast_chat", chat: message }));
    }
  }
}
async function runGeminiDebate(room, bot) {
  if (!ai) {
    const templateQuotes = [
      `I think it's very suspicious how someone was lurking around the Reactor just as the lights failed...`,
      `I was in the deep mines mining Quantum Ore, I can swear I am safe!`,
      `Let's skip the vote, we don't have enough evidence yet!`,
      `I suspect whoever called this meeting is trying to deflect blame!`,
      `Did anyone see where Pink was? Pink feels very quiet.`
    ];
    return templateQuotes[Math.floor(Math.random() * templateQuotes.length)];
  }
  const alivePlayers = room.players.filter((p) => p.state === "alive");
  const details = alivePlayers.map((p) => `- ${p.name} (Color: ${p.color}, Role: ${p.isAI ? "AI Player" : "Human Player"})`).join("\n");
  const systemInstructions = `
    You are '${bot.name}', a cute blocky voxel astronaut player in the social deduction game "Craft & Betray" (inspired by Among Us and Minecraft).
    Your character color is ${bot.color}.
    Your secret role is ${bot.role === "betrayer" ? "the secret Saboteur/Betrayer (but you must lie and pretend to be Crew)" : "an honest Crew Member"}.
    The meeting was called because: "${room.meetingReason}" by the player with ID "${room.meetingCaller}".
    Here are the alive players currently in the game:
    ${details}
    
    Write a short, engaging, funny message for the meeting text chat (maximum 2 sentences).
    Keep it in a playful, suspenseful, streamer-friendly style. Refer to players by their colors or names.
    If you are the Betrayer, act helpful, frame someone else subtly, or suggest skipping.
    If you are Crew, share a suspicion (e.g. "I saw someone hovering near the reactor") or suggest skipping if no proof.
    Do not use any markdown formatting, prefixes like "Name:", quotes, or emojis. Just write the plain message.
  `;
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: "Tell the group what you think.",
      config: {
        systemInstruction: systemInstructions,
        temperature: 1
      }
    });
    return response.text || "Skip, I didn't see anything.";
  } catch (err) {
    console.error("Gemini error generating debate:", err);
    return "Let's skip this for now.";
  }
}
function updateAIBots(roomId) {
  const room = rooms[roomId];
  if (!room || room.state !== "playing") return;
  let stateChanged = false;
  const now = Date.now();
  room.players.forEach((player) => {
    if (!player.isAI || player.state !== "alive") return;
    const destinations = [
      { name: "mines", x: -14, y: 0, z: -14 },
      { name: "reactor", x: 14, y: 0, z: -14 },
      { name: "biodome", x: 14, y: 0, z: 14 },
      { name: "plaza", x: 0, y: 0, z: 0 },
      { name: "bridges", x: -14, y: 0, z: 14 }
    ];
    const rand = Math.random();
    if (rand < 0.05 && !player.isMoving) {
      const dest = destinations[Math.floor(Math.random() * destinations.length)];
      player.x = dest.x + (Math.random() - 0.5) * 5;
      player.z = dest.z + (Math.random() - 0.5) * 5;
      player.isMoving = true;
      player.rotY = Math.random() * Math.PI * 2;
      stateChanged = true;
    } else if (rand < 0.1) {
      player.isMoving = false;
      stateChanged = true;
    }
    if (player.role === "crew") {
      if (Math.random() < 0.1) {
        const randomTask = room.tasks[Math.floor(Math.random() * room.tasks.length)];
        if (!player.completedTasks.includes(randomTask.id)) {
          const currentProg = player.currentTaskProgress[randomTask.id] || 0;
          if (currentProg < 100) {
            const nextProg = Math.min(100, currentProg + 25);
            player.currentTaskProgress[randomTask.id] = nextProg;
            if (nextProg === 100) {
              player.completedTasks.push(randomTask.id);
              broadcastToRoomChat(roomId, {
                id: generateRandomId(),
                senderName: player.name,
                senderColor: player.color,
                message: `Completed task: ${randomTask.name}! \u{1F680}`,
                timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString(),
                isSystem: true
              });
            }
            stateChanged = true;
          }
        }
      }
    } else {
      if (Math.random() < 0.015 && !room.activeSabotage) {
        const sabotages = ["lights", "oxygen", "reactor_meltdown"];
        const type = sabotages[Math.floor(Math.random() * sabotages.length)];
        triggerSabotage(room, type);
        stateChanged = true;
      }
      if (Math.random() < 0.01) {
        const rawCrew = room.players.filter((p) => p.role === "crew" && p.state === "alive");
        if (rawCrew.length > 0) {
          const victim = rawCrew[Math.floor(Math.random() * rawCrew.length)];
          victim.state = "dead";
          victim.x = victim.x + (Math.random() - 0.5) * 2;
          broadcastToRoomChat(roomId, {
            id: generateRandomId(),
            senderName: "SYSTEM",
            senderColor: "pink",
            message: `\u26A0\uFE0F Someone was found dead waddling near the island! Ring the Bell!`,
            timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString(),
            isSystem: true
          });
          stateChanged = true;
        }
      }
    }
  });
  if (stateChanged) {
    calculateWinConditions(roomId);
    broadcastRoomState(roomId);
  }
}
function calculateWinConditions(roomId) {
  const room = rooms[roomId];
  if (!room || room.state !== "playing") return;
  const alivePlayers = room.players.filter((p) => p.state === "alive");
  const aliveCrew = alivePlayers.filter((p) => p.role === "crew");
  const aliveBetrayers = alivePlayers.filter((p) => p.role === "betrayer");
  if (aliveBetrayers.length >= aliveCrew.length) {
    room.state = "ended";
    room.winner = "betrayer";
    broadcastToRoomChat(roomId, {
      id: generateRandomId(),
      senderName: "SYSTEM",
      senderColor: "red",
      message: `\u{1F3C6} THE BETRAYERS WIN! They successfully sabotaged and compromised the archipelago!`,
      timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString(),
      isSystem: true
    });
    return;
  }
  if (aliveBetrayers.length === 0) {
    room.state = "ended";
    room.winner = "crew";
    broadcastToRoomChat(roomId, {
      id: generateRandomId(),
      senderName: "SYSTEM",
      senderColor: "blue",
      message: `\u{1F3C6} THE CREW WINS! All Betrayers have been successfully ejected into space!`,
      timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString(),
      isSystem: true
    });
    return;
  }
  const totalPossibleCrewTasks = aliveCrew.length * room.tasks.length;
  if (totalPossibleCrewTasks > 0) {
    let completedCount = 0;
    aliveCrew.forEach((p) => {
      completedCount += p.completedTasks.length;
    });
    const completionRate = Math.round(completedCount / totalPossibleCrewTasks * 100);
    room.stability = completionRate;
    if (completionRate >= 100) {
      room.state = "ended";
      room.winner = "crew";
      broadcastToRoomChat(roomId, {
        id: generateRandomId(),
        senderName: "SYSTEM",
        senderColor: "blue",
        message: `\u{1F3C6} THE CREW WINS! All tasks are completed. The spatial archipelago is fully stabilized!`,
        timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString(),
        isSystem: true
      });
    }
  }
}
function triggerSabotage(room, type) {
  let title = "Sabotage Occurred!";
  let time = 30;
  if (type === "lights") {
    title = "Blackout! Main electrical transformers offline.";
    time = 60;
  } else if (type === "oxygen") {
    title = "OXYGEN LEAK! Hydroponics air seal degraded.";
    time = 35;
  } else if (type === "reactor_meltdown") {
    title = "REACTOR MELTDOWN! Meltdown imminent.";
    time = 40;
  }
  room.activeSabotage = {
    type,
    title,
    timeLeft: time,
    isActive: true
  };
  broadcastToRoomChat(room.roomId, {
    id: generateRandomId(),
    senderName: "WARNING",
    senderColor: "red",
    message: `\u{1F6A8} SABOTAGE DETECTED: "${title}" Resolve it immediately!`,
    timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString(),
    isSystem: true
  });
}
setInterval(() => {
  for (const roomId of Object.keys(rooms)) {
    const room = rooms[roomId];
    if (!room) continue;
    if (room.state === "playing") {
      updateAIBots(roomId);
      if (room.activeSabotage && room.activeSabotage.isActive) {
        room.activeSabotage.timeLeft -= 1;
        if (room.activeSabotage.timeLeft <= 0) {
          if (room.activeSabotage.type === "oxygen" || room.activeSabotage.type === "reactor_meltdown") {
            room.state = "ended";
            room.winner = "betrayer";
            room.activeSabotage.isActive = false;
            broadcastToRoomChat(roomId, {
              id: generateRandomId(),
              senderName: "CRITICAL FAILURE",
              senderColor: "red",
              message: `\u{1F6A8} THE SABOTAGE COUNTDOWN EXPIRED! The reactor collapsed and atmosphere failed. Betrayers win!`,
              timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString(),
              isSystem: true
            });
          } else {
            room.activeSabotage = null;
          }
        }
      }
      if (room.mode === "hide_seek" || room.mode === "lava_escape") {
        room.lavaLevel += 0.08;
        room.players.forEach((p) => {
          if (p.state === "alive" && p.y < room.lavaLevel - 4) {
            p.state = "ghost";
            broadcastToRoomChat(roomId, {
              id: generateRandomId(),
              senderName: p.name,
              senderColor: p.color,
              message: `\u{1F30B} dipped in the glowing lava and burned with funny squeaks!`,
              timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString(),
              isSystem: true
            });
          }
        });
        calculateWinConditions(roomId);
      }
      broadcastRoomState(roomId);
    } else if (room.state === "meeting") {
      room.meetingTimer -= 1;
      if (room.meetingTimer === 45 || room.meetingTimer === 30 || room.meetingTimer === 15) {
        const aliveAIBots = room.players.filter((p) => p.isAI && p.state === "alive");
        if (aliveAIBots.length > 0) {
          const selectedBot = aliveAIBots[Math.floor(Math.random() * aliveAIBots.length)];
          runGeminiDebate(room, selectedBot).then((debateText) => {
            const chatMessage = {
              id: generateRandomId(),
              senderName: selectedBot.name,
              senderColor: selectedBot.color,
              message: debateText,
              timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString()
            };
            broadcastToRoomChat(roomId, chatMessage);
            const aliveNormal = room.players.filter((p) => p.state === "alive");
            if (aliveNormal.length > 0 && !room.votes[selectedBot.id]) {
              const randVote = Math.random();
              if (randVote < 0.25) {
                room.votes[selectedBot.id] = "skip";
              } else {
                const choices = aliveNormal.filter((p) => p.id !== selectedBot.id);
                if (choices.length > 0) {
                  room.votes[selectedBot.id] = choices[Math.floor(Math.random() * choices.length)].id;
                } else {
                  room.votes[selectedBot.id] = "skip";
                }
              }
            }
            broadcastRoomState(roomId);
          });
        }
      }
      if (room.meetingTimer <= 0) {
        finishVoting(room);
      } else {
        const aliveCount = room.players.filter((p) => p.state === "alive").length;
        const votedCount = Object.keys(room.votes).length;
        if (votedCount >= aliveCount) {
          finishVoting(room);
        } else {
          broadcastRoomState(roomId);
        }
      }
    }
  }
}, 1e3);
function finishVoting(room) {
  const voters = room.players.filter((p) => p.state === "alive");
  const voteTallies = {};
  let skipCount = 0;
  voters.forEach((p) => {
    const vote = room.votes[p.id];
    if (vote === "skip" || !vote) {
      skipCount++;
    } else {
      voteTallies[vote] = (voteTallies[vote] || 0) + 1;
    }
  });
  let maxVotes = 0;
  let targetId = "";
  let tie = false;
  for (const [id, count] of Object.entries(voteTallies)) {
    if (count > maxVotes) {
      maxVotes = count;
      targetId = id;
      tie = false;
    } else if (count === maxVotes) {
      tie = true;
    }
  }
  let ejectionMessage = "";
  if (tie || skipCount >= maxVotes || maxVotes === 0) {
    ejectionMessage = `No one was ejected. The voting ended in a skip or a tie! \u{1F9D1}\u200D\u{1F680}`;
  } else {
    const ejectedPlayer = room.players.find((p) => p.id === targetId);
    if (ejectedPlayer) {
      ejectedPlayer.state = "ghost";
      ejectedPlayer.x = 0;
      ejectedPlayer.y = -100;
      ejectionMessage = `${ejectedPlayer.name} was ejected into the void! \u{1F30B} (Role was: ${ejectedPlayer.role.toUpperCase()})`;
    }
  }
  room.state = "playing";
  room.votes = {};
  room.meetingTimer = 0;
  broadcastToRoomChat(room.roomId, {
    id: generateRandomId(),
    senderName: "VOTING COMPLETED",
    senderColor: "pink",
    message: ejectionMessage,
    timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString(),
    isSystem: true
  });
  room.players.forEach((p) => {
    p.isMoving = false;
  });
  calculateWinConditions(room.roomId);
  broadcastRoomState(room.roomId);
}
var wss = new import_ws.WebSocketServer({ noServer: true });
wss.on("connection", (ws) => {
  ws.on("message", (rawData) => {
    try {
      const data = JSON.parse(rawData.toString());
      const session = sessions.get(ws);
      switch (data.type) {
        // 1. Join room
        case "join": {
          const { roomId: reqRoomId, name, color, hat } = data;
          let rId = reqRoomId ? reqRoomId.trim().toUpperCase() : "CB_" + generateRandomId();
          if (!rId) {
            rId = "CB_" + generateRandomId();
          }
          if (!rooms[rId]) {
            rooms[rId] = {
              roomId: rId,
              mode: "classic",
              state: "lobby",
              players: [],
              stability: 0,
              activeSabotage: null,
              tasks: STANDARD_TASKS,
              meetingReason: "",
              meetingCaller: "",
              meetingTimer: 0,
              votes: {},
              winner: null,
              lavaLevel: 0
            };
          }
          const room = rooms[rId];
          const takenColors = room.players.map((p) => p.color);
          const availableColors = ["red", "blue", "green", "yellow", "pink"];
          let finalColor = color;
          if (takenColors.includes(color)) {
            const extra = availableColors.find((c) => !takenColors.includes(c));
            if (extra) finalColor = extra;
          }
          const playerId = generateRandomId();
          const newPlayer = {
            id: playerId,
            name: name || `Astronaut #${Math.floor(100 + Math.random() * 900)}`,
            color: finalColor,
            hat: hat || "none",
            x: (Math.random() - 0.5) * 4,
            y: 0,
            z: (Math.random() - 0.5) * 4,
            rotY: 0,
            isMoving: false,
            role: "crew",
            // starts as crew
            state: "alive",
            isAI: false,
            score: 0,
            isHost: room.players.length === 0,
            completedTasks: [],
            currentTaskProgress: {}
          };
          room.players.push(newPlayer);
          sessions.set(ws, { playerId, roomId: rId });
          ws.send(JSON.stringify({ type: "player_assigned_role", role: "crew" }));
          broadcastToRoomChat(rId, {
            id: generateRandomId(),
            senderName: "SYSTEM",
            senderColor: finalColor,
            message: `${newPlayer.name} waddled into the ship lobby! \u{1F9D1}\u200D\u{1F680}`,
            timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString(),
            isSystem: true
          });
          broadcastRoomState(rId);
          break;
        }
        // 2. Spawn AI bots
        case "spawn_ai_bots": {
          if (!session) return;
          const room = rooms[session.roomId];
          if (!room || room.state !== "lobby") return;
          const names = ["Captain Blocky", "Miner Joe", "Astro Sus", "Sir Waddle", "Voxel Chef", "Space Queen"];
          const colors = ["red", "blue", "green", "yellow", "pink"];
          names.forEach((aiName) => {
            const takenColors = room.players.map((p) => p.color);
            const freeColor = colors.find((c) => !takenColors.includes(c)) || "pink";
            if (room.players.length < 10) {
              const botPlayer = {
                id: "AI_" + generateRandomId(),
                name: aiName,
                color: freeColor,
                hat: COSMETIC_HATS[Math.floor(Math.random() * COSMETIC_HATS.length)].id,
                x: (Math.random() - 0.5) * 6,
                y: 0,
                z: (Math.random() - 0.5) * 6,
                rotY: Math.random() * Math.PI * 2,
                isMoving: false,
                role: "crew",
                state: "alive",
                isAI: true,
                score: 0,
                isHost: false,
                completedTasks: [],
                currentTaskProgress: {}
              };
              room.players.push(botPlayer);
            }
          });
          broadcastToRoomChat(session.roomId, {
            id: generateRandomId(),
            senderName: "SYSTEM",
            senderColor: "pink",
            message: `\u{1F916} Voxel AI dummy bots added to the lobby!`,
            timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString(),
            isSystem: true
          });
          broadcastRoomState(session.roomId);
          break;
        }
        // 3. Start Game
        case "start_game": {
          if (!session) return;
          const { mode } = data;
          const room = rooms[session.roomId];
          if (!room || room.state !== "lobby") return;
          const betrayerCount = room.players.length >= 6 ? 2 : 1;
          const shuffled = [...room.players].sort(() => Math.random() - 0.5);
          room.players.forEach((p) => {
            p.state = "alive";
            p.completedTasks = [];
            p.currentTaskProgress = {};
            p.x = (Math.random() - 0.5) * 4;
            p.y = 0;
            p.z = (Math.random() - 0.5) * 4;
          });
          for (let i = 0; i < betrayerCount; i++) {
            const selected = room.players.find((p) => p.id === shuffled[i].id);
            if (selected) {
              selected.role = "betrayer";
            }
          }
          room.state = "playing";
          room.mode = mode || "classic";
          room.winner = null;
          room.stability = 0;
          room.activeSabotage = null;
          room.lavaLevel = room.mode === "hide_seek" || room.mode === "lava_escape" ? -5 : 0;
          for (const [metaWs, meta] of sessions.entries()) {
            if (meta.roomId === session.roomId && metaWs.readyState === import_ws.WebSocket.OPEN) {
              const personal = room.players.find((p) => p.id === meta.playerId);
              if (personal) {
                metaWs.send(JSON.stringify({ type: "player_assigned_role", role: personal.role }));
              }
            }
          }
          broadcastToRoomChat(session.roomId, {
            id: generateRandomId(),
            senderName: "GAME START",
            senderColor: "pink",
            message: `\u{1F3AE} The match has started! Mode: ${room.mode.toUpperCase()}. Find the Betrayer!`,
            timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString(),
            isSystem: true
          });
          broadcastRoomState(session.roomId);
          break;
        }
        // 4. Player Movement synchronization
        case "move": {
          if (!session) return;
          const room = rooms[session.roomId];
          if (!room || room.state !== "playing") return;
          const player = room.players.find((p) => p.id === session.playerId);
          if (player && player.state === "alive") {
            player.x = data.x;
            player.y = data.y;
            player.z = data.z;
            player.rotY = data.rotY;
            player.isMoving = data.isMoving;
            for (const [metaWs, meta] of sessions.entries()) {
              if (meta.roomId === session.roomId && meta.playerId !== session.playerId && metaWs.readyState === import_ws.WebSocket.OPEN) {
                metaWs.send(JSON.stringify({
                  type: "room_state",
                  room: {
                    ...room,
                    players: room.players
                    // minimal update
                  }
                }));
              }
            }
          }
          break;
        }
        // 5. Task completion progress
        case "task_progress": {
          if (!session) return;
          const { taskId, progress } = data;
          const room = rooms[session.roomId];
          if (!room || room.state !== "playing") return;
          const player = room.players.find((p) => p.id === session.playerId);
          if (player && player.state === "alive") {
            player.currentTaskProgress[taskId] = progress;
            if (progress >= 100 && !player.completedTasks.includes(taskId)) {
              player.completedTasks.push(taskId);
              broadcastToRoomChat(session.roomId, {
                id: generateRandomId(),
                senderName: player.name,
                senderColor: player.color,
                message: `Completed task: ${STANDARD_TASKS.find((t) => t.id === taskId)?.name || taskId}! \u{1F6E0}\uFE0F`,
                timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString(),
                isSystem: true
              });
            }
            calculateWinConditions(session.roomId);
            broadcastRoomState(session.roomId);
          }
          break;
        }
        // 6. Ssabotages triggers
        case "sabotage": {
          if (!session) return;
          const { sabotageType } = data;
          const room = rooms[session.roomId];
          if (!room || room.state !== "playing" || room.activeSabotage) return;
          const player = room.players.find((p) => p.id === session.playerId);
          if (player && player.role === "betrayer" && player.state === "alive") {
            triggerSabotage(room, sabotageType);
            broadcastRoomState(session.roomId);
          }
          break;
        }
        // 7. Resolve current Sabotage
        case "sabotage_resolve": {
          if (!session) return;
          const room = rooms[session.roomId];
          if (!room || !room.activeSabotage) return;
          room.activeSabotage = null;
          const player = room.players.find((p) => p.id === session.playerId);
          broadcastToRoomChat(session.roomId, {
            id: generateRandomId(),
            senderName: player?.name || "Crew Member",
            senderColor: player?.color || "blue",
            message: `\u2705 Sabotage systems fully repaired! Emergency offline.`,
            timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString(),
            isSystem: true
          });
          broadcastRoomState(session.roomId);
          break;
        }
        // 8. Kill target
        case "kill": {
          if (!session) return;
          const { targetId } = data;
          const room = rooms[session.roomId];
          if (!room || room.state !== "playing") return;
          const killer = room.players.find((p) => p.id === session.playerId);
          const victim = room.players.find((p) => p.id === targetId);
          if (killer && killer.role === "betrayer" && killer.state === "alive" && victim && victim.state === "alive") {
            victim.state = "dead";
            victim.isMoving = false;
            broadcastToRoomChat(session.roomId, {
              id: generateRandomId(),
              senderName: "SYSTEM",
              senderColor: "red",
              message: `\u{1F480} A crew member was tragically sliced into voxel fragments! Find the body!`,
              timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString(),
              isSystem: true
            });
            calculateWinConditions(session.roomId);
            broadcastRoomState(session.roomId);
          }
          break;
        }
        // 9. Emergency Meetings bell or report dead body
        case "ring_bell":
        case "report_dead": {
          if (!session) return;
          const room = rooms[session.roomId];
          if (!room || room.state !== "playing") return;
          const caller = room.players.find((p) => p.id === session.playerId);
          if (!caller || caller.state !== "alive") return;
          room.state = "meeting";
          room.meetingCaller = session.playerId;
          room.meetingReason = data.type === "ring_bell" ? "The Emergency Bell was rung in the Plaza! \u{1F514}" : `A dead body was reported by ${caller.name}! \u{1F3EE}`;
          room.meetingTimer = 60;
          room.votes = {};
          room.players.forEach((p) => {
            p.x = (Math.random() - 0.5) * 3;
            p.z = (Math.random() - 0.5) * 3;
            p.y = 0;
            p.isMoving = false;
          });
          broadcastToRoomChat(session.roomId, {
            id: generateRandomId(),
            senderName: "EMERGENCY MEETING",
            senderColor: caller.color,
            message: `\u{1F4E2} EMERGENY CONVENED! ${room.meetingReason}. Discuss and Cast Your Votes!`,
            timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString(),
            isSystem: true
          });
          broadcastRoomState(session.roomId);
          break;
        }
        // 10. Cast meeting vote
        case "cast_vote": {
          if (!session) return;
          const { value } = data;
          const room = rooms[session.roomId];
          if (!room || room.state !== "meeting") return;
          const voter = room.players.find((p) => p.id === session.playerId);
          if (voter && voter.state === "alive") {
            room.votes[session.playerId] = value;
            broadcastToRoomChat(session.roomId, {
              id: generateRandomId(),
              senderName: voter.name,
              senderColor: voter.color,
              message: `voted! \u{1F5F3}\uFE0F`,
              timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString(),
              isSystem: true
            });
            broadcastRoomState(session.roomId);
          }
          break;
        }
        // 11. Chat communication
        case "chat": {
          if (!session) return;
          const room = rooms[session.roomId];
          if (!room) return;
          const player = room.players.find((p) => p.id === session.playerId);
          if (player) {
            const chatMsg = {
              id: generateRandomId(),
              senderName: player.name,
              senderColor: player.color,
              message: data.message,
              timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString()
            };
            broadcastToRoomChat(session.roomId, chatMsg);
          }
          break;
        }
        // 12. Fun Emote signals
        case "emote": {
          if (!session) return;
          for (const [metaWs, meta] of sessions.entries()) {
            if (meta.roomId === session.roomId && metaWs.readyState === import_ws.WebSocket.OPEN) {
              metaWs.send(JSON.stringify({
                type: "broadcast_emote",
                playerId: session.playerId,
                emoji: data.emoji
              }));
            }
          }
          break;
        }
        // 13. Audio voice transmission (spatial proximity)
        case "audio_stream": {
          if (!session) return;
          const { audioData, playersNearby } = data;
          for (const [metaWs, meta] of sessions.entries()) {
            if (meta.roomId === session.roomId && meta.playerId !== session.playerId && playersNearby.includes(meta.playerId)) {
              if (metaWs.readyState === import_ws.WebSocket.OPEN) {
                metaWs.send(JSON.stringify({
                  type: "broadcast_audio",
                  senderId: session.playerId,
                  audioData
                }));
              }
            }
          }
          break;
        }
        // 14. Reset/Leave room
        case "leave": {
          if (!session) return;
          const room = rooms[session.roomId];
          if (room) {
            room.players = room.players.filter((p) => p.id !== session.playerId);
            if (room.players.length === 0) {
              delete rooms[session.roomId];
            } else {
              if (!room.players.some((p) => p.isHost)) {
                room.players[0].isHost = true;
              }
              broadcastRoomState(session.roomId);
            }
          }
          sessions.delete(ws);
          break;
        }
      }
    } catch (err) {
      console.error("Error processing socket message:", err);
    }
  });
  ws.on("close", () => {
    const session = sessions.get(ws);
    if (session) {
      const room = rooms[session.roomId];
      if (room) {
        const leavingPlayer = room.players.find((p) => p.id === session.playerId);
        if (leavingPlayer) {
          broadcastToRoomChat(session.roomId, {
            id: generateRandomId(),
            senderName: "SYSTEM",
            senderColor: "pink",
            message: `${leavingPlayer.name} disconnected from space.`,
            timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString(),
            isSystem: true
          });
        }
        room.players = room.players.filter((p) => p.id !== session.playerId);
        if (room.players.length === 0) {
          delete rooms[session.roomId];
        } else {
          const stillHasHost = room.players.some((p) => p.isHost);
          if (!stillHasHost && room.players.length > 0) {
            room.players[0].isHost = true;
          }
          calculateWinConditions(session.roomId);
          broadcastRoomState(session.roomId);
        }
      }
      sessions.delete(ws);
    }
  });
});
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", playersCount: sessions.size, roomsCount: Object.keys(rooms).length });
});
async function initServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await (0, import_vite.createServer)({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = import_path.default.join(process.cwd(), "dist");
    app.use(import_express.default.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(import_path.default.join(distPath, "index.html"));
    });
  }
  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server is running at http://localhost:${PORT}`);
  });
  server.on("upgrade", (request, socket, head) => {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit("connection", ws, request);
    });
  });
}
initServer().catch((err) => {
  console.error("Error starting server:", err);
});
//# sourceMappingURL=server.cjs.map
