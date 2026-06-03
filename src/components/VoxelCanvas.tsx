import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Player, Task, PlayerColor, COSMETIC_HATS } from '../types';
import { Play, Flame, Hammer, Zap, Bell, VolumeX, Volume2, Shield } from 'lucide-react';
import { SettingsManager } from '../lib/SettingsManager';
import MobileJoystick from './MobileJoystick';

interface VoxelCanvasProps {
  players: Player[];
  localPlayerId: string;
  tasks: Task[];
  activeSabotage: { type: string; title: string; timeLeft: number } | null;
  mode: 'classic' | 'hide_seek' | 'lava_escape';
  lavaLevel: number;
  onMove: (x: number, y: number, z: number, rotY: number, isMoving: boolean) => void;
  onInteractTask: (taskId: string, progress: number) => void;
  onRingBell: () => void;
  onReportBody: (deadPlayerId: string) => void;
  onKill: (victimId: string) => void;
  onSabotageResolve: () => void;
  onSendEmote: (emoji: string) => void;
  onSpeakPress: () => void;
  isMuted: boolean;
}

// Map Dimensions
const MAP_MIN = -28;
const MAP_MAX = 28;

// Sound Synthesis Helper using Web Audio API (routed through unified settings)
export const playSynthSound = (type: 'tink' | 'bell' | 'explosion' | 'beep' | 'waddle' | 'lava') => {
  SettingsManager.playSfx(type);
};

const COLOR_MAP: Record<PlayerColor, string> = {
  red: '#F43F5E',
  blue: '#3B82F6',
  green: '#10B981',
  yellow: '#EAB308',
  pink: '#EC4899',
};

export default function VoxelCanvas({
  players,
  localPlayerId,
  tasks,
  activeSabotage,
  mode,
  lavaLevel,
  onMove,
  onInteractTask,
  onRingBell,
  onReportBody,
  onKill,
  onSabotageResolve,
  onSendEmote,
  onSpeakPress,
  isMuted,
}: VoxelCanvasProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const localPlayer = players.find((p) => p.id === localPlayerId);

  // Keyboard controls state
  const keysPressed = useRef<Record<string, boolean>>({});

  // Mobile virtual joystick control state
  const joystickRef = useRef<HTMLDivElement>(null);
  const joystickActive = useRef(false);
  const joystickCenter = useRef({ x: 0, y: 0 });
  const joystickDelta = useRef({ x: 0, y: 0 });
  const jumpTriggered = useRef(false);
  const [showJoystick, setShowJoystick] = useState(false);

  // Proximity alerts references
  const [nearestTask, setNearestTask] = useState<string | null>(null);
  const [nearestDead, setNearestDead] = useState<string | null>(null);
  const [nearestCrew, setNearestCrew] = useState<string | null>(null);

  // ThreeJS runtime state refs
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.OrthographicCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const playerMeshesRef = useRef<Record<string, THREE.Group>>({});
  const blockMeshesRef = useRef<THREE.Mesh[]>([]);

  // Task nodes coordinates on 3D Map
  const TASK_LOCATIONS = useRef<Record<string, THREE.Vector3>>({
    task_mine: new THREE.Vector3(-14, 0.5, -14),
    task_reactor: new THREE.Vector3(14, 0.5, -14),
    task_generator: new THREE.Vector3(14, 0.5, 14),
    task_bridge: new THREE.Vector3(-14, 0.5, 14),
    task_oxygen: new THREE.Vector3(0, 0.5, 16),
  });

  const BELL_LOCATION = new THREE.Vector3(0, 0.8, -1);

  // Enable/Disable Mobile Controls visually
  useEffect(() => {
    const isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    if (isTouchDevice) {
      setShowJoystick(true);
    }
    const handleTouchStart = () => setShowJoystick(true);
    window.addEventListener('touchstart', handleTouchStart);
    return () => window.removeEventListener('touchstart', handleTouchStart);
  }, []);

  // Update proximity sensors
  useEffect(() => {
    if (!localPlayer || localPlayer.state === 'ghost') return;

    const interval = setInterval(() => {
      const plPos = new THREE.Vector3(localPlayer.x, localPlayer.y, localPlayer.z);

      // 1. Check nearest Task
      let minTaskDist = 4.0;
      let closestTask: string | null = null;
      for (const [taskId, pos] of Object.entries(TASK_LOCATIONS.current)) {
        // verify task is active for crew
        const isCompleted = localPlayer.completedTasks.includes(taskId);
        if (localPlayer.role === 'crew' && !isCompleted) {
          const posVec = pos as THREE.Vector3;
          const dist = plPos.distanceTo(posVec);
          if (dist < minTaskDist) {
            minTaskDist = dist;
            closestTask = taskId;
          }
        }
      }
      setNearestTask(closestTask);

      // 2. Check nearest Dead Body to Report
      let minDeadDist = 4.0;
      let closestDead: string | null = null;
      // 3. For Betrayer: check nearest Crew member to Kill
      let minKillDist = 3.5;
      let closestCrew: string | null = null;

      players.forEach((p) => {
        if (p.id === localPlayer.id) return;
        const oPos = new THREE.Vector3(p.x, p.y, p.z);
        const dist = plPos.distanceTo(oPos);

        if (p.state === 'dead') {
          if (dist < minDeadDist) {
            minDeadDist = dist;
            closestDead = p.id;
          }
        } else if (p.state === 'alive' && p.role === 'crew' && localPlayer.role === 'betrayer') {
          if (dist < minKillDist) {
            minKillDist = dist;
            closestCrew = p.id;
          }
        }
      });

      setNearestDead(closestDead);
      setNearestCrew(closestCrew);
    }, 150);

    return () => clearInterval(interval);
  }, [players, localPlayer]);

  // Synchronize graphicsMode level of detail dynamically!
  useEffect(() => {
    const unsubscribe = SettingsManager.subscribe((settings) => {
      if (!rendererRef.current || !sceneRef.current) return;
      const renderer = rendererRef.current;
      const hq = settings.graphicsMode === 'high';
      
      renderer.shadowMap.enabled = hq;
      renderer.setPixelRatio(hq ? Math.min(window.devicePixelRatio, 2) : 1);
      
      sceneRef.current.traverse((object) => {
        if (object instanceof THREE.DirectionalLight) {
          object.castShadow = hq;
        }
        if (object instanceof THREE.Mesh) {
          object.castShadow = hq;
          object.receiveShadow = hq;
        }
      });
      // trigger shadow update
      renderer.shadowMap.needsUpdate = true;
    });
    return unsubscribe;
  }, []);

  // Main Graphics Scene Initialization
  useEffect(() => {
    if (!mountRef.current) return;

    // 1. Setup Scene & Color Background
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#030712'); // Deep starry dark space
    scene.fog = new THREE.FogExp2('#030712', 0.015);
    sceneRef.current = scene;

    // 2. Setup Orthographic Isometric Camera
    const aspect = mountRef.current.clientWidth / mountRef.current.clientHeight;
    const d = 16;
    const camera = new THREE.OrthographicCamera(-d * aspect, d * aspect, d, -d, 1, 1000);
    camera.position.set(20, 20, 20); // 45 degree isometric angle
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;

    // 3. Setup Beautiful Lighting
    const ambientLight = new THREE.AmbientLight('#1E1B4B', 1.5); // Soft blue space fill
    scene.add(ambientLight);

    const initSettings = SettingsManager.getSettings();
    const isHighGraphics = initSettings.graphicsMode === 'high';

    const dirLight = new THREE.DirectionalLight('#F59E0B', 2.2); // Warm star sun
    dirLight.position.set(30, 45, 15);
    dirLight.castShadow = isHighGraphics;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    dirLight.shadow.camera.left = -25;
    dirLight.shadow.camera.right = 25;
    dirLight.shadow.camera.top = 25;
    dirLight.shadow.camera.bottom = -25;
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 150;
    scene.add(dirLight);

    // Subtle blue accent back light
    const backLight = new THREE.DirectionalLight('#3B82F6', 1.0);
    backLight.position.set(-20, 20, -20);
    scene.add(backLight);

    // 4. Setup Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: isHighGraphics, alpha: false });
    renderer.setSize(mountRef.current.clientWidth, mountRef.current.clientHeight);
    renderer.setPixelRatio(isHighGraphics ? Math.min(window.devicePixelRatio, 2) : 1);
    renderer.shadowMap.enabled = isHighGraphics;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mountRef.current.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // 5. Generate Floating Voxel Island Archipelago
    const materials = {
      grass: new THREE.MeshStandardMaterial({ color: '#15803D', roughness: 0.8 }),
      stone: new THREE.MeshStandardMaterial({ color: '#4B5563', roughness: 0.7 }),
      wood: new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.9 }),
      quantum: new THREE.MeshStandardMaterial({ color: '#06B6D4', emissive: '#0891B2', roughness: 0.5 }), // glowing cyan
      metal: new THREE.MeshStandardMaterial({ color: '#6B7280', metalness: 0.8, roughness: 0.2 }),
      bell: new THREE.MeshStandardMaterial({ color: '#EAB308', metalness: 0.9, roughness: 0.1 }),
      lava: new THREE.MeshStandardMaterial({ color: '#EA580C', emissive: '#F97316', roughness: 0.9 }),
    };

    const boxGeo = new THREE.BoxGeometry(1, 1, 1);

    const blocksToBuild: { pos: THREE.Vector3; mat: THREE.Material }[] = [];

    // Helper block placer
    const placeBlock = (x: number, y: number, z: number, mat: THREE.Material) => {
      blocksToBuild.push({ pos: new THREE.Vector3(x, y, z), mat });
    };

    // A. Create General Plaza (Center Platform)
    for (let x = -8; x <= 8; x++) {
      for (let z = -8; z <= 8; z++) {
        // Cut corners to make it slightly oval
        if (Math.abs(x) + Math.abs(z) <= 12) {
          placeBlock(x, 0, z, materials.grass);
          placeBlock(x, -1, z, materials.stone);
        }
      }
    }

    // B. Deep Mines (Left Cave Archipelago)
    for (let x = -18; x <= -10; x++) {
      for (let z = -18; z <= -10; z++) {
        if (Math.abs(x + 14) + Math.abs(z + 14) <= 6) {
          const height = Math.floor(Math.random() * 2) - 1; // uneven terrain
          placeBlock(x, height, z, materials.stone);
          // Spawn glowing quantum ore vein
          if ((x === -14 && z === -14) || (x === -13 && z === -15) || (x === -15 && z === -13)) {
            placeBlock(x, height + 1, z, materials.quantum);
          }
        }
      }
    }

    // C. Bio-Dome / Greenhouse Field (Right Archipelago)
    for (let x = 10; x <= 18; x++) {
      for (let z = 10; z <= 18; z++) {
        if (Math.abs(x - 14) + Math.abs(z - 14) <= 6) {
          placeBlock(x, 0, z, materials.grass);
          // Spawn cute globerry crop cubes
          if ((x === 14 && z === 14) || (x === 12 && z === 15) || (x === 15 && z === 13)) {
            const cropGeo = new THREE.BoxGeometry(0.6, 0.8, 0.6);
            const cropMesh = new THREE.Mesh(cropGeo, new THREE.MeshStandardMaterial({ color: '#E11D48', emissive: '#BE123C' }));
            cropMesh.position.set(x, 0.8, z);
            scene.add(cropMesh);
          }
        }
      }
    }

    // D. Reactor Station (Far top machinery)
    for (let x = 10; x <= 18; x++) {
      for (let z = -18; z <= -10; z++) {
        if (Math.abs(x - 14) + Math.abs(z + 14) <= 6) {
          placeBlock(x, 0, z, materials.metal);
          // High tech core tube
          if (x === 14 && z === -14) {
            const cylinderGeo = new THREE.CylinderGeometry(0.8, 0.8, 2, 6);
            const coreMesh = new THREE.Mesh(cylinderGeo, new THREE.MeshStandardMaterial({ color: '#06B6D4', emissive: '#0891B2', metalness: 0.9 }));
            coreMesh.position.set(x, 1, z);
            scene.add(coreMesh);
          }
        }
      }
    }

    // E. Synthesize Carbon Bridges (connecting islands)
    // Bridge to Mine: center x list from -10 to -8, z = -10 to -8
    for (let x = -11; x <= -8; x++) {
      placeBlock(x, -0.2, x, materials.wood);
    }
    // Bridge to Bio-dome
    for (let x = 8; x <= 11; x++) {
      placeBlock(x, -0.2, x, materials.wood);
    }
    // Bridge to Reactor
    for (let x = 8; x <= 11; x++) {
      placeBlock(x, -0.2, -x, materials.wood);
    }

    // Realize block configurations efficiently
    blocksToBuild.forEach(({ pos, mat }) => {
      const mesh = new THREE.Mesh(boxGeo, mat);
      mesh.position.copy(pos);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);
      blockMeshesRef.current.push(mesh);
    });

    // F. Golden Bell of Plaza
    const archPlankGeo = new THREE.BoxGeometry(0.3, 2, 0.3);
    const archTopGeo = new THREE.BoxGeometry(2, 0.3, 0.3);
    // left post
    const lPost = new THREE.Mesh(archPlankGeo, materials.wood);
    lPost.position.set(-1, 1, -1);
    scene.add(lPost);
    // right post
    const rPost = new THREE.Mesh(archPlankGeo, materials.wood);
    rPost.position.set(1, 1, -1);
    scene.add(rPost);
    // top plank
    const tPlank = new THREE.Mesh(archTopGeo, materials.wood);
    tPlank.position.set(0, 2, -1);
    scene.add(tPlank);
    // golden bell itself
    const bellCylinder = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 0.8, 8), materials.bell);
    bellCylinder.position.copy(BELL_LOCATION);
    scene.add(bellCylinder);

    // G. The Vast Bubbling Lava Pit Plane (way below archipelago)
    const lavaGeo = new THREE.PlaneGeometry(120, 120);
    const lavaPlane = new THREE.Mesh(lavaGeo, materials.lava);
    lavaPlane.rotation.x = -Math.PI / 2;
    lavaPlane.position.y = -6.5; // below island
    lavaPlane.receiveShadow = true;
    scene.add(lavaPlane);

    // Set camera center offset
    camera.lookAt(0, 0, 0);

    // Keyboard handlers
    const handleKeyDown = (e: KeyboardEvent) => {
      keysPressed.current[e.key.toLowerCase()] = true;
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      keysPressed.current[e.key.toLowerCase()] = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    // Responsive design resize callback
    const handleResize = () => {
      if (!mountRef.current || !rendererRef.current || !cameraRef.current) return;
      const width = mountRef.current.clientWidth;
      const height = mountRef.current.clientHeight;
      const aspect = width / height;
      const d = 16;

      cameraRef.current.left = -d * aspect;
      cameraRef.current.right = d * aspect;
      cameraRef.current.top = d;
      cameraRef.current.bottom = -d;
      cameraRef.current.updateProjectionMatrix();

      rendererRef.current.setSize(width, height);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(mountRef.current);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      renderer.dispose();
      // clean up player meshes
      Object.values(playerMeshesRef.current).forEach((g) => scene.remove(g as THREE.Group));
    };
  }, []);

  // Update loop for animations & controls
  useEffect(() => {
    let animationFrameId: number;
    let lastTime = performance.now();

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      const currentTime = performance.now();
      const delta = (currentTime - lastTime) / 1000;
      lastTime = currentTime;

      const scene = sceneRef.current;
      const localPl = players.find((p) => p.id === localPlayerId);

      if (!scene || !localPl) return;

      // 1. Process localized movement controls for current player
      if (localPl.state === 'alive') {
        let dirX = 0;
        let dirZ = 0;

        // Keyboard checks
        const keys = keysPressed.current;
        if (keys['w'] || keys['arrowup']) dirZ = -1;
        if (keys['s'] || keys['arrowdown']) dirZ = 1;
        if (keys['a'] || keys['arrowleft']) dirX = -1;
        if (keys['d'] || keys['arrowright']) dirX = 1;

        // Joystick checks (supports fluid touch sliding)
        if (joystickActive.current) {
          dirX = joystickDelta.current.x * 1.5;
          dirZ = joystickDelta.current.y * 1.5;
        }

        const isMovingInput = Math.abs(dirX) > 0.05 || Math.abs(dirZ) > 0.05;

        // Isometric conversion: W moves player to top-left of orthographic screen
        const moveVec = new THREE.Vector3(dirX, 0, dirZ).normalize();
        moveVec.applyAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 4); // rotate 45 deg ISO matching camera projection

        const speed = 7.5;
        let newX = localPl.x + moveVec.x * speed * delta;
        let newZ = localPl.z + moveVec.z * speed * delta;

        // Check map circular boundaries/pitfalls
        if (newX < MAP_MIN) newX = MAP_MIN;
        if (newX > MAP_MAX) newX = MAP_MAX;
        if (newZ < MAP_MIN) newZ = MAP_MIN;
        if (newZ > MAP_MAX) newZ = MAP_MAX;

        // Simple falling mechanics if player exits voxel solid boundaries
        let newY = localPl.y;
        let isOnIsland = false;

        // Crude collision checking: is player close to any created islands?
        const isNearPlaza = Math.abs(newX) + Math.abs(newZ) <= 13;
        const isNearMines = Math.abs(newX + 14) + Math.abs(newZ + 14) <= 7;
        const isNearBio = Math.abs(newX - 14) + Math.abs(newZ - 14) <= 7;
        const isNearReactor = Math.abs(newX - 14) + Math.abs(newZ + 14) <= 7;

        // Bridges
        const isNearBridgeMine = Math.abs(newX - (-9.5)) + Math.abs(newZ - (-9.5)) <= 3.5;
        const isNearBridgeBio = Math.abs(newX - 9.5) + Math.abs(newZ - 9.5) <= 3.5;
        const isNearBridgeReact = Math.abs(newX - 9.5) + Math.abs(newZ - (-9.5)) <= 3.5;

        if (isNearPlaza || isNearMines || isNearBio || isNearReactor || isNearBridgeMine || isNearBridgeBio || isNearBridgeReact) {
          isOnIsland = true;
        }

        if (!isOnIsland) {
          newY -= 14.0 * delta; // falling gravity squeak
        } else {
          // snap back up if they jumped
          if (newY < 0) newY = 0;
        }

        // Handle simple jumping trigger
        if ((keys[' '] || jumpTriggered.current) && isOnIsland && newY === 0) {
          newY = 2.5; // initial boost upward
          playSynthSound('tink');
        } else if (newY > 0) {
          newY -= 9.8 * delta; // apply falling gravity
          if (newY < 0) newY = 0;
        }
        
        jumpTriggered.current = false;

        let isMoveBroadcastNeeded = false;
        if (Math.abs(localPl.x - newX) > 0.01 || Math.abs(localPl.z - newZ) > 0.01 || Math.abs(localPl.y - newY) > 0.01) {
          isMoveBroadcastNeeded = true;
        }

        const rotationAngle = isMovingInput ? Math.atan2(moveVec.x, moveVec.z) : localPl.rotY;

        // Waddling step noise
        if (isMovingInput && Math.floor(currentTime / 280) % 2 === 0 && Math.random() < 0.15) {
          playSynthSound('waddle');
        }

        if (isMoveBroadcastNeeded || isMovingInput !== localPl.isMoving) {
          onMove(newX, newY, newZ, rotationAngle, isMovingInput);
        }
      }

      // 2. Synchronize all player models in the 3D world
      players.forEach((player) => {
        let pGroup = playerMeshesRef.current[player.id];

        if (!pGroup) {
          // Construct visual "AstroVoxel" astronaut using primitive Cubes!
          pGroup = new THREE.Group();

          // Body Mat custom colored matching players preferences
          const playerMat = new THREE.MeshStandardMaterial({
            color: COLOR_MAP[player.color],
            roughness: 0.8,
          });
          const visorMat = new THREE.MeshStandardMaterial({
            color: '#06B6D4',
            emissive: '#0891B2',
            roughness: 0.1,
          });
          const suitDarkMat = new THREE.MeshStandardMaterial({
            color: '#1F2937',
            roughness: 0.9,
          });

          // Head-body block
          const bGeo = new THREE.BoxGeometry(0.8, 1.1, 0.6);
          const body = new THREE.Mesh(bGeo, playerMat);
          body.position.y = 0.65;
          body.castShadow = true;
          body.receiveShadow = true;
          pGroup.add(body);

          // Visor helmet shield block
          const vGeo = new THREE.BoxGeometry(0.65, 0.4, 0.1);
          const visor = new THREE.Mesh(vGeo, visorMat);
          visor.position.set(0, 0.8, 0.32);
          pGroup.add(visor);

          // Backpack tank block
          const bpGeo = new THREE.BoxGeometry(0.5, 0.7, 0.25);
          const pack = new THREE.Mesh(bpGeo, suitDarkMat);
          pack.position.set(0, 0.65, -0.4);
          pGroup.add(pack);

          // Left Leg block
          const lLeg = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.4, 0.25), playerMat);
          lLeg.name = 'lLeg';
          lLeg.position.set(-0.2, 0.15, 0);
          pGroup.add(lLeg);

          // Right Leg block
          const rLeg = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.4, 0.25), playerMat);
          rLeg.name = 'rLeg';
          rLeg.position.set(0.2, 0.15, 0);
          pGroup.add(rLeg);

          // Render Selected Cosmetic Hat if not none
          if (player.hat !== 'none') {
            const hOpt = COSMETIC_HATS.find((h) => h.id === player.hat);
            if (hOpt) {
              const crownMat = new THREE.MeshStandardMaterial({ color: '#FCD34D', roughness: 0.2, metalness: 0.8 });
              const hornsMat = new THREE.MeshStandardMaterial({ color: '#EF4444', roughness: 0.6 });

              if (player.hat === 'crown') {
                const hatMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.2, 8), crownMat);
                hatMesh.position.set(0, 1.35, 0);
                pGroup.add(hatMesh);
              } else if (player.hat === 'viking') {
                const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.4, 6), hornsMat);
                hornL.position.set(-0.35, 1.35, 0);
                hornL.rotation.z = 0.5;
                const hornR = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.4, 6), hornsMat);
                hornR.position.set(0.35, 1.35, 0);
                hornR.rotation.z = -0.5;
                pGroup.add(hornL);
                pGroup.add(hornR);
              } else if (player.hat === 'halo') {
                const haloMesh = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.05, 6, 16), crownMat);
                haloMesh.position.set(0, 1.5, 0);
                haloMesh.rotation.x = Math.PI / 2;
                pGroup.add(haloMesh);
              } else {
                // simple propeller or chef cap cylinder
                const capMat = new THREE.MeshStandardMaterial({ color: '#F3F4F6', roughness: 0.9 });
                const capMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, 0.35, 8), capMat);
                capMesh.position.set(0, 1.35, 0);
                pGroup.add(capMesh);
              }
            }
          }

          scene.add(pGroup);
          playerMeshesRef.current[player.id] = pGroup;
        }

        // Position current group
        if (player.state === 'alive') {
          pGroup.position.set(player.x, player.y, player.z);
          pGroup.rotation.y = player.rotY;
          pGroup.scale.set(1, 1, 1);

          // Leg waddling swinging walk animation
          const lLeg = pGroup.getObjectByName('lLeg');
          const rLeg = pGroup.getObjectByName('rLeg');
          if (lLeg && rLeg) {
            if (player.isMoving) {
              const speedFactor = 16;
              lLeg.rotation.x = Math.sin(currentTime * 0.012) * 0.6;
              rLeg.rotation.x = -Math.sin(currentTime * 0.012) * 0.6;
            } else {
              lLeg.rotation.x = 0;
              rLeg.rotation.x = 0;
            }
          }
        } else if (player.state === 'dead') {
          // Slice model on floor representing standard dead carcass
          pGroup.position.set(player.x, 0.1, player.z);
          pGroup.rotation.z = Math.PI / 2;
          pGroup.scale.set(1.1, 0.4, 1.1); // deflated
        } else {
          // Ghost: high floating hover and partially transparent
          pGroup.position.set(player.x, player.y + 2.5 + Math.sin(currentTime * 0.005) * 0.3, player.z);
          pGroup.rotation.y = player.rotY;
          pGroup.scale.set(0.8, 0.8, 0.8);
        }
      });

      // Camera Follow local player coordinates
      if (cameraRef.current) {
        const offset = new THREE.Vector3(18, 18, 18);
        const lPlGroup = playerMeshesRef.current[localPlayerId];
        if (lPlGroup) {
          cameraRef.current.position.copy(lPlGroup.position).add(offset);
          cameraRef.current.lookAt(lPlGroup.position);
        }
      }

      // Complete loop
      if (rendererRef.current && cameraRef.current) {
        rendererRef.current.render(scene, cameraRef.current);
      }
    };

    animate();

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [players, localPlayerId]);

  // Touch Virtual Joystick callbacks
  const handleJoystickMove = (normalX: number, normalY: number) => {
    joystickActive.current = true;
    joystickDelta.current = { x: normalX, y: normalY };
  };

  const handleJoystickEnd = () => {
    joystickActive.current = false;
    joystickDelta.current = { x: 0, y: 0 };
  };

  // Perform custom interactions (E for keys, tap button for UI overlay)
  const handleTriggerAction = (type: 'task' | 'sabotage_resolve' | 'kill' | 'bell' | 'dead') => {
    if (!localPlayer) return;

    if (type === 'bell') {
      playSynthSound('bell');
      onRingBell();
    } else if (type === 'task' && nearestTask) {
      playSynthSound('tink');
      const curProg = localPlayer.currentTaskProgress[nearestTask] || 0;
      onInteractTask(nearestTask, Math.min(100, curProg + 34)); // click 3 times to complete task
    } else if (type === 'dead' && nearestDead) {
      playSynthSound('bell');
      onReportBody(nearestDead);
    } else if (type === 'kill' && nearestCrew) {
      playSynthSound('explosion');
      onKill(nearestCrew);
    } else if (type === 'sabotage_resolve') {
      onSabotageResolve();
    }
  };

  return (
    <div className="relative w-full h-full select-none overflow-hidden flex flex-col items-center justify-end">
      {/* 3D Graphics Viewport Container */}
      <div id="three-viewport" ref={mountRef} className="absolute inset-0 w-full h-full z-0 pointer-events-auto" />

      {/* Starry Night Atmosphere & Glows Overlay */}
      <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-[#030712] via-[#030712]/60 to-transparent z-1 pointer-events-none" />

      {/* Game Overlays: Sabotage / Rising Lava HUD */}
      <div className="absolute top-4 left-4 z-10 flex flex-col gap-2 max-w-sm">
        {activeSabotage && (
          <div className="flex items-center gap-3 bg-red-950/90 border-2 border-red-500 rounded-xl px-4 py-3 text-red-100 shadow-lg select-text backdrop-blur-md animate-pulse">
            <Flame className="w-6 h-6 text-red-500 animate-spin" />
            <div className="flex-1">
              <p className="font-bold text-sm tracking-tight text-red-400">🚨 SABOTAGE: {activeSabotage.type.toUpperCase()}</p>
              <p className="text-xs opacity-90 leading-tight">{activeSabotage.title}</p>
              <p className="text-xs mt-1 font-mono font-bold text-red-300">SYSTEM MELTDOWN IN: {activeSabotage.timeLeft}s</p>
            </div>
            {activeSabotage.timeLeft > 0 && (
              <button
                onClick={() => handleTriggerAction('sabotage_resolve')}
                className="bg-red-600 hover:bg-red-700 active:scale-95 transition text-white text-xs font-bold px-3 py-1.5 rounded-lg border-b-2 border-red-800 shadow"
              >
                REPAIR
              </button>
            )}
          </div>
        )}

        {(mode === 'hide_seek' || mode === 'lava_escape') && (
          <div className="flex items-center gap-2 bg-amber-950/80 border border-amber-600/50 rounded-xl px-3 py-2 text-amber-100 shadow backdrop-blur-sm">
            <Flame className="w-5 h-5 text-amber-500 animate-bounce" />
            <div>
              <p className="text-xs font-bold text-amber-400 tracking-wide">LAVA TIDE INVASION</p>
              <p className="text-[11px] opacity-80">Rising Mark: {Math.max(0, Math.round(lavaLevel + 6))} meters</p>
            </div>
          </div>
        )}
      </div>

      {/* Action Buttons Interface (Optimized for Mobile/Touch & Overlay Shortcuts) */}
      <div className="absolute bottom-6 right-6 z-10 flex flex-col items-end gap-3 pointer-events-auto">
        {/* Emote Panel */}
        <div className="flex gap-1.5 bg-slate-950/80 border border-slate-800 p-1.5 rounded-xl mb-1.5 backdrop-blur-sm">
          {['😮', '👀', '🤣', '🤫', '🏆'].map((em) => (
            <button
               key={em}
               onClick={() => {
                 playSynthSound('beep');
                 onSendEmote(em);
               }}
               className="hover:scale-125 hover:rotate-6 active:scale-90 transition p-1 hover:bg-slate-800/50 rounded-lg text-lg"
            >
              {em}
            </button>
          ))}
        </div>

        {/* Mobile Jump Button */}
        {showJoystick && (
          <button
            onClick={() => {
              jumpTriggered.current = true;
            }}
            className="flex items-center gap-2 bg-indigo-500 hover:bg-indigo-600 active:scale-95 transition text-white font-black text-xs px-4 py-2.5 rounded-xl border-b-4 border-indigo-700 shadow-xl"
          >
            🦘 JUMP
          </button>
        )}

        {/* Space Bell Emergency Ring Button */}
        <button
          onClick={() => handleTriggerAction('bell')}
          className="flex items-center gap-2 bg-yellow-500 hover:bg-yellow-600 active:scale-95 transition text-slate-950 font-black text-sm px-4 py-3 rounded-xl border-b-4 border-yellow-700 shadow-xl"
        >
          <Bell className="w-4 h-4 animate-shake" />
          RING BELL
        </button>

        {/* Dynamic Context sensitive action */}
        {nearestDead && (
          <button
            onClick={() => handleTriggerAction('dead')}
            className="flex items-center gap-2 bg-amber-600 hover:bg-amber-700 active:scale-95 transition text-white font-black text-sm px-5 py-3.5 rounded-xl border-b-4 border-amber-950 shadow-xl"
          >
            📢 REPORT BODY
          </button>
        )}

        {nearestTask && (
          <button
            onClick={() => handleTriggerAction('task')}
            className="flex items-center gap-2 bg-emerald-500 hover:bg-emerald-600 active:scale-95 transition text-slate-950 font-black text-sm px-6 py-4 rounded-xl border-b-4 border-emerald-700 shadow-xl animate-bounce"
          >
            <Hammer className="w-5 h-5" />
            DO TASK
          </button>
        )}

        {nearestCrew && localPlayer?.role === 'betrayer' && (
          <button
            onClick={() => handleTriggerAction('kill')}
            className="flex items-center gap-2 bg-rose-600 hover:bg-rose-700 active:scale-95 transition text-white font-black text-sm px-6 py-4 rounded-xl border-b-4 border-rose-950 shadow-xl animate-pulse"
          >
            <Shield className="w-5 h-5 text-rose-300" />
            ELIMINATE CREW
          </button>
        )}

        {/* Desktop guide indicators */}
        <div className="hidden md:flex flex-col gap-1 text-[11px] text-slate-400 bg-slate-950/80 p-2.5 rounded-lg border border-slate-800 shadow backdrop-blur-sm pointer-events-none mt-2 max-w-[200px]">
          <p className="font-bold text-slate-300">🎮 Keyboard Shortcuts:</p>
          <p>• WASD / Arrows to Move</p>
          <p>• SPACE to jump over lava</p>
          <p className="text-[10px] opacity-75 mt-1">Stand near ore chunks, bells or bodies to interact dynamically!</p>
        </div>
      </div>

      {/* Proximity Voice Chat Overlay Indicator */}
      <div className="absolute top-4 right-4 z-10 flex items-center gap-2 bg-slate-900/95 border border-slate-800 p-2.5 rounded-xl backdrop-blur-md shadow-lg">
        <button
          onClick={onSpeakPress}
          className={`p-2 rounded-lg transition active:scale-95 ${
            isMuted ? 'bg-slate-800 hover:bg-slate-700 text-slate-400' : 'bg-rose-600 hover:bg-rose-700 text-white animate-pulse'
          }`}
          title={isMuted ? 'Microphone muted' : 'Microphone streaming live spatial VOIP'}
        >
          {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
        <div className="text-[10px] font-medium leading-none">
          <p className="text-slate-300">Spatial VOIP:</p>
          <p className={isMuted ? 'text-slate-500' : 'text-emerald-400 font-bold'}>{isMuted ? 'Muted' : 'Transmitting'}</p>
        </div>
      </div>

      {/* Virtual Mobile Joystick Touch Panel */}
      {showJoystick && (
        <div className="absolute bottom-6 left-6 z-10 select-none touch-none pointer-events-auto">
          <MobileJoystick
            onMove={handleJoystickMove}
            onEnd={handleJoystickEnd}
          />
        </div>
      )}
    </div>
  );
}
