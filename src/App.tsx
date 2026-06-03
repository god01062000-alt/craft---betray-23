import React, { useEffect, useRef, useState } from 'react';
import { GameRoom, Player, PlayerColor, GameMode, COSMETIC_HATS, ClientMessage, ServerMessage, DirectMessage } from './types';
import VoxelCanvas, { playSynthSound } from './components/VoxelCanvas';
import Menu from './components/Menu';
import MeetingRoom from './components/MeetingRoom';
import { Shield, Sparkles, Volume2, AlertTriangle, Play, HelpCircle, Trophy, RefreshCw, Star, X, Settings } from 'lucide-react';
import SettingsMenu from './components/SettingsMenu';
import { SettingsManager } from './lib/SettingsManager';

export default function App() {
  const [roomId, setRoomId] = useState<string | null>(null);
  const [localPlayerId, setLocalPlayerId] = useState<string>('');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [roomState, setRoomState] = useState<GameRoom | null>(null);
  const [assignedRole, setAssignedRole] = useState<'crew' | 'betrayer' | null>(null);
  const [chatMessages, setChatMessages] = useState<DirectMessage[]>([]);
  const [isMuted, setIsMuted] = useState(true);
  const [isConnecting, setIsConnecting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  // Random alert event states
  const [activeAlert, setActiveAlert] = useState<{ title: string; desc: string; type: string } | null>(null);

  const socketRef = useRef<WebSocket | null>(null);

  // Setup Dynamic WebSocket URL working across sandbox preview, dev environments and shared deployments
  useEffect(() => {
    return () => {
      if (socketRef.current) socketRef.current.close();
    };
  }, []);

  const handleJoinOrCreateRoom = (selectedRoomId: string, name: string, color: PlayerColor, hat: string) => {
    setIsConnecting(true);
    setErrorText(null);

    const currentSettings = SettingsManager.getSettings();
    const wsHost = currentSettings.serverUrlOverride || window.location.host;
    
    let protocol = 'ws:';
    if (window.location.protocol === 'https:' || wsHost.includes('.run.app') || wsHost.includes('.sh') || wsHost.replace('localhost', '').includes(':') === false) {
      // Secure sockets for cloud hosted sandboxes or shared deployments
      protocol = 'wss:';
    }
    if (wsHost.startsWith('localhost') || wsHost.startsWith('127.0.0.1')) {
      protocol = 'ws:';
    }
    
    const cleanHost = wsHost.replace(/^(https?:\/\/)?(wss?:\/\/)?/, '').trim();
    const socketUrl = `${protocol}//${cleanHost}`;

    const socket = new WebSocket(socketUrl);
    socketRef.current = socket;

    socket.onopen = () => {
      const msg: ClientMessage = {
        type: 'join',
        roomId: selectedRoomId,
        name,
        color,
        hat,
      };
      socket.send(JSON.stringify(msg));
    };

    socket.onmessage = (event) => {
      try {
        const data: ServerMessage = JSON.parse(event.data);
        switch (data.type) {
          case 'room_state': {
            setRoomState(data.room);
            setRoomId(data.room.roomId);
            // Save local player assigned ID securely
            const local = data.room.players.find((p) => p.name === name || (p.isHost && !localPlayerId));
            if (local && !localPlayerId) {
              setLocalPlayerId(local.id);
            }
            setIsConnecting(false);
            break;
          }
          case 'player_assigned_role': {
            setAssignedRole(data.role);
            if (data.role === 'betrayer') {
              playSynthSound('bell');
            }
            break;
          }
          case 'broadcast_chat': {
            setChatMessages((prev) => [...prev, data.chat]);
            // Play a sound matching chat
            if (data.chat.isSystem) {
              playSynthSound('beep');
            } else {
              playSynthSound('waddle');
            }
            break;
          }
          case 'broadcast_emote': {
            // Emote bubble handled graphically or in logging
            setChatMessages((prev) => [
              ...prev,
              {
                id: Math.random().toString(),
                senderName: 'SYSTEM',
                senderColor: 'pink',
                message: `📢 Astronaut emoted heavy "${data.emoji}" facial expressions in Sector-9!`,
                timestamp: new Date().toLocaleTimeString(),
                isSystem: true,
              },
            ]);
            break;
          }
          case 'error': {
            setErrorText(data.message);
            setIsConnecting(false);
            break;
          }
        }
      } catch (err) {
        console.error('Error handling server payload:', err);
      }
    };

    socket.onerror = (err) => {
      console.error('WebSocket connection error:', err);
      setErrorText('Failed to establish real-time connection. Is server booted?');
      setIsConnecting(false);
    };

    socket.onclose = () => {
      setRoomId(null);
      setRoomState(null);
      setIsConnecting(false);
    };
  };

  const handleStartGame = (mode: GameMode) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'start_game', mode }));
    }
  };

  const handleSpawnBots = () => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'spawn_ai_bots' }));
    }
  };

  const handleMove = (x: number, y: number, z: number, rotY: number, isMoving: boolean) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'move', x, y, z, rotY, isMoving }));
    }
  };

  const handleInteractTask = (taskId: string, progress: number) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'task_progress', taskId, progress }));
    }
  };

  const handleRingBell = () => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'ring_bell' }));
    }
  };

  const handleReportDead = (deadPlayerId: string) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'report_dead', deadId: deadPlayerId }));
    }
  };

  const handleKill = (victimId: string) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'kill', targetId: victimId }));
    }
  };

  const handleSabotageResolve = () => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'sabotage_resolve' }));
    }
  };

  const handleSabotageTrigger = (type: string) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'sabotage', sabotageType: type }));
    }
  };

  const handleSendEmote = (emoji: string) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'emote', emoji }));
    }
  };

  const handleCastVote = (votedId: string) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'cast_vote', value: votedId }));
    }
  };

  const handleSendChatMessage = (message: string) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'chat', message }));
    }
  };

  // Capture Microphone and broadcast speech levels
  const handleToggleSpeak = async () => {
    try {
      if (isMuted) {
        // Request Microphone
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        // Release stream instantly (demo purposes or spatial simulated level transmission)
        setIsMuted(false);
        playSynthSound('bell');

        // Broadcast speech trigger to nearby players on socket
        if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
          socketRef.current.send(JSON.stringify({
            type: 'chat',
            message: '🎙️ *Activated proximity voice transmitter space mic!*',
          }));
        }
      } else {
        setIsMuted(true);
        playSynthSound('tink');
      }
    } catch (e) {
      console.error('Microphone frame permission error:', e);
      setErrorText('Microphone permission blocked. Please ensure frame permissions are accepted.');
    }
  };

  const resetToMainMenu = () => {
    if (socketRef.current) {
      socketRef.current.close();
    }
    setRoomId(null);
    setRoomState(null);
    setAssignedRole(null);
    setChatMessages([]);
  };

  // Trigger random, fun chaotic cosmic events to matches
  useEffect(() => {
    if (!roomState || roomState.state !== 'playing') {
      setActiveAlert(null);
      return;
    }

    const interval = setInterval(() => {
      if (Math.random() < 0.1) {
        const eventsList = [
          { type: 'meteor', title: '☄️ METEOR SHOWER DETECTED', desc: 'Voxel debris falling over deep mining shafts! Avoid high risks.' },
          { type: 'alien', title: '🛸 ALIEN BROADCAST INTERFERENCE', desc: 'Space transmissions scrambled! Speak carefully, everyone is sus.' },
          { type: 'eruption', title: '🌋 LAVA REFLUX BOILING', desc: 'Undersea thermal vents bursting! Temperature rising with funny bubbles.' },
          { type: 'solar', title: '☀️ SOLAR RADIATION CRISIS', desc: 'Reactor capacitors overload. Complete stabilization tasks faster.' },
        ];

        const selected = eventsList[Math.floor(Math.random() * eventsList.length)];
        setActiveAlert(selected);
        playSynthSound('bell');

        // autohide alert after 6 seconds
        setTimeout(() => {
          setActiveAlert(null);
        }, 6000);
      }
    }, 28000);

    return () => clearInterval(interval);
  }, [roomState]);

  const findLocalPlayer = () => roomState?.players.find((p) => p.id === localPlayerId);
  const localPlayer = findLocalPlayer();

  const isHost = localPlayer?.isHost || false;

  return (
    <div className="w-full h-screen flex flex-col md:flex-row bg-[#020617] text-slate-100 overflow-hidden font-sans">
      
      {/* General Settings Button (Only visible in Lobby Main Menu, placed absolute top-right) */}
      {!roomId && (
        <button
          onClick={() => setIsSettingsOpen(true)}
          className="absolute top-4 right-4 z-40 p-2.5 bg-slate-900 border border-slate-800 hover:bg-slate-805 text-slate-300 hover:text-white rounded-xl transition active:scale-95 shadow-xl flex items-center gap-1.5 text-xs font-bold cursor-pointer"
          title="Open settings"
        >
          <Settings className="w-4 h-4 animate-spin-slow" />
          <span className="hidden sm:inline">SETTINGS</span>
        </button>
      )}

      {/* Visual background styling grids */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#0f172a_1px,transparent_1px),linear-gradient(to_bottom,#0f172a_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] -z-1 opacity-25" />

      {/* Primary Game Center panel */}
      <div className="flex-1 relative flex flex-col h-full bg-[#030712] border-r border-slate-900">
        
        {/* Main gameplay view controller (Canvas vs Menu vs Meetings) */}
        {!roomId ? (
          <Menu
            onJoinRoom={handleJoinOrCreateRoom}
            onStartGame={handleStartGame}
            onSpawnAIBots={handleSpawnBots}
            connectedPlayersCount={roomState?.players.length || 0}
            playersInLobby={roomState?.players || []}
            currentRoomId={roomId}
            isHost={isHost}
            localPlayerId={localPlayerId}
          />
        ) : (
          /* Match is Active layout */
          <div className="relative w-full h-full flex flex-col justify-end">
            
            {/* Voxel 3D Viewport Map */}
            {roomState && (
              <VoxelCanvas
                players={roomState.players}
                localPlayerId={localPlayerId}
                tasks={roomState.tasks}
                activeSabotage={roomState.activeSabotage}
                mode={roomState.mode}
                lavaLevel={roomState.lavaLevel}
                onMove={handleMove}
                onInteractTask={handleInteractTask}
                onRingBell={handleRingBell}
                onReportBody={handleReportDead}
                onKill={handleKill}
                onSabotageResolve={handleSabotageResolve}
                onSendEmote={handleSendEmote}
                onSpeakPress={handleToggleSpeak}
                isMuted={isMuted}
              />
            )}

            {/* In-Game Heads-Up Display overlays */}
            <div className="absolute top-4 inset-x-4 z-20 flex flex-col gap-3 pointer-events-none select-none">
              
              {/* Top Panel HUD: secret role disclosure */}
              <div className="flex items-center justify-between gap-4 pointer-events-auto bg-slate-950/80 border border-slate-800 p-3.5 rounded-2xl backdrop-blur-md shadow-lg">
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-md font-bold ${
                    assignedRole === 'betrayer' ? 'bg-rose-950 text-rose-400 border border-rose-500/30' : 'bg-emerald-950 text-emerald-400 border border-emerald-500/30'
                  }`}>
                    {assignedRole === 'betrayer' ? '😈' : '👷'}
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-slate-400 leading-none tracking-widest uppercase">Secret Designation</p>
                    <p className={`text-sm font-black tracking-tight ${assignedRole === 'betrayer' ? 'text-rose-500' : 'text-emerald-400'}`}>
                      {assignedRole === 'betrayer' ? 'SABOTEUR / BETRAYER' : 'HONEST SHIP CREW'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <p className="text-[10px] font-mono text-slate-500">LOBBY CODE: <span className="text-amber-400 font-bold select-text">{roomId}</span></p>
                  <button
                    onClick={() => setIsSettingsOpen(true)}
                    className="p-1 px-2.5 bg-slate-800 hover:bg-slate-700 active:scale-95 transition text-[10px] text-slate-300 font-bold rounded-lg border border-slate-700 pointer-events-auto flex items-center gap-1 cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5 animate-spin-slow" />
                    SETTINGS
                  </button>
                  <button
                    onClick={resetToMainMenu}
                    className="p-1 px-2.5 bg-slate-800 hover:bg-slate-700 active:scale-95 transition text-[10px] text-slate-300 font-bold rounded-lg border border-slate-700 pointer-events-auto uppercase"
                  >
                    QUIT
                  </button>
                </div>
              </div>

              {/* Stability status indicator progress bar */}
              <div className="w-full bg-slate-950/90 border border-slate-900 rounded-xl p-3 backdrop-blur-sm flex flex-col gap-1.5 shadow select-none">
                <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider">
                  <span className="text-indigo-400">Sector-9 Stability index</span>
                  <span className="text-indigo-400">{roomState?.stability || 0}%</span>
                </div>
                <div className="w-full bg-slate-900 border border-slate-800 h-2.5 rounded-full overflow-hidden flex shadow-inner">
                  <div
                    className="bg-gradient-to-r from-indigo-500 via-purple-500 to-emerald-500 transition-all duration-500 shadow-md h-full"
                    style={{ width: `${roomState?.stability || 0}%` }}
                  />
                </div>
                <span className="text-[9px] text-slate-500 font-mono">Completed tasks increases stability to 100% for an instant Crew win!</span>
              </div>

              {/* Special random event visual HUD cards */}
              {activeAlert && (
                <div className="bg-indigo-950/90 border-2 border-indigo-500 p-3.5 rounded-2xl flex items-center gap-3 backdrop-blur-md shadow-2xl animate-bounce pointer-events-auto max-w-md mx-auto self-center select-text">
                  <AlertTriangle className="w-6 h-6 text-indigo-400 animate-spin" />
                  <div>
                    <h4 className="text-xs font-black text-indigo-400 uppercase tracking-widest">{activeAlert.title}</h4>
                    <p className="text-[11px] text-slate-300 opacity-90 leading-tight mt-0.5">{activeAlert.desc}</p>
                  </div>
                </div>
              )}
            </div>

            {/* In-Game Betrayer Sabotage Controller interface */}
            {assignedRole === 'betrayer' && localPlayer?.state === 'alive' && roomState?.state === 'playing' && (
              <div className="absolute top-26 left-4 z-20 bg-slate-950/90 border border-red-500/20 p-3 rounded-2xl backdrop-blur shadow-2xl flex flex-col gap-2 max-w-[200px]">
                <p className="text-[9px] font-black tracking-widest text-red-400 uppercase leading-none mb-1">😈 SABOTAGE CONTROLS</p>
                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  <button
                    onClick={() => handleSabotageTrigger('lights')}
                    disabled={!!roomState.activeSabotage}
                    className="bg-red-950/40 hover:bg-red-900/60 active:scale-95 disabled:opacity-40 border border-red-800 text-red-200 p-1.5 font-bold rounded-lg cursor-pointer"
                  >
                    Lights
                  </button>
                  <button
                    onClick={() => handleSabotageTrigger('oxygen')}
                    disabled={!!roomState.activeSabotage}
                    className="bg-red-950/40 hover:bg-red-900/60 active:scale-95 disabled:opacity-40 border border-red-800 text-red-200 p-1.5 font-bold rounded-lg cursor-pointer"
                  >
                    Oxygen
                  </button>
                  <button
                    onClick={() => handleSabotageTrigger('reactor_meltdown')}
                    disabled={!!roomState.activeSabotage}
                    className="bg-red-950/40 hover:bg-red-900/60 active:scale-95 disabled:opacity-40 border border-red-800 text-red-300 p-1.5 font-black rounded-lg cursor-pointer col-span-2 text-center"
                  >
                    REACTOR CORE
                  </button>
                </div>
              </div>
            )}

            {/* Emergency Voting screen if meeting called */}
            {roomState?.state === 'meeting' && (
              <MeetingRoom
                room={roomState}
                localPlayerId={localPlayerId}
                onCastVote={handleCastVote}
                chatMessages={chatMessages}
                onSendChatMessage={handleSendChatMessage}
              />
            )}

            {/* Victory / Defeat Popup Overlay Screen */}
            {roomState?.state === 'ended' && (
              <div className="absolute inset-0 bg-slate-950/98 z-50 flex flex-col items-center justify-center p-6 backdrop-blur-md animate-scale-up select-text">
                <div className="inline-flex items-center gap-2 bg-amber-500/10 border border-amber-500/30 rounded-full px-4 py-1.5 text-xs font-black tracking-widest text-amber-400 uppercase mb-4 shadow">
                  <Trophy className="w-4 h-4 text-amber-500 animate-bounce" />
                  MATCH CONCLUDED
                </div>

                <h1 className="text-4xl md:text-6xl font-black tracking-tighter text-center uppercase filter drop-shadow">
                  {roomState.winner === 'betrayer' ? (
                    <span className="bg-gradient-to-r from-rose-500 to-red-600 bg-clip-text text-transparent">BETRAYERS TRIUMPH!</span>
                  ) : (
                    <span className="bg-gradient-to-r from-emerald-400 to-indigo-500 bg-clip-text text-transparent">CREW STABILIZED!</span>
                  )}
                </h1>

                <p className="text-xs md:text-sm text-slate-400 mt-2 text-center max-w-md border-b border-slate-800 pb-4 select-none">
                  {roomState.winner === 'betrayer'
                    ? "The space archipelago has collapsed. The Saboteurs successfully compromised and executed their tasks with voxel precision."
                    : "Task matrices completely calibrated! Voxel stability restored, and all sabotaging elements ejected into space."}
                </p>

                {/* Scorecards list */}
                <div className="w-full max-w-sm flex flex-col gap-2 mt-4 select-none max-h-48 overflow-y-auto">
                  <p className="text-[10px] uppercase font-bold text-slate-500 tracking-wider text-center">Connected Astronaut States:</p>
                  {roomState.players.map((p) => {
                    const hatOpt = COSMETIC_HATS.find((h) => h.id === p.hat);
                    return (
                      <div key={p.id} className="flex items-center justify-between p-2.5 bg-slate-900 border border-slate-850 rounded-xl text-xs">
                        <div className="flex items-center gap-2">
                          <span className="text-base">{hatOpt?.emoji || '🧑‍🚀'}</span>
                          <span className="font-bold text-slate-200">{p.name}</span>
                          <span className="text-[9px] text-slate-500 tracking-tight capitalize">({p.role})</span>
                        </div>
                        <span className={p.state === 'alive' ? 'text-emerald-400 font-bold' : 'text-slate-500 font-mono italic'}>
                          {p.state === 'alive' ? 'Survived' : 'Eliminated'}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-col sm:flex-row gap-3 mt-8">
                  <button
                    onClick={resetToMainMenu}
                    className="bg-indigo-600 hover:bg-indigo-500 active:scale-95 transition text-white font-black text-sm px-6 py-3.5 rounded-xl border-b-4 border-indigo-800 shadow"
                  >
                    RETURN TO MAIN MENU
                  </button>
                  {isHost && (
                    <button
                      onClick={() => handleStartGame(roomState.mode)}
                      className="bg-slate-800 hover:bg-slate-700 active:scale-95 transition text-slate-300 font-bold text-sm px-5 py-3.5 rounded-xl border border-slate-700"
                    >
                      PLAY AGAIN
                    </button>
                  )}
                </div>
              </div>
            )}
            
          </div>
        )}
      </div>

      {/* Right Column: Persistent Lobby chat log feed during standard games */}
      {roomId && roomState?.state === 'playing' && (
        <div className="w-full md:w-80 bg-slate-950 border-t md:border-t-0 border-slate-900 p-4 flex flex-col justify-between h-56 md:h-full gap-3 backdrop-blur select-none z-10">
          <div className="flex items-center justify-between border-b border-slate-900 pb-2">
            <h3 className="text-xs font-black text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-indigo-400" />
              LOBBY FEED TRANSMISSION
            </h3>
            <span className="text-[9px] font-mono text-slate-600">Proximity radius</span>
          </div>

          {/* Messages lists */}
          <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1 select-text">
            {chatMessages.map((m, idx) => (
              <div
                key={m.id || idx}
                className={`p-2.5 rounded-xl text-[11px] leading-relaxed border ${
                  m.isSystem
                    ? 'bg-indigo-950/20 border-indigo-950/20 text-indigo-400 font-mono text-[9px]'
                    : 'bg-slate-900/40 border-slate-900 text-slate-200'
                }`}
              >
                {!m.isSystem && (
                  <div className="font-black text-[9px] tracking-tight mb-0.5 flex items-center gap-1">
                    <span className={`w-1.5 h-1.5 rounded-full ${
                      m.color === 'red' ? 'bg-rose-500' :
                      m.color === 'blue' ? 'bg-blue-500' :
                      m.color === 'green' ? 'bg-emerald-500' :
                      m.color === 'yellow' ? 'bg-yellow-500' : 'bg-pink-500'
                    }`} />
                    <span className="text-slate-300 uppercase leading-none">{m.senderName}</span>
                  </div>
                )}
                <span className="normal-case">{m.message}</span>
              </div>
            ))}
          </div>

          {/* Quick Chat Buttons Overlay shortcuts */}
          <div className="border-t border-slate-900 pt-2 flex flex-col gap-1.5 pointer-events-auto">
            <p className="text-[8px] font-bold text-slate-600 uppercase tracking-widest leading-none">💬 Quick Messages Shortcuts</p>
            <div className="flex flex-wrap gap-1">
              {[
                { label: 'Green is sus', msg: 'Green is waddling super sus! 🤫' },
                { label: 'Reactor repaired', msg: 'Repaired the far Reactor block!' },
                { label: 'Mining mines', msg: 'Mining blue ore chunks now' },
                { label: 'Who died?', msg: 'Who was that dead astronaut? 😮' },
              ].map((b, idx) => (
                <button
                  key={idx}
                  onClick={() => {
                    playSynthSound('beep');
                    handleSendChatMessage(b.msg);
                  }}
                  className="bg-slate-900 hover:bg-slate-800 active:scale-95 transition px-2 py-1 rounded text-[10px] text-slate-400 border border-slate-800 text-left truncate max-w-full"
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Critical connection loading indicators */}
      {isConnecting && (
        <div className="absolute inset-0 bg-slate-950/95 z-50 flex flex-col items-center justify-center gap-3">
          <RefreshCw className="w-10 h-10 text-indigo-500 animate-spin" />
          <p className="text-xs font-mono font-bold text-slate-400 tracking-wider">BOARDING PREVIEW VECTOR DOCKET LOBBY...</p>
        </div>
      )}

      {/* Critical errors panels */}
      {errorText && (
        <div className="absolute top-4 inset-x-4 max-w-md mx-auto bg-rose-950/95 border-2 border-rose-500/50 p-4 rounded-2xl flex items-start gap-3 backdrop-blur shadow-2xl z-50 pointer-events-auto select-text">
          <X
            className="w-4 h-4 text-rose-400 hover:text-white cursor-pointer ml-auto order-last"
            onClick={() => setErrorText(null)}
          />
          <div className="flex-1">
            <p className="text-xs font-black text-rose-400 uppercase tracking-wide">⚠️ System Notice</p>
            <p className="text-[11px] text-slate-200 mt-0.5 leading-relaxed">{errorText}</p>
          </div>
        </div>
      )}

      {/* Settings Menu Modal */}
      {isSettingsOpen && (
        <SettingsMenu onClose={() => setIsSettingsOpen(false)} />
      )}
    </div>
  );
}
