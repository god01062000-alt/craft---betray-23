import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import { GoogleGenAI, Type } from '@google/genai';
import { GameRoom, Player, PlayerColor, PlayerRole, SabotageType, Task, DirectMessage, COSMETIC_HATS } from './src/types';

// Initialize Express
const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Google Gen AI
const geminiApiKey = process.env.GEMINI_API_KEY;
let ai: GoogleGenAI | null = null;
if (geminiApiKey) {
  ai = new GoogleGenAI({
    apiKey: geminiApiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// In-Memory Game Rooms State
const rooms: Record<string, GameRoom> = {};

// Active WebSocket Connections mapped: ws -> { playerId, roomId }
interface SessionMeta {
  playerId: string;
  roomId: string;
}
const sessions = new Map<WebSocket, SessionMeta>();

// Standard Tasks List
const STANDARD_TASKS: Task[] = [
  { id: 'task_mine', name: 'Mine Quantum Ore', description: 'Harvest 3 high-yield ore veins in the Deep Mines.', area: 'mines', progressNeeded: 3, icon: '⛏️' },
  { id: 'task_reactor', name: 'Repair Core Reactor', description: 'Calibrate the sub-space particle acceleration matrix.', area: 'reactor', progressNeeded: 100, icon: '⚡' },
  { id: 'task_generator', name: 'Refuel Lava Generator', description: 'Siphon ambient lava into thermal injection ports.', area: 'biodome', progressNeeded: 100, icon: '🔥' },
  { id: 'task_bridge', name: 'Synthesize Carbon Bridge', description: 'Construct a secure laser crossing over the Lava Pit.', area: 'bridges', progressNeeded: 100, icon: '🌉' },
  { id: 'task_oxygen', name: 'Oxygen Recalibration', description: 'Purge spatial contaminants from the hydroponic filter.', area: 'biodome', progressNeeded: 100, icon: '🥬' },
];

function generateRandomId(): string {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

function broadcastRoomState(roomId: string) {
  const room = rooms[roomId];
  if (!room) return;

  // Find all sockets connected to this room and send the state
  for (const [ws, meta] of sessions.entries()) {
    if (meta.roomId === roomId && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'room_state', room }));
    }
  }
}

function broadcastToRoomChat(roomId: string, message: DirectMessage) {
  for (const [ws, meta] of sessions.entries()) {
    if (meta.roomId === roomId && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'broadcast_chat', chat: message }));
    }
  }
}

// AI Bot generation logic using Gemini
async function runGeminiDebate(room: GameRoom, bot: Player): Promise<string> {
  if (!ai) {
    // Fallback if no API key is set
    const templateQuotes = [
      `I think it's very suspicious how someone was lurking around the Reactor just as the lights failed...`,
      `I was in the deep mines mining Quantum Ore, I can swear I am safe!`,
      `Let's skip the vote, we don't have enough evidence yet!`,
      `I suspect whoever called this meeting is trying to deflect blame!`,
      `Did anyone see where Pink was? Pink feels very quiet.`,
    ];
    return templateQuotes[Math.floor(Math.random() * templateQuotes.length)];
  }

  const alivePlayers = room.players.filter((p) => p.state === 'alive');
  const details = alivePlayers
    .map((p) => `- ${p.name} (Color: ${p.color}, Role: ${p.isAI ? 'AI Player' : 'Human Player'})`)
    .join('\n');

  const systemInstructions = `
    You are '${bot.name}', a cute blocky voxel astronaut player in the social deduction game "Craft & Betray" (inspired by Among Us and Minecraft).
    Your character color is ${bot.color}.
    Your secret role is ${bot.role === 'betrayer' ? 'the secret Saboteur/Betrayer (but you must lie and pretend to be Crew)' : 'an honest Crew Member'}.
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
      model: 'gemini-3.5-flash',
      contents: 'Tell the group what you think.',
      config: {
        systemInstruction: systemInstructions,
        temperature: 1.0,
      },
    });

    return response.text || "Skip, I didn't see anything.";
  } catch (err: any) {
    console.error('Gemini error generating debate:', err);
    return "Let's skip this for now.";
  }
}

// Handle AI behavior tick inside playing matches
function updateAIBots(roomId: string) {
  const room = rooms[roomId];
  if (!room || room.state !== 'playing') return;

  let stateChanged = false;
  const now = Date.now();

  room.players.forEach((player) => {
    if (!player.isAI || player.state !== 'alive') return;

    // Direct simple simulated movement towards zones on map
    const destinations = [
      { name: 'mines', x: -14, y: 0, z: -14 },
      { name: 'reactor', x: 14, y: 0, z: -14 },
      { name: 'biodome', x: 14, y: 0, z: 14 },
      { name: 'plaza', x: 0, y: 0, z: 0 },
      { name: 'bridges', x: -14, y: 0, z: 14 },
    ];

    // Pick temporary task or destination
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

    // Tasks check
    if (player.role === 'crew') {
      // Simulate task progression
      if (Math.random() < 0.1) {
        const randomTask = room.tasks[Math.floor(Math.random() * room.tasks.length)];
        if (!player.completedTasks.includes(randomTask.id)) {
          const currentProg = player.currentTaskProgress[randomTask.id] || 0;
          if (currentProg < 100) {
            const nextProg = Math.min(100, currentProg + 25);
            player.currentTaskProgress[randomTask.id] = nextProg;
            if (nextProg === 100) {
              player.completedTasks.push(randomTask.id);
              // Send funny update
              broadcastToRoomChat(roomId, {
                id: generateRandomId(),
                senderName: player.name,
                senderColor: player.color,
                message: `Completed task: ${randomTask.name}! 🚀`,
                timestamp: new Date().toLocaleTimeString(),
                isSystem: true,
              });
            }
            stateChanged = true;
          }
        }
      }
    } else {
      // AI Betrayer actions
      // Randomly trigger sabotage or place TNT
      if (Math.random() < 0.015 && !room.activeSabotage) {
        const sabotages: SabotageType[] = ['lights', 'oxygen', 'reactor_meltdown'];
        const type = sabotages[Math.floor(Math.random() * sabotages.length)];
        triggerSabotage(room, type);
        stateChanged = true;
      }

      // Randomly eliminate key players
      if (Math.random() < 0.01) {
        const rawCrew = room.players.filter((p) => p.role === 'crew' && p.state === 'alive');
        if (rawCrew.length > 0) {
          // Find close one, or just pick a random one
          const victim = rawCrew[Math.floor(Math.random() * rawCrew.length)];
          // Only kill if the betrayer is "near"
          victim.state = 'dead';
          victim.x = victim.x + (Math.random() - 0.5) * 2; // place body
          broadcastToRoomChat(roomId, {
            id: generateRandomId(),
            senderName: 'SYSTEM',
            senderColor: 'pink',
            message: `⚠️ Someone was found dead waddling near the island! Ring the Bell!`,
            timestamp: new Date().toLocaleTimeString(),
            isSystem: true,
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

function calculateWinConditions(roomId: string) {
  const room = rooms[roomId];
  if (!room || room.state !== 'playing') return;

  const alivePlayers = room.players.filter((p) => p.state === 'alive');
  const aliveCrew = alivePlayers.filter((p) => p.role === 'crew');
  const aliveBetrayers = alivePlayers.filter((p) => p.role === 'betrayer');

  // Betrayers eliminate crew equal to betrayers count
  if (aliveBetrayers.length >= aliveCrew.length) {
    room.state = 'ended';
    room.winner = 'betrayer';
    broadcastToRoomChat(roomId, {
      id: generateRandomId(),
      senderName: 'SYSTEM',
      senderColor: 'red',
      message: `🏆 THE BETRAYERS WIN! They successfully sabotaged and compromised the archipelago!`,
      timestamp: new Date().toLocaleTimeString(),
      isSystem: true,
    });
    return;
  }

  // Crew wins if all Betrayers eliminated
  if (aliveBetrayers.length === 0) {
    room.state = 'ended';
    room.winner = 'crew';
    broadcastToRoomChat(roomId, {
      id: generateRandomId(),
      senderName: 'SYSTEM',
      senderColor: 'blue',
      message: `🏆 THE CREW WINS! All Betrayers have been successfully ejected into space!`,
      timestamp: new Date().toLocaleTimeString(),
      isSystem: true,
    });
    return;
  }

  // Calculate task progress
  const totalPossibleCrewTasks = aliveCrew.length * room.tasks.length;
  if (totalPossibleCrewTasks > 0) {
    let completedCount = 0;
    aliveCrew.forEach((p) => {
      completedCount += p.completedTasks.length;
    });

    const completionRate = Math.round((completedCount / totalPossibleCrewTasks) * 100);
    room.stability = completionRate;

    if (completionRate >= 100) {
      room.state = 'ended';
      room.winner = 'crew';
      broadcastToRoomChat(roomId, {
        id: generateRandomId(),
        senderName: 'SYSTEM',
        senderColor: 'blue',
        message: `🏆 THE CREW WINS! All tasks are completed. The spatial archipelago is fully stabilized!`,
        timestamp: new Date().toLocaleTimeString(),
        isSystem: true,
      });
    }
  }
}

function triggerSabotage(room: GameRoom, type: SabotageType) {
  let title = 'Sabotage Occurred!';
  let time = 30;

  if (type === 'lights') {
    title = 'Blackout! Main electrical transformers offline.';
    time = 60;
  } else if (type === 'oxygen') {
    title = 'OXYGEN LEAK! Hydroponics air seal degraded.';
    time = 35;
  } else if (type === 'reactor_meltdown') {
    title = 'REACTOR MELTDOWN! Meltdown imminent.';
    time = 40;
  }

  room.activeSabotage = {
    type,
    title,
    timeLeft: time,
    isActive: true,
  };

  broadcastToRoomChat(room.roomId, {
    id: generateRandomId(),
    senderName: 'WARNING',
    senderColor: 'red',
    message: `🚨 SABOTAGE DETECTED: "${title}" Resolve it immediately!`,
    timestamp: new Date().toLocaleTimeString(),
    isSystem: true,
  });
}

// 1Hz Room updates loop
setInterval(() => {
  for (const roomId of Object.keys(rooms)) {
    const room = rooms[roomId];
    if (!room) continue;

    if (room.state === 'playing') {
      // 1. Update AI bots state
      updateAIBots(roomId);

      // 2. Decrement sabotage timer
      if (room.activeSabotage && room.activeSabotage.isActive) {
        room.activeSabotage.timeLeft -= 1;
        if (room.activeSabotage.timeLeft <= 0) {
          // Sabotage critical win for betrayer
          if (room.activeSabotage.type === 'oxygen' || room.activeSabotage.type === 'reactor_meltdown') {
            room.state = 'ended';
            room.winner = 'betrayer';
            room.activeSabotage.isActive = false;
            broadcastToRoomChat(roomId, {
              id: generateRandomId(),
              senderName: 'CRITICAL FAILURE',
              senderColor: 'red',
              message: `🚨 THE SABOTAGE COUNTDOWN EXPIRED! The reactor collapsed and atmosphere failed. Betrayers win!`,
              timestamp: new Date().toLocaleTimeString(),
              isSystem: true,
            });
          } else {
            // Other sabotages just reset
            room.activeSabotage = null;
          }
        }
      }

      // 3. For Hide & Seek & Lava Escape modes, rise the lava level
      if (room.mode === 'hide_seek' || room.mode === 'lava_escape') {
        room.lavaLevel += 0.08;
        // Kill players submerged under lava
        room.players.forEach((p) => {
          if (p.state === 'alive' && p.y < room.lavaLevel - 4) {
            p.state = 'ghost';
            broadcastToRoomChat(roomId, {
              id: generateRandomId(),
              senderName: p.name,
              senderColor: p.color,
              message: `🌋 dipped in the glowing lava and burned with funny squeaks!`,
              timestamp: new Date().toLocaleTimeString(),
              isSystem: true,
            });
          }
        });
        calculateWinConditions(roomId);
      }

      broadcastRoomState(roomId);
    } else if (room.state === 'meeting') {
      // Decrement meeting debate timer
      room.meetingTimer -= 1;

      // Handle AI debates during meetings
      if (room.meetingTimer === 45 || room.meetingTimer === 30 || room.meetingTimer === 15) {
        const aliveAIBots = room.players.filter((p) => p.isAI && p.state === 'alive');
        if (aliveAIBots.length > 0) {
          const selectedBot = aliveAIBots[Math.floor(Math.random() * aliveAIBots.length)];
          runGeminiDebate(room, selectedBot).then((debateText) => {
            // Log & broadcast
            const chatMessage: DirectMessage = {
              id: generateRandomId(),
              senderName: selectedBot.name,
              senderColor: selectedBot.color,
              message: debateText,
              timestamp: new Date().toLocaleTimeString(),
            };
            broadcastToRoomChat(roomId, chatMessage);

            // Also cast simulated vote for the bot right after it comments
            const aliveNormal = room.players.filter((p) => p.state === 'alive');
            if (aliveNormal.length > 0 && !room.votes[selectedBot.id]) {
              const randVote = Math.random();
              if (randVote < 0.25) {
                room.votes[selectedBot.id] = 'skip';
              } else {
                const choices = aliveNormal.filter((p) => p.id !== selectedBot.id);
                if (choices.length > 0) {
                  room.votes[selectedBot.id] = choices[Math.floor(Math.random() * choices.length)].id;
                } else {
                  room.votes[selectedBot.id] = 'skip';
                }
              }
            }
            broadcastRoomState(roomId);
          });
        }
      }

      if (room.meetingTimer <= 0) {
        // Force voting finish
        finishVoting(room);
      } else {
        // Auto end meeting if all alive players voted
        const aliveCount = room.players.filter((p) => p.state === 'alive').length;
        const votedCount = Object.keys(room.votes).length;
        if (votedCount >= aliveCount) {
          finishVoting(room);
        } else {
          broadcastRoomState(roomId);
        }
      }
    }
  }
}, 1000);

function finishVoting(room: GameRoom) {
  const voters = room.players.filter((p) => p.state === 'alive');
  const voteTallies: Record<string, number> = {};
  let skipCount = 0;

  // Compile votes
  voters.forEach((p) => {
    const vote = room.votes[p.id];
    if (vote === 'skip' || !vote) {
      skipCount++;
    } else {
      voteTallies[vote] = (voteTallies[vote] || 0) + 1;
    }
  });

  // Find max votes
  let maxVotes = 0;
  let targetId = '';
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

  let ejectionMessage = '';
  if (tie || skipCount >= maxVotes || maxVotes === 0) {
    ejectionMessage = `No one was ejected. The voting ended in a skip or a tie! 🧑‍🚀`;
  } else {
    const ejectedPlayer = room.players.find((p) => p.id === targetId);
    if (ejectedPlayer) {
      ejectedPlayer.state = 'ghost';
      ejectedPlayer.x = 0; // reset
      ejectedPlayer.y = -100; // fall in space/lava
      ejectionMessage = `${ejectedPlayer.name} was ejected into the void! 🌋 (Role was: ${ejectedPlayer.role.toUpperCase()})`;
    }
  }

  // Reset lobby states
  room.state = 'playing';
  room.votes = {};
  room.meetingTimer = 0;

  broadcastToRoomChat(room.roomId, {
    id: generateRandomId(),
    senderName: 'VOTING COMPLETED',
    senderColor: 'pink',
    message: ejectionMessage,
    timestamp: new Date().toLocaleTimeString(),
    isSystem: true,
  });

  // teleport players back to local stations
  room.players.forEach((p) => {
    p.isMoving = false;
  });

  calculateWinConditions(room.roomId);
  broadcastRoomState(room.roomId);
}

// Setup WebSocket Server
const wss = new WebSocketServer({ noServer: true });

wss.on('connection', (ws) => {
  ws.on('message', (rawData) => {
    try {
      const data = JSON.parse(rawData.toString());
      const session = sessions.get(ws);

      switch (data.type) {
        // 1. Join room
        case 'join': {
          const { roomId: reqRoomId, name, color, hat } = data;
          let rId = reqRoomId ? reqRoomId.trim().toUpperCase() : 'CB_' + generateRandomId();
          if (!rId) {
            rId = 'CB_' + generateRandomId();
          }

          if (!rooms[rId]) {
            // Create New Room
            rooms[rId] = {
              roomId: rId,
              mode: 'classic',
              state: 'lobby',
              players: [],
              stability: 0,
              activeSabotage: null,
              tasks: STANDARD_TASKS,
              meetingReason: '',
              meetingCaller: '',
              meetingTimer: 0,
              votes: {},
              winner: null,
              lavaLevel: 0,
            };
          }

          const room = rooms[rId];

          // Check if color is taken, if so give another
          const takenColors = room.players.map((p) => p.color);
          const availableColors: PlayerColor[] = ['red', 'blue', 'green', 'yellow', 'pink'];
          let finalColor: PlayerColor = color;
          if (takenColors.includes(color)) {
            const extra = availableColors.find((c) => !takenColors.includes(c));
            if (extra) finalColor = extra;
          }

          const playerId = generateRandomId();

          const newPlayer: Player = {
            id: playerId,
            name: name || `Astronaut #${Math.floor(100 + Math.random() * 900)}`,
            color: finalColor,
            hat: hat || 'none',
            x: (Math.random() - 0.5) * 4,
            y: 0,
            z: (Math.random() - 0.5) * 4,
            rotY: 0,
            isMoving: false,
            role: 'crew', // starts as crew
            state: 'alive',
            isAI: false,
            score: 0,
            isHost: room.players.length === 0,
            completedTasks: [],
            currentTaskProgress: {},
          };

          room.players.push(newPlayer);
          sessions.set(ws, { playerId, roomId: rId });

          // Send assigned role info
          ws.send(JSON.stringify({ type: 'player_assigned_role', role: 'crew' }));

          broadcastToRoomChat(rId, {
            id: generateRandomId(),
            senderName: 'SYSTEM',
            senderColor: finalColor,
            message: `${newPlayer.name} waddled into the ship lobby! 🧑‍🚀`,
            timestamp: new Date().toLocaleTimeString(),
            isSystem: true,
          });

          broadcastRoomState(rId);
          break;
        }

        // 2. Spawn AI bots
        case 'spawn_ai_bots': {
          if (!session) return;
          const room = rooms[session.roomId];
          if (!room || room.state !== 'lobby') return;

          const names = ['Captain Blocky', 'Miner Joe', 'Astro Sus', 'Sir Waddle', 'Voxel Chef', 'Space Queen'];
          const colors: PlayerColor[] = ['red', 'blue', 'green', 'yellow', 'pink'];

          names.forEach((aiName) => {
            const takenColors = room.players.map((p) => p.color);
            const freeColor = colors.find((c) => !takenColors.includes(c)) || 'pink';

            if (room.players.length < 10) {
              const botPlayer: Player = {
                id: 'AI_' + generateRandomId(),
                name: aiName,
                color: freeColor,
                hat: COSMETIC_HATS[Math.floor(Math.random() * COSMETIC_HATS.length)].id,
                x: (Math.random() - 0.5) * 6,
                y: 0,
                z: (Math.random() - 0.5) * 6,
                rotY: Math.random() * Math.PI * 2,
                isMoving: false,
                role: 'crew',
                state: 'alive',
                isAI: true,
                score: 0,
                isHost: false,
                completedTasks: [],
                currentTaskProgress: {},
              };
              room.players.push(botPlayer);
            }
          });

          broadcastToRoomChat(session.roomId, {
            id: generateRandomId(),
            senderName: 'SYSTEM',
            senderColor: 'pink',
            message: `🤖 Voxel AI dummy bots added to the lobby!`,
            timestamp: new Date().toLocaleTimeString(),
            isSystem: true,
          });

          broadcastRoomState(session.roomId);
          break;
        }

        // 3. Start Game
        case 'start_game': {
          if (!session) return;
          const { mode } = data;
          const room = rooms[session.roomId];
          if (!room || room.state !== 'lobby') return;

          // Assign roles: 1 or 2 Betrayers
          const betrayerCount = room.players.length >= 6 ? 2 : 1;
          const shuffled = [...room.players].sort(() => Math.random() - 0.5);

          room.players.forEach((p) => {
            p.state = 'alive';
            p.completedTasks = [];
            p.currentTaskProgress = {};
            p.x = (Math.random() - 0.5) * 4;
            p.y = 0;
            p.z = (Math.random() - 0.5) * 4;
          });

          for (let i = 0; i < betrayerCount; i++) {
            const selected = room.players.find((p) => p.id === shuffled[i].id);
            if (selected) {
              selected.role = 'betrayer';
            }
          }

          room.state = 'playing';
          room.mode = mode || 'classic';
          room.winner = null;
          room.stability = 0;
          room.activeSabotage = null;
          room.lavaLevel = room.mode === 'hide_seek' || room.mode === 'lava_escape' ? -5 : 0;

          // Broadcast individual role assignment to sockets
          for (const [metaWs, meta] of sessions.entries()) {
            if (meta.roomId === session.roomId && metaWs.readyState === WebSocket.OPEN) {
              const personal = room.players.find((p) => p.id === meta.playerId);
              if (personal) {
                metaWs.send(JSON.stringify({ type: 'player_assigned_role', role: personal.role }));
              }
            }
          }

          broadcastToRoomChat(session.roomId, {
            id: generateRandomId(),
            senderName: 'GAME START',
            senderColor: 'pink',
            message: `🎮 The match has started! Mode: ${room.mode.toUpperCase()}. Find the Betrayer!`,
            timestamp: new Date().toLocaleTimeString(),
            isSystem: true,
          });

          broadcastRoomState(session.roomId);
          break;
        }

        // 4. Player Movement synchronization
        case 'move': {
          if (!session) return;
          const room = rooms[session.roomId];
          if (!room || room.state !== 'playing') return;

          const player = room.players.find((p) => p.id === session.playerId);
          if (player && player.state === 'alive') {
            player.x = data.x;
            player.y = data.y;
            player.z = data.z;
            player.rotY = data.rotY;
            player.isMoving = data.isMoving;

            // Broadcast movement delta fast to other room sockets and avoid infinite loops
            for (const [metaWs, meta] of sessions.entries()) {
              if (meta.roomId === session.roomId && meta.playerId !== session.playerId && metaWs.readyState === WebSocket.OPEN) {
                // Send specific movement command
                metaWs.send(JSON.stringify({
                  type: 'room_state',
                  room: {
                    ...room,
                    players: room.players // minimal update
                  }
                }));
              }
            }
          }
          break;
        }

        // 5. Task completion progress
        case 'task_progress': {
          if (!session) return;
          const { taskId, progress } = data;
          const room = rooms[session.roomId];
          if (!room || room.state !== 'playing') return;

          const player = room.players.find((p) => p.id === session.playerId);
          if (player && player.state === 'alive') {
            player.currentTaskProgress[taskId] = progress;
            if (progress >= 100 && !player.completedTasks.includes(taskId)) {
              player.completedTasks.push(taskId);

              broadcastToRoomChat(session.roomId, {
                id: generateRandomId(),
                senderName: player.name,
                senderColor: player.color,
                message: `Completed task: ${STANDARD_TASKS.find((t) => t.id === taskId)?.name || taskId}! 🛠️`,
                timestamp: new Date().toLocaleTimeString(),
                isSystem: true,
              });
            }

            calculateWinConditions(session.roomId);
            broadcastRoomState(session.roomId);
          }
          break;
        }

        // 6. Ssabotages triggers
        case 'sabotage': {
          if (!session) return;
          const { sabotageType } = data;
          const room = rooms[session.roomId];
          if (!room || room.state !== 'playing' || room.activeSabotage) return;

          // Verify sender is Betrayer
          const player = room.players.find((p) => p.id === session.playerId);
          if (player && player.role === 'betrayer' && player.state === 'alive') {
            triggerSabotage(room, sabotageType);
            broadcastRoomState(session.roomId);
          }
          break;
        }

        // 7. Resolve current Sabotage
        case 'sabotage_resolve': {
          if (!session) return;
          const room = rooms[session.roomId];
          if (!room || !room.activeSabotage) return;

          room.activeSabotage = null;

          const player = room.players.find((p) => p.id === session.playerId);
          broadcastToRoomChat(session.roomId, {
            id: generateRandomId(),
            senderName: player?.name || 'Crew Member',
            senderColor: player?.color || 'blue',
            message: `✅ Sabotage systems fully repaired! Emergency offline.`,
            timestamp: new Date().toLocaleTimeString(),
            isSystem: true,
          });

          broadcastRoomState(session.roomId);
          break;
        }

        // 8. Kill target
        case 'kill': {
          if (!session) return;
          const { targetId } = data;
          const room = rooms[session.roomId];
          if (!room || room.state !== 'playing') return;

          const killer = room.players.find((p) => p.id === session.playerId);
          const victim = room.players.find((p) => p.id === targetId);

          if (killer && killer.role === 'betrayer' && killer.state === 'alive' && victim && victim.state === 'alive') {
            victim.state = 'dead';
            victim.isMoving = false;

            broadcastToRoomChat(session.roomId, {
              id: generateRandomId(),
              senderName: 'SYSTEM',
              senderColor: 'red',
              message: `💀 A crew member was tragically sliced into voxel fragments! Find the body!`,
              timestamp: new Date().toLocaleTimeString(),
              isSystem: true,
            });

            calculateWinConditions(session.roomId);
            broadcastRoomState(session.roomId);
          }
          break;
        }

        // 9. Emergency Meetings bell or report dead body
        case 'ring_bell':
        case 'report_dead': {
          if (!session) return;
          const room = rooms[session.roomId];
          if (!room || room.state !== 'playing') return;

          const caller = room.players.find((p) => p.id === session.playerId);
          if (!caller || caller.state !== 'alive') return;

          room.state = 'meeting';
          room.meetingCaller = session.playerId;
          room.meetingReason = data.type === 'ring_bell' ? 'The Emergency Bell was rung in the Plaza! 🔔' : `A dead body was reported by ${caller.name}! 🏮`;
          room.meetingTimer = 60; // 60 seconds voting countdown
          room.votes = {};

          // Reposition all alive players to the center meeting table
          room.players.forEach((p) => {
            p.x = (Math.random() - 0.5) * 3;
            p.z = (Math.random() - 0.5) * 3;
            p.y = 0;
            p.isMoving = false;
          });

          broadcastToRoomChat(session.roomId, {
            id: generateRandomId(),
            senderName: 'EMERGENCY MEETING',
            senderColor: caller.color,
            message: `📢 EMERGENY CONVENED! ${room.meetingReason}. Discuss and Cast Your Votes!`,
            timestamp: new Date().toLocaleTimeString(),
            isSystem: true,
          });

          broadcastRoomState(session.roomId);
          break;
        }

        // 10. Cast meeting vote
        case 'cast_vote': {
          if (!session) return;
          const { value } = data;
          const room = rooms[session.roomId];
          if (!room || room.state !== 'meeting') return;

          // Double check voter is alive
          const voter = room.players.find((p) => p.id === session.playerId);
          if (voter && voter.state === 'alive') {
            room.votes[session.playerId] = value; // playerId or 'skip'

            broadcastToRoomChat(session.roomId, {
              id: generateRandomId(),
              senderName: voter.name,
              senderColor: voter.color,
              message: `voted! 🗳️`,
              timestamp: new Date().toLocaleTimeString(),
              isSystem: true,
            });

            broadcastRoomState(session.roomId);
          }
          break;
        }

        // 11. Chat communication
        case 'chat': {
          if (!session) return;
          const room = rooms[session.roomId];
          if (!room) return;

          const player = room.players.find((p) => p.id === session.playerId);
          if (player) {
            const chatMsg: DirectMessage = {
              id: generateRandomId(),
              senderName: player.name,
              senderColor: player.color,
              message: data.message,
              timestamp: new Date().toLocaleTimeString(),
            };
            broadcastToRoomChat(session.roomId, chatMsg);
          }
          break;
        }

        // 12. Fun Emote signals
        case 'emote': {
          if (!session) return;
          for (const [metaWs, meta] of sessions.entries()) {
            if (meta.roomId === session.roomId && metaWs.readyState === WebSocket.OPEN) {
              metaWs.send(JSON.stringify({
                type: 'broadcast_emote',
                playerId: session.playerId,
                emoji: data.emoji,
              }));
            }
          }
          break;
        }

        // 13. Audio voice transmission (spatial proximity)
        case 'audio_stream': {
          if (!session) return;
          const { audioData, playersNearby } = data;

          // Forward the audio binary only to players nearby
          for (const [metaWs, meta] of sessions.entries()) {
            if (meta.roomId === session.roomId && meta.playerId !== session.playerId && playersNearby.includes(meta.playerId)) {
              if (metaWs.readyState === WebSocket.OPEN) {
                metaWs.send(JSON.stringify({
                  type: 'broadcast_audio',
                  senderId: session.playerId,
                  audioData,
                }));
              }
            }
          }
          break;
        }

        // 14. Reset/Leave room
        case 'leave': {
          if (!session) return;
          const room = rooms[session.roomId];
          if (room) {
            room.players = room.players.filter((p) => p.id !== session.playerId);
            if (room.players.length === 0) {
              delete rooms[session.roomId];
            } else {
              // Appoint a new host if needed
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
      console.error('Error processing socket message:', err);
    }
  });

  ws.on('close', () => {
    const session = sessions.get(ws);
    if (session) {
      const room = rooms[session.roomId];
      if (room) {
        const leavingPlayer = room.players.find((p) => p.id === session.playerId);
        if (leavingPlayer) {
          broadcastToRoomChat(session.roomId, {
            id: generateRandomId(),
            senderName: 'SYSTEM',
            senderColor: 'pink',
            message: `${leavingPlayer.name} disconnected from space.`,
            timestamp: new Date().toLocaleTimeString(),
            isSystem: true,
          });
        }

        // Remove from room
        room.players = room.players.filter((p) => p.id !== session.playerId);
        if (room.players.length === 0) {
          delete rooms[session.roomId];
        } else {
          // Check hosts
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

// Serve API check routes
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', playersCount: sessions.size, roomsCount: Object.keys(rooms).length });
});

// Configure Vite or Static server
async function initServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server is running at http://localhost:${PORT}`);
  });

  // Handle upgraded websockets
  server.on('upgrade', (request, socket, head) => {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });
}

initServer().catch((err) => {
  console.error('Error starting server:', err);
});
