import React, { useState } from 'react';
import { PlayerColor, GameMode, COSMETIC_HATS } from '../types';
import { Users, User, Gamepad2, Play, Cpu, Sparkles } from 'lucide-react';
import { playSynthSound } from './VoxelCanvas';

interface MenuProps {
  onJoinRoom: (roomId: string, name: string, color: PlayerColor, hat: string) => void;
  onStartGame: (mode: GameMode) => void;
  onSpawnAIBots: () => void;
  connectedPlayersCount: number;
  playersInLobby: { id: string; name: string; color: PlayerColor; hat: string; isAI: boolean; isHost: boolean }[];
  currentRoomId: string | null;
  isHost: boolean;
  localPlayerId: string;
}

export default function Menu({
  onJoinRoom,
  onStartGame,
  onSpawnAIBots,
  connectedPlayersCount,
  playersInLobby,
  currentRoomId,
  isHost,
  localPlayerId,
}: MenuProps) {
  const [name, setName] = useState('');
  const [selectedColor, setSelectedColor] = useState<PlayerColor>('red');
  const [selectedHat, setSelectedHat] = useState('none');
  const [roomCode, setRoomCode] = useState('');
  const [selectedMode, setSelectedMode] = useState<GameMode>('classic');

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    playSynthSound('tink');
    onJoinRoom(roomCode, name, selectedColor, selectedHat);
  };

  const handleStart = () => {
    playSynthSound('bell');
    onStartGame(selectedMode);
  };

  const handleSpawnBots = () => {
    playSynthSound('bell');
    onSpawnAIBots();
  };

  const colorsList: { id: PlayerColor; bg: string; name: string }[] = [
    { id: 'red', bg: 'bg-rose-500 border-rose-400', name: 'Cherry Red' },
    { id: 'blue', bg: 'bg-blue-500 border-blue-400', name: 'Cobalt Blue' },
    { id: 'green', bg: 'bg-emerald-500 border-emerald-400', name: 'Lime Green' },
    { id: 'yellow', bg: 'bg-yellow-500 border-yellow-400', name: 'Lemon Yellow' },
    { id: 'pink', bg: 'bg-pink-500 border-pink-400', name: 'Berry Pink' },
  ];

  const modesList: { id: GameMode; title: string; desc: string; icon: string }[] = [
    {
      id: 'classic',
      title: 'Classic Betrayal',
      desc: 'Complete all tasks to stabilize Sector-9, or identify and vote out the hidden Betrayers!',
      icon: '🕵️',
    },
    {
      id: 'hide_seek',
      title: 'Hide & Seek (Lava Tide)',
      desc: 'No voting! Run, jump, and hide as the lava floor rises, while avoiding the active seeking tagger!',
      icon: '🌋',
    },
    {
      id: 'lava_escape',
      title: 'Lava Escape Race',
      desc: 'A pure speed survival match. Islands are devoured by rising heat. Jump bridge to bridge to survive!',
      icon: '🔥',
    },
  ];

  return (
    <div className="relative min-h-screen bg-[#030712] text-slate-100 flex flex-col items-center justify-center p-4 overflow-y-auto">
      {/* Immersive background stars pattern */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-indigo-950/20 via-slate-950 to-[#030712] -z-1" />

      <div className="w-full max-w-4xl bg-slate-900/40 border border-slate-800 rounded-3xl p-6 md:p-8 shadow-2xl backdrop-blur-xl flex flex-col gap-8">
        
        {/* Game Title Display */}
        <div className="text-center animate-fade-in flex flex-col items-center">
          <div className="inline-flex items-center gap-2 bg-indigo-500/10 border border-indigo-500/30 rounded-full px-4.5 py-1.5 text-xs font-black tracking-widest text-indigo-400 uppercase mb-3 select-text shadow-inner">
            <Sparkles className="w-3.5 h-3.5 animate-spin" />
            Voxel Party Game
          </div>
          <h1 className="text-4xl md:text-6xl font-black tracking-tighter bg-gradient-to-r from-amber-400 via-rose-500 to-indigo-500 bg-clip-text text-transparent filter drop-shadow select-none">
            CRAFT & BETRAY
          </h1>
          <p className="text-sm md:text-base text-slate-400 font-medium tracking-wide mt-1 select-none">
            “A Game of Voxels and Deceit”
          </p>
        </div>

        {/* Step 1: Customize & Join */}
        {!currentRoomId ? (
          <form onSubmit={handleJoin} className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
            {/* Left: Astronaut Customizer */}
            <div className="flex flex-col gap-5 p-5 bg-slate-950/40 border border-slate-800/80 rounded-2xl">
              <h2 className="text-lg font-black tracking-tight text-slate-200 border-b border-slate-800 pb-2">
                🎨 ASTROVoxel CUSTOMIZER
              </h2>

              {/* Name Input */}
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Astronaut Tag</label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value.substring(0, 16))}
                    placeholder="Enter waddle tag..."
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl py-3 pl-10 pr-4 text-sm font-semibold focus:outline-none focus:border-indigo-500 transition shadow-inner"
                  />
                </div>
              </div>

              {/* Suit Color Selection */}
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Suit Color</label>
                <div className="flex flex-wrap gap-2.5">
                  {colorsList.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        playSynthSound('waddle');
                        setSelectedColor(c.id);
                      }}
                      className={`w-9 h-9 rounded-xl border-2 transition ${c.bg} ${
                        selectedColor === c.id ? 'ring-4 ring-indigo-500 scale-110 shadow-lg' : 'opacity-70 hover:opacity-100 active:scale-95'
                      }`}
                      title={c.name}
                    />
                  ))}
                </div>
              </div>

              {/* Hat Cosmetic Options */}
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Voxel Hat Accessory</label>
                <div className="grid grid-cols-4 gap-2">
                  {COSMETIC_HATS.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => {
                        playSynthSound('tink');
                        setSelectedHat(h.id);
                      }}
                      className={`flex flex-col items-center justify-center py-2.5 px-1.5 rounded-xl border transition ${
                        selectedHat === h.id
                          ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300 font-bold scale-102 font-mono shadow'
                          : 'bg-slate-900/50 border-slate-800 text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                      }`}
                    >
                      <span className="text-xl mb-1">{h.emoji}</span>
                      <span className="text-[9px] text-center font-bold truncate w-full">{h.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: Connect Room */}
            <div className="flex flex-col gap-6 p-5 bg-slate-950/40 border border-slate-800/80 rounded-2xl h-full justify-between">
              <div className="flex flex-col gap-4">
                <h2 className="text-lg font-black tracking-tight text-slate-200 border-b border-slate-800 pb-2">
                  🚀 ENTER PREVIEW LOBBY
                </h2>
                <div className="flex flex-col gap-2.5">
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Room Code (Optional)</label>
                  <input
                    type="text"
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                    placeholder="Create new / Join existing..."
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl py-3 px-4 text-sm font-mono tracking-widest font-black uppercase text-amber-400 focus:outline-none focus:border-indigo-500 transition text-center shadow-inner"
                  />
                  <p className="text-[10px] text-slate-400 leading-normal">
                    💡 **Multiplayer Tips**: Open this URL in multiple browser tabs or share it with guests. Connecting to the same Room Code links the sessions instantly!
                  </p>
                </div>
              </div>

              <button
                type="submit"
                className="w-full bg-indigo-600 hover:bg-indigo-500 active:scale-98 transition text-white font-black py-4 px-6 rounded-xl border-b-4 border-indigo-800 shadow-lg flex items-center justify-center gap-2 group text-sm md:text-base cursor-pointer mt-4"
              >
                <Play className="w-5 h-5 group-hover:translate-x-0.5 transition" />
                ENTER THE SHIP LOBBY
              </button>
            </div>
          </form>
        ) : (
          /* Step 2: In-Lobby match maker controls */
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
            {/* Left: Connected Crew lists */}
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                <h2 className="text-lg font-black tracking-tight text-slate-200 flex items-center gap-2">
                  <Users className="w-5 h-5 text-indigo-400" />
                  BOARDED CREW ({playersInLobby.length}/10)
                </h2>
                <span className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-bold px-2 py-0.5 rounded-full text-[10px] uppercase font-mono tracking-wide">
                  Lobby Room: {currentRoomId}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
                {playersInLobby.map((p) => {
                  const hatOpt = COSMETIC_HATS.find((h) => h.id === p.hat);
                  const isLocal = p.id === localPlayerId;

                  return (
                    <div
                      key={p.id}
                      className={`flex items-center gap-3 p-3 rounded-xl border ${
                        isLocal ? 'bg-slate-800/40 border-slate-700 shadow-md' : 'bg-slate-950/25 border-slate-900'
                      }`}
                    >
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-lg shadow-inner ${
                        p.color === 'red' ? 'bg-rose-500' :
                        p.color === 'blue' ? 'bg-blue-500' :
                        p.color === 'green' ? 'bg-emerald-500' :
                        p.color === 'yellow' ? 'bg-yellow-500' : 'bg-pink-500'
                      }`}>
                        {hatOpt?.emoji || '🧑‍🚀'}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-xs text-slate-200 truncate flex items-center gap-1">
                          {p.name}
                          {isLocal && <span className="text-[9px] text-indigo-400 font-black tracking-tight font-mono">(You)</span>}
                        </p>
                        <p className="text-[10px] text-slate-500 flex items-center gap-1 font-mono">
                          {p.isAI ? '🤖 Bot' : '🧑‍🚀 Human'}
                          {p.isHost && <span className="text-amber-500 font-black">★ HOST</span>}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Bot spawner button to instantly mock full matches */}
              {isHost && (
                <button
                  type="button"
                  onClick={handleSpawnBots}
                  className="w-full bg-slate-800 hover:bg-slate-700 active:scale-98 transition text-indigo-300 border border-indigo-500/20 font-bold py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 text-xs"
                >
                  <Cpu className="w-4 h-4" />
                  SPAWN VOXEL AI DUMMY BOTS (For Offline Play)
                </button>
              )}
            </div>

            {/* Right: Select Mode & launch match */}
            <div className="flex flex-col gap-4 p-5 bg-slate-950/40 border border-slate-800/80 rounded-2xl h-full justify-between">
              <div className="flex flex-col gap-3">
                <h2 className="text-md font-black tracking-tight text-slate-300">
                  ⚙️ CHOOSE SPACIAL MODE
                </h2>

                <div className="flex flex-col gap-2.5">
                  {modesList.map((modeMeta) => (
                    <button
                      key={modeMeta.id}
                      type="button"
                      disabled={!isHost}
                      onClick={() => {
                        playSynthSound('waddle');
                        setSelectedMode(modeMeta.id);
                      }}
                      className={`flex gap-3 text-left p-3.5 rounded-xl border transition ${
                        selectedMode === modeMeta.id
                          ? 'bg-indigo-600/10 border-indigo-500 shadow-inner'
                          : 'bg-slate-900/50 border-slate-900 hover:bg-slate-900'
                      } ${!isHost ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'}`}
                    >
                      <span className="text-2xl pt-0.5">{modeMeta.icon}</span>
                      <div className="flex-1 min-w-0">
                        <p className={`text-xs font-black tracking-tight ${selectedMode === modeMeta.id ? 'text-indigo-400' : 'text-slate-300'}`}>
                          {modeMeta.title}
                        </p>
                        <p className="text-[10px] text-slate-500 leading-tight mt-0.5">{modeMeta.desc}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {isHost ? (
                <div className="flex flex-col gap-2.5 mt-4">
                  <button
                    type="button"
                    onClick={handleStart}
                    disabled={playersInLobby.length < 1}
                    className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 active:scale-98 transition text-white font-black py-4 px-6 rounded-xl border-b-4 border-indigo-800 shadow-xl flex items-center justify-center gap-2 text-sm cursor-pointer"
                  >
                    <Gamepad2 className="w-5 h-5" />
                    START VOXEL MATCH
                  </button>
                  <p className="text-[9px] text-center text-slate-500 font-mono tracking-wide">
                    Only room host can start. Ready elements synced instantly!
                  </p>
                </div>
              ) : (
                <div className="mt-8 p-4 bg-slate-900 border border-slate-800 rounded-xl text-center">
                  <div className="w-2 h-2 rounded-full bg-indigo-500 animate-ping inline-block mb-1" />
                  <p className="text-xs font-bold text-slate-400">WAITING FOR HOST TO START THE GAME...</p>
                  <p className="text-[10px] text-slate-600 leading-normal mt-0.5">
                    Configure your cosmetics or discuss tactics in the side chat panel while waiting!
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
