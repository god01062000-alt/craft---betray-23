export type PlayerColor = 'red' | 'blue' | 'green' | 'yellow' | 'pink';
export type PlayerRole = 'crew' | 'betrayer';
export type PlayerState = 'alive' | 'dead' | 'ghost';
export type GameMode = 'classic' | 'hide_seek' | 'lava_escape';

export interface CosmeticOption {
  id: string;
  name: string;
  emoji: string;
}

export const COSMETIC_HATS: CosmeticOption[] = [
  { id: 'none', name: 'No Hat', emoji: '🧑‍🚀' },
  { id: 'viking', name: 'Viking Horns', emoji: '😈' },
  { id: 'propeller', name: 'Propeller Hat', emoji: '🛸' },
  { id: 'pirate', name: 'Pirate Hat', emoji: '🏴‍☠' },
  { id: 'crown', name: 'Golden Crown', emoji: '👑' },
  { id: 'halo', name: 'Angelic Halo', emoji: '😇' },
  { id: 'chef', name: 'Chef Hat', emoji: '👨‍🍳' },
];

export interface Player {
  id: string;
  name: string;
  color: PlayerColor;
  hat: string; // cosmetic hat ID
  x: number;
  y: number;
  z: number;
  rotY: number;
  isMoving: boolean;
  role: PlayerRole;
  state: PlayerState;
  isAI: boolean;
  score: number;
  isHost: boolean;
  completedTasks: string[];
  currentTaskProgress: Record<string, number>; // taskId -> percentage (0-100)
}

export interface Task {
  id: string;
  name: string;
  description: string;
  area: 'mines' | 'reactor' | 'biodome' | 'plaza' | 'bridges';
  progressNeeded: number; // e.g. 100
  icon: string;
}

export type SabotageType = 'lights' | 'oxygen' | 'reactor_meltdown' | 'bridge_break' | 'lava_leak';

export interface SabotageState {
  type: SabotageType;
  title: string;
  timeLeft: number; // seconds
  isActive: boolean;
}

export interface DirectMessage {
  id: string;
  senderName: string;
  senderColor: PlayerColor;
  message: string;
  timestamp: string;
  isSystem?: boolean;
}

export interface GameRoom {
  roomId: string;
  mode: GameMode;
  state: 'lobby' | 'playing' | 'meeting' | 'ended';
  players: Player[];
  stability: number; // 0 to 100 for crew win
  activeSabotage: SabotageState | null;
  tasks: Task[];
  meetingReason: string; // e.g. 'body_found' or 'bell_rung'
  meetingCaller: string; // playerId
  meetingTimer: number; // countdown
  votes: Record<string, string>; // voterId -> votedId ('skip' or playerId)
  winner: 'crew' | 'betrayer' | null;
  lavaLevel: number; // high water mark for hide & seek / lava escape
}

// WebSocket message protocols
export type ClientMessage =
  | { type: 'join'; roomId: string; name: string; color: PlayerColor; hat: string; isAI?: boolean }
  | { type: 'leave'; roomId: string }
  | { type: 'start_game'; mode: GameMode }
  | { type: 'move'; x: number; y: number; z: number; rotY: number; isMoving: boolean }
  | { type: 'task_progress'; taskId: string; progress: number } // add/update progress
  | { type: 'sabotage'; sabotageType: SabotageType }
  | { type: 'sabotage_resolve' }
  | { type: 'kill'; targetId: string }
  | { type: 'ring_bell' }
  | { type: 'report_dead'; deadId: string }
  | { type: 'cast_vote'; value: string } // playerId or 'skip'
  | { type: 'chat'; message: string }
  | { type: 'audio_stream'; audioData: string; playersNearby: string[] } // live audio voice transmission
  | { type: 'emote'; emoji: string }
  | { type: 'spawn_ai_bots' }; // spawn optional AI players to play

export type ServerMessage =
  | { type: 'room_state'; room: GameRoom }
  | { type: 'player_assigned_role'; role: PlayerRole }
  | { type: 'broadcast_chat'; chat: DirectMessage }
  | { type: 'broadcast_emote'; playerId: string; emoji: string }
  | { type: 'broadcast_audio'; senderId: string; audioData: string } // playing nearby spatial audio
  | { type: 'error'; message: string };
