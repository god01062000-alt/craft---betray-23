import React, { useState } from 'react';
import { Player, GameRoom, PlayerColor, COSMETIC_HATS } from '../types';
import { AlertCircle, Clock, CheckCircle2, Volume2, ShieldAlert } from 'lucide-react';
import { playSynthSound } from './VoxelCanvas';

interface MeetingRoomProps {
  room: GameRoom;
  localPlayerId: string;
  onCastVote: (votedId: string) => void;
  chatMessages: { id: string; senderName: string; senderColor: PlayerColor; message: string; isSystem?: boolean }[];
  onSendChatMessage: (msg: string) => void;
}

export default function MeetingRoom({
  room,
  localPlayerId,
  onCastVote,
  chatMessages,
  onSendChatMessage,
}: MeetingRoomProps) {
  const [chatIn, setChatIn] = useState('');
  const localPlayer = room.players.find((p) => p.id === localPlayerId);
  const currentVote = room.votes[localPlayerId];

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatIn.trim()) return;
    playSynthSound('tink');
    onSendChatMessage(chatIn);
    setChatIn('');
  };

  const handleVote = (targetId: string) => {
    if (localPlayer?.state !== 'alive' || currentVote) return;
    playSynthSound('beep');
    onCastVote(targetId);
  };

  const colorsList: Record<PlayerColor, string> = {
    red: 'bg-rose-500 border-rose-400 text-rose-100',
    blue: 'bg-blue-500 border-blue-400 text-blue-100',
    green: 'bg-emerald-500 border-emerald-400 text-emerald-100',
    yellow: 'bg-yellow-500 border-yellow-400 text-yellow-950',
    pink: 'bg-pink-500 border-pink-400 text-pink-100',
  };

  return (
    <div className="absolute inset-0 bg-slate-950/95 z-50 flex flex-col md:flex-row p-4 md:p-6 gap-6 backdrop-blur-md overflow-hidden select-none animate-scale-up">
      {/* Starry dust backgrounds */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-950/20 via-slate-950 to-slate-950 -z-1" />

      {/* Left: Meeting Dashboard & Voting Grid */}
      <div className="flex-1 flex flex-col gap-4 overflow-y-auto max-h-full">
        {/* Banner header alerts */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-lg backdrop-blur">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-rose-600/10 border border-rose-500/30 flex items-center justify-center text-rose-400 animate-pulse">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-black tracking-tight text-rose-400 uppercase">
                EMERGENCY MEETING CONVENED!
              </h2>
              <p className="text-xs text-slate-300 leading-tight">
                {room.meetingReason}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-amber-400 font-mono font-black text-sm">
            <Clock className="w-4 h-4 text-amber-500 animate-spin" />
            VOTE TIMER: {room.meetingTimer}s
          </div>
        </div>

        {/* Info label */}
        <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
          👉 CAST YOUR BALLOT INDIVIDUALLY. DEAD CRITICAL GHOSTS ARE SILENT SPECTRALS.
        </div>

        {/* Players Grid list */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {room.players.map((p) => {
            const isLocal = p.id === localPlayerId;
            const hasVoted = !!room.votes[p.id];
            const isDead = p.state !== 'alive';
            const hatOpt = COSMETIC_HATS.find((h) => h.id === p.hat);

            return (
              <div
                key={p.id}
                className={`relative flex flex-col justify-between p-4 rounded-xl border transition ${
                  isDead ? 'bg-slate-950/40 border-slate-920 opacity-40' : 'bg-slate-900/60 border-slate-800'
                } ${isLocal ? 'ring-2 ring-indigo-500 shadow-md' : ''}`}
              >
                {/* Checkbox already voted */}
                {hasVoted && (
                  <div className="absolute top-3 right-3 text-emerald-400" title="Cast vote">
                    <CheckCircle2 className="w-5 h-5 fill-emerald-950" />
                  </div>
                )}

                <div className="flex items-center gap-3">
                  {/* Space Colored Suite Face Indicator */}
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-xl shadow-inner ${colorsList[p.color]}`}>
                    {hatOpt?.emoji || '🧑‍🚀'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-black text-xs text-slate-100 flex items-center gap-1">
                      <span className="truncate">{p.name}</span>
                      {isLocal && <span className="text-[9px] text-indigo-400 font-mono">(You)</span>}
                    </div>
                    {isDead ? (
                      <span className="bg-red-500/10 border border-red-500/20 text-red-400 font-mono font-bold px-1.5 py-0.5 rounded text-[8px] uppercase tracking-wider block mt-1 w-max">
                        ELIMINATED
                      </span>
                    ) : (
                      <span className="text-[9px] text-slate-500 block">
                        {p.isAI ? '🤖 AI Auton' : '🧑‍🚀 Human'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Vote interactions triggers */}
                {!isDead && localPlayer?.state === 'alive' && !currentVote && !isLocal && (
                  <button
                    onClick={() => handleVote(p.id)}
                    className="w-full bg-slate-800 hover:bg-rose-950 hover:text-rose-200 active:scale-95 transition text-[10px] font-bold py-1.5 rounded-lg border border-slate-700 hover:border-rose-800 mt-3 cursor-pointer"
                  >
                    VOTE SUSPECT
                  </button>
                )}

                {/* Display what target is voted if local decided */}
                {currentVote === p.id && (
                  <div className="mt-2.5 text-center text-[9px] font-mono bg-rose-950/40 border border-rose-900/50 text-rose-300 py-1 rounded-md">
                    🔴 YOUR TARGET VOTE
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Voting Skip option */}
        <div className="flex items-center justify-between bg-slate-900/40 border border-slate-800/80 p-4 rounded-xl mt-2 backdrop-blur">
          <div className="text-xs">
            <p className="font-bold text-slate-200">Skip Ejection</p>
            <p className="text-[10px] text-slate-500">Vote to end discussions without voting any astronaut into lava.</p>
          </div>
          {localPlayer?.state === 'alive' && !currentVote ? (
            <button
              onClick={() => handleVote('skip')}
              className="bg-slate-800 hover:bg-slate-700 active:scale-95 transition text-xs font-black px-5 py-2.5 rounded-xl border border-slate-700 shadow cursor-pointer text-slate-200"
            >
              SKIP VOTE
            </button>
          ) : currentVote === 'skip' ? (
            <span className="bg-amber-500/10 border border-amber-500/20 text-amber-400 font-bold px-3 py-1.5 rounded-lg text-xs font-mono">
              🗳️ SKIPPED
            </span>
          ) : (
            <span className="text-xs text-slate-500 italic font-mono pr-2">Cast complete</span>
          )}
        </div>
      </div>

      {/* Right: Board discussion text logs + Gemini statements */}
      <div className="w-full md:w-80 lg:w-96 bg-slate-900 border border-slate-800 rounded-3xl p-4 flex flex-col gap-3 shadow-2xl backdrop-blur max-h-full">
        <h3 className="text-sm font-black text-slate-300 tracking-tight uppercase flex items-center gap-1.5 border-b border-slate-800 pb-2">
          <Volume2 className="w-4 h-4 text-indigo-400" />
          BOARD DEBATE STREAM
        </h3>

        {/* Logs container */}
        <div className="flex-1 overflow-y-auto flex flex-col gap-2.5 pr-1 select-text">
          {chatMessages.length === 0 ? (
            <div className="text-center text-xs text-slate-500 italic my-auto font-mono">
              Lobby conversation is waiting to hear your statements... Speak or Type!
            </div>
          ) : (
            chatMessages.map((m, idx) => (
              <div
                key={m.id || idx}
                className={`text-xs p-2.5 rounded-xl capitalize leading-relaxed border ${
                  m.isSystem
                    ? 'bg-slate-950/60 border-slate-950 text-indigo-400 font-mono text-[10px]'
                    : 'bg-slate-950/30 border-slate-800 text-slate-200'
                }`}
              >
                {!m.isSystem && (
                  <div className="font-black text-[10px] tracking-tight mb-1 flex items-center gap-1">
                    <span className={`w-1.5 h-1.5 rounded-full ${
                      m.senderColor === 'red' ? 'bg-rose-500' :
                      m.senderColor === 'blue' ? 'bg-blue-500' :
                      m.senderColor === 'green' ? 'bg-emerald-500' :
                      m.senderColor === 'yellow' ? 'bg-yellow-500' : 'bg-pink-500'
                    }`} />
                    <span className="text-slate-300 uppercase leading-none">{m.senderName}</span>
                  </div>
                )}
                <span className="normal-case">{m.message}</span>
              </div>
            ))
          )}
        </div>

        {/* Input message form */}
        <form onSubmit={handleSendChat} className="flex gap-2 border-t border-slate-800 pt-3">
          <input
            type="text"
            value={chatIn}
            onChange={(e) => setChatIn(e.target.value)}
            disabled={localPlayer?.state !== 'alive'}
            placeholder={localPlayer?.state === 'alive' ? 'Type funny suspect argument...' : 'Eliminated spectrals are silent'}
            className="flex-1 bg-slate-950 border border-slate-800 rounded-xl py-2 px-3 text-xs focus:outline-none focus:border-indigo-500 transition shadow-inner"
          />
          <button
            type="submit"
            disabled={localPlayer?.state !== 'alive'}
            className="bg-indigo-600 hover:bg-indigo-500 active:scale-95 disabled:opacity-40 transition text-white font-bold text-xs px-4 py-2 rounded-xl"
          >
            SEND
          </button>
        </form>
      </div>
    </div>
  );
}
