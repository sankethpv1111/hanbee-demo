import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import * as THREE from "three";
import { Battery, Activity, Package, CheckCircle2, Navigation, Calculator, Users, Clock, TrendingDown, IndianRupee, LayoutGrid, Box, RotateCcw, MousePointerClick } from "lucide-react";

// ---------------------------------------------------------------------------
// HOSPITAL FLOOR LAYOUT (shared grid logic — same map as the 2D version)
// ---------------------------------------------------------------------------

const COLS = 16;
const ROWS = 10;
const CELL = 2; // world units per grid cell in 3D space

const GRID = [
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
  [1,0,0,1,0,0,1,0,0,1,0,0,1,0,0,1],
  [1,0,0,1,0,0,1,0,0,1,0,0,1,0,0,1],
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
  [1,0,0,1,0,0,1,0,0,1,0,0,1,0,0,1],
  [1,0,0,1,0,0,1,0,0,1,0,0,1,0,0,1],
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
  [1,0,0,1,0,0,1,0,0,1,0,0,1,0,0,1],
  [1,0,0,1,0,0,1,0,0,1,0,0,1,0,0,1],
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
];

// Two floors share the same physical grid layout (same room positions/corridors)
// but carry different labels, room types, and task sets — Floor 1 is general
// wards/diagnostics, Floor 2 is surgery/admin.
const FLOORS = {
  1: {
    name: "Floor 1 — General Wards & Diagnostics",
    rooms: [
      { id: "ward-a",   label: "Ward A",          row: 1, col: 1,  type: "ward" },
      { id: "ward-b",   label: "Ward B",          row: 1, col: 4,  type: "ward" },
      { id: "lab",      label: "Lab",             row: 1, col: 7,  type: "lab" },
      { id: "pharmacy", label: "Pharmacy",        row: 1, col: 10, type: "storage" },
      { id: "nurse-st", label: "Nurses' Station", row: 1, col: 13, type: "desk" },
      { id: "ward-c",   label: "Ward C",          row: 4, col: 1,  type: "ward" },
      { id: "ward-d",   label: "Ward D",          row: 4, col: 4,  type: "ward" },
      { id: "store",    label: "Linen Store",     row: 4, col: 7,  type: "storage" },
      { id: "icu",      label: "ICU",             row: 4, col: 10, type: "icu" },
      { id: "reception",label: "Reception",       row: 4, col: 13, type: "desk" },
      { id: "ward-e",   label: "Ward E",          row: 7, col: 1,  type: "ward" },
      { id: "ward-f",   label: "Ward F",          row: 7, col: 4,  type: "ward" },
      { id: "xray",     label: "X-Ray",           row: 7, col: 7,  type: "xray" },
      { id: "lab2",     label: "Pathology",       row: 7, col: 10, type: "lab" },
      { id: "base",     label: "Charging Bay",    row: 7, col: 13, type: "base" },
    ],
    tasks: [
      { id: "t1", room: "ward-a",   label: "Medicine round — Ward A",  icon: Package },
      { id: "t2", room: "lab",      label: "Collect sample — Lab",      icon: Package },
      { id: "t3", room: "pharmacy", label: "Restock pharmacy supply",   icon: Package },
      { id: "t4", room: "ward-d",   label: "Linen delivery — Ward D",   icon: Package },
      { id: "t5", room: "icu",      label: "Sample pickup — ICU",       icon: Package },
      { id: "t6", room: "xray",     label: "Sample pickup — X-Ray",     icon: Package },
      { id: "t7", room: "base",     label: "Return to charging bay",    icon: Navigation },
    ],
  },
  2: {
    name: "Floor 2 — Surgery & Administration",
    rooms: [
      { id: "pre-op-a",  label: "Pre-Op A",        row: 1, col: 1,  type: "icu" },
      { id: "pre-op-b",  label: "Pre-Op B",        row: 1, col: 4,  type: "icu" },
      { id: "ot-1",      label: "Operation Theatre 1", row: 1, col: 7,  type: "xray" },
      { id: "sterile",   label: "Sterile Supply",  row: 1, col: 10, type: "storage" },
      { id: "surgeon-st",label: "Surgeons' Station", row: 1, col: 13, type: "desk" },
      { id: "recovery-a",label: "Recovery A",      row: 4, col: 1,  type: "ward" },
      { id: "recovery-b",label: "Recovery B",      row: 4, col: 4,  type: "ward" },
      { id: "instr",     label: "Instrument Store",row: 4, col: 7,  type: "storage" },
      { id: "ot-2",      label: "Operation Theatre 2", row: 4, col: 10, type: "xray" },
      { id: "admin",     label: "Admin Office",    row: 4, col: 13, type: "desk" },
      { id: "recovery-c",label: "Recovery C",      row: 7, col: 1,  type: "ward" },
      { id: "consult",   label: "Consultation",    row: 7, col: 4,  type: "desk" },
      { id: "imaging",   label: "Imaging Suite",   row: 7, col: 7,  type: "xray" },
      { id: "records",   label: "Medical Records", row: 7, col: 10, type: "storage" },
      { id: "base2",     label: "Charging Bay",    row: 7, col: 13, type: "base" },
    ],
    tasks: [
      { id: "s1", room: "pre-op-a",  label: "Patient prep — Pre-Op A",        icon: Package },
      { id: "s2", room: "ot-1",      label: "Sterile delivery — OT 1",         icon: Package },
      { id: "s3", room: "sterile",   label: "Restock sterile supply",          icon: Package },
      { id: "s4", room: "recovery-b",label: "Post-op check — Recovery B",      icon: Package },
      { id: "s5", room: "instr",     label: "Instrument transfer — OT 2",       icon: Package },
      { id: "s6", room: "imaging",   label: "Scan pickup — Imaging Suite",     icon: Package },
      { id: "base2", room: "base2",  label: "Return to charging bay",          icon: Navigation },
    ],
  },
};

const DYNAMIC_OBSTACLE = { row: 3, col: 7 };

function worldPos(row, col) {
  // Centers the grid around origin; row maps to Z (depth), col maps to X.
  return {
    x: (col - COLS / 2) * CELL,
    z: (row - ROWS / 2) * CELL,
  };
}

function findPath(grid, start, end, blocked) {
  const key = (r, c) => `${r},${c}`;
  const blockedList = Array.isArray(blocked) ? blocked : (blocked ? [blocked] : []);
  const blockedKeys = new Set(blockedList.map((b) => key(b.row, b.col)));
  const isBlocked = (r, c) => blockedKeys.has(key(r, c));
  const queue = [[start]];
  const visited = new Set([key(start.row, start.col)]);

  while (queue.length) {
    const path = queue.shift();
    const { row, col } = path[path.length - 1];
    if (row === end.row && col === end.col) return path;
    const neighbors = [
      { row: row - 1, col }, { row: row + 1, col },
      { row, col: col - 1 }, { row, col: col + 1 },
    ];
    for (const n of neighbors) {
      if (
        n.row >= 0 && n.row < ROWS && n.col >= 0 && n.col < COLS &&
        grid[n.row][n.col] === 0 && !isBlocked(n.row, n.col) &&
        !visited.has(key(n.row, n.col))
      ) {
        visited.add(key(n.row, n.col));
        queue.push([...path, n]);
      }
    }
  }
  return null;
}

const STATUS_MESSAGES = {
  idle: "STANDBY — AWAITING TASK ASSIGNMENT",
  planning: "CALCULATING ROUTE...",
  moving: "EN ROUTE",
  obstacle: "OBSTACLE DETECTED — REROUTING",
  arrived: "TASK COMPLETE",
  blocked: "ROUTE BLOCKED — CLEAR AN OBSTACLE TO PROCEED",
};

// Classify each room into a furniture archetype based on its label/id
function roomType(room) {
  return room.type || "ward";
}

// Builds a detailed furniture group for a given room type, centered at origin,
// to be positioned/rotated by the caller.
function buildFurniture(type) {
  const group = new THREE.Group();

  const metal = new THREE.MeshStandardMaterial({ color: 0xb8c0bd, roughness: 0.35, metalness: 0.55 });
  const fabricBlue = new THREE.MeshStandardMaterial({ color: 0x6f93b3, roughness: 0.8 });
  const fabricWhite = new THREE.MeshStandardMaterial({ color: 0xf2f4f3, roughness: 0.75 });
  const woodTone = new THREE.MeshStandardMaterial({ color: 0xc7a877, roughness: 0.6 });
  const screenMat = new THREE.MeshStandardMaterial({ color: 0x1f2a30, roughness: 0.3, emissive: 0x2a5a55, emissiveIntensity: 0.25 });
  const accentRed = new THREE.MeshStandardMaterial({ color: 0xd9534f, roughness: 0.5 });

  function roundedBox(w, h, d, mat, radius = 0.06) {
    // Approximate a rounded box using a box + small corner spheres for a softer look
    const g = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    g.add(box);
    return g;
  }

  if (type === "ward") {
    // Hospital bed: frame, mattress (rounded), pillow, IV stand
    const bed = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 1.3), metal);
    frame.position.y = 0.22;
    bed.add(frame);

    const mattress = new THREE.Mesh(roundEdgesBoxGeometry(0.56, 0.16, 1.18, 0.06), fabricWhite);
    mattress.position.y = 0.39;
    bed.add(mattress);

    const pillow = new THREE.Mesh(roundEdgesBoxGeometry(0.46, 0.12, 0.28, 0.05), fabricBlue);
    pillow.position.set(0, 0.49, -0.46);
    bed.add(pillow);

    // Legs
    [[-0.26, -0.55], [0.26, -0.55], [-0.26, 0.55], [0.26, 0.55]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.22, 8), metal);
      leg.position.set(lx, 0.11, lz);
      bed.add(leg);
    });

    bed.castShadow = true;
    bed.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    bed.position.set(-0.35, 0, 0.1);
    group.add(bed);

    // IV stand
    const ivPole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.1, 8), metal);
    ivPole.position.set(0.55, 0.55, -0.35);
    group.add(ivPole);
    const ivBag = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.14, 10), fabricBlue);
    ivBag.position.set(0.55, 1.06, -0.35);
    group.add(ivBag);
    const ivBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.02, 16), metal);
    ivBase.position.set(0.55, 0.01, -0.35);
    group.add(ivBase);
  }

  if (type === "icu") {
    // Bed + bedside monitor with glowing screen
    const bed = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 1.3), metal);
    frame.position.y = 0.22;
    bed.add(frame);
    const mattress = new THREE.Mesh(roundEdgesBoxGeometry(0.56, 0.16, 1.18, 0.06), fabricWhite);
    mattress.position.y = 0.39;
    bed.add(mattress);
    const pillow = new THREE.Mesh(roundEdgesBoxGeometry(0.46, 0.12, 0.28, 0.05), fabricBlue);
    pillow.position.set(0, 0.49, -0.46);
    bed.add(pillow);
    bed.position.set(-0.3, 0, 0.15);
    bed.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    group.add(bed);

    // Monitor stand + screen
    const standPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.95, 8), metal);
    standPole.position.set(0.55, 0.5, -0.4);
    group.add(standPole);
    const standBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.02, 16), metal);
    standBase.position.set(0.55, 0.01, -0.4);
    group.add(standBase);
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.04), screenMat);
    screen.position.set(0.55, 1.02, -0.4);
    group.add(screen);
  }

  if (type === "lab" || type === "xray") {
    // Workbench/table + equipment box + stool
    const bench = new THREE.Mesh(roundEdgesBoxGeometry(1.1, 0.06, 0.5, 0.03), fabricWhite);
    bench.position.set(0, 0.62, -0.3);
    group.add(bench);
    [[-0.48, -0.18], [0.48, -0.18], [-0.48, -0.42], [0.48, -0.42]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.6, 8), metal);
      leg.position.set(lx, 0.31, lz);
      group.add(leg);
    });

    const equipment = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.22), metal);
    equipment.position.set(-0.25, 0.78, -0.3);
    group.add(equipment);
    const equipScreen = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.02), screenMat);
    equipScreen.position.set(-0.25, 0.78, -0.18);
    group.add(equipScreen);

    if (type === "xray") {
      // Large vertical panel suggesting an X-ray unit
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.95, 0.08), metal);
      panel.position.set(0.45, 0.5, 0.4);
      group.add(panel);
      const panelScreen = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.4, 0.02), screenMat);
      panelScreen.position.set(0.45, 0.6, 0.44);
      group.add(panelScreen);
    }

    // Stool
    const stoolSeat = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 16), accentRed);
    stoolSeat.position.set(0.2, 0.42, 0.35);
    group.add(stoolSeat);
    const stoolPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.37, 8), metal);
    stoolPole.position.set(0.2, 0.22, 0.35);
    group.add(stoolPole);

    group.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  }

  if (type === "storage") {
    // Shelving unit with boxes
    const shelfUnit = new THREE.Group();
    const shelfMat = metal;
    for (let level = 0; level < 3; level++) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.03, 0.35), shelfMat);
      shelf.position.set(0, 0.25 + level * 0.32, -0.45);
      shelfUnit.add(shelf);
    }
    [[-0.4, 0], [0.4, 0]].forEach(([sx]) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.95, 8), shelfMat);
      post.position.set(sx, 0.5, -0.45);
      shelfUnit.add(post);
    });
    // Boxes on shelves
    const boxColors = [0xd9b878, 0x9fc6c4, 0xe0a8a3];
    let bi = 0;
    for (let level = 0; level < 3; level++) {
      for (let bx = -0.28; bx <= 0.28; bx += 0.28) {
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.22), new THREE.MeshStandardMaterial({ color: boxColors[bi % boxColors.length], roughness: 0.7 }));
        box.position.set(bx, 0.27 + level * 0.32 + 0.1, -0.45);
        shelfUnit.add(box);
        bi++;
      }
    }
    shelfUnit.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    group.add(shelfUnit);
  }

  if (type === "desk") {
    const desk = new THREE.Mesh(roundEdgesBoxGeometry(1.0, 0.06, 0.55, 0.03), woodTone);
    desk.position.set(0, 0.55, -0.2);
    group.add(desk);
    [[-0.42, 0.05], [0.42, 0.05], [-0.42, -0.42], [0.42, -0.42]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.52, 8), metal);
      leg.position.set(lx, 0.275, lz);
      group.add(leg);
    });
    const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.03), screenMat);
    monitor.position.set(0, 0.78, -0.35);
    group.add(monitor);
    const monitorStand = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 8), metal);
    monitorStand.position.set(0, 0.64, -0.35);
    group.add(monitorStand);

    // Chair
    const chairSeat = new THREE.Mesh(roundEdgesBoxGeometry(0.36, 0.05, 0.36, 0.04), accentRed);
    chairSeat.position.set(0, 0.42, 0.35);
    group.add(chairSeat);
    const chairBack = new THREE.Mesh(roundEdgesBoxGeometry(0.36, 0.32, 0.04, 0.04), accentRed);
    chairBack.position.set(0, 0.6, 0.51);
    group.add(chairBack);
    const chairPole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.38, 8), metal);
    chairPole.position.set(0, 0.22, 0.35);
    group.add(chairPole);

    group.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  }

  if (type === "base") {
    // Charging dock — a low platform with a glowing ring
    const dock = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.55, 0.06, 24), metal);
    dock.position.y = 0.03;
    group.add(dock);
    const glowRing = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.4, 32), new THREE.MeshBasicMaterial({ color: 0x0f7173, transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
    glowRing.rotation.x = -Math.PI / 2;
    glowRing.position.y = 0.07;
    group.add(glowRing);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 8), metal);
    post.position.set(0.4, 0.28, -0.3);
    group.add(post);
    const indicator = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 12), new THREE.MeshStandardMaterial({ color: 0x2e9e6b, emissive: 0x2e9e6b, emissiveIntensity: 0.5 }));
    indicator.position.set(0.4, 0.55, -0.3);
    group.add(indicator);

    group.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  }

  return group;
}

// Approximates a rounded box by chamfering corners with a lathe-free trick:
// uses a standard box but with slightly smoothed segments via beveled scaling.
// Kept lightweight (no heavy CSG) to stay performant with many rooms.
function roundEdgesBoxGeometry(w, h, d, radius) {
  return new THREE.BoxGeometry(w, h, d, 2, 2, 2);
}

// ---------------------------------------------------------------------------
// 3D SCENE — built with raw three.js, mounted into a div via ref.
// Fixed angled camera (walkthrough feel) rather than orbit controls,
// since OrbitControls isn't available in this three.js build.
// Walls are kept waist-height (no ceiling) so the angled camera can still see
// furniture and the robot inside each room.
// ---------------------------------------------------------------------------

function ThreeScene({ robotGridPos, targetHeading, obstacleActive, currentTargetRoom, completedRoomIds, floor = 1, onRoomClick, onTileClick, manualObstacles = [], status = "idle" }) {
  const mountRef = useRef(null);
  const sceneRef = useRef(null);
  const robotRef = useRef(null);
  const targetHeadingRef = useRef(0);
  const obstacleMeshRef = useRef(null);
  const roomMeshesRef = useRef({});
  const frameRef = useRef(null);
  // Spherical camera orbit state: theta = horizontal angle, phi = vertical angle, radius = distance
  const orbitStateRef = useRef({ theta: 0.74, phi: 0.85, radius: 25 });
  const pointerStateRef = useRef({ dragging: false, lastX: 0, lastY: 0, pinchDist: null, totalMove: 0 });
  const onRoomClickRef = useRef(onRoomClick);
  const onTileClickRef = useRef(onTileClick);
  const floorTilesRef = useRef([]); // walkable tile meshes for raycasting, with grid coords
  const manualObstacleMeshesRef = useRef({}); // key "row,col" -> mesh
  const hoverRoomIdRef = useRef(null);
  const robotSensorRef = useRef(null);
  const statusRef = useRef("idle");

  useEffect(() => { onRoomClickRef.current = onRoomClick; }, [onRoomClick]);
  useEffect(() => { onTileClickRef.current = onTileClick; }, [onTileClick]);
  useEffect(() => { statusRef.current = status; }, [status]);

  // ---- One-time scene setup ----
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const width = mount.clientWidth;
    const height = mount.clientHeight;
    floorTilesRef.current = [];
    manualObstacleMeshesRef.current = {};

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xeef1f0);
    scene.fog = new THREE.Fog(0xeef1f0, 30, 60);

    // Manual orbit camera (spherical coordinates around origin) since
    // OrbitControls isn't available in this three.js build.
    const orbit = orbitStateRef.current; // { theta, phi, radius }
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    const updateCameraFromOrbit = () => {
      const { theta, phi, radius } = orbitStateRef.current;
      camera.position.set(
        radius * Math.sin(phi) * Math.sin(theta),
        radius * Math.cos(phi),
        radius * Math.sin(phi) * Math.cos(theta)
      );
      camera.lookAt(0, 1, 0);
    };
    updateCameraFromOrbit();

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.cursor = "grab";
    renderer.domElement.style.touchAction = "none";
    mount.innerHTML = "";
    mount.appendChild(renderer.domElement);

    // Lighting — soft ambient + directional "sunlight" for depth & shadow
    const ambient = new THREE.AmbientLight(0xffffff, 0.65);
    scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.9);
    dirLight.position.set(14, 22, 10);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(2048, 2048);
    dirLight.shadow.camera.left = -20;
    dirLight.shadow.camera.right = 20;
    dirLight.shadow.camera.top = 20;
    dirLight.shadow.camera.bottom = -20;
    scene.add(dirLight);

    const fillLight = new THREE.DirectionalLight(0x9fc6c4, 0.3);
    fillLight.position.set(-10, 8, -10);
    scene.add(fillLight);

    // Floor
    const floorW = COLS * CELL;
    const floorD = ROWS * CELL;
    const floorGeo = new THREE.PlaneGeometry(floorW, floorD);
    const floorMat = new THREE.MeshStandardMaterial({ color: 0xf7f8f7, roughness: 0.9 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Grid lines (subtle)
    const gridHelper = new THREE.GridHelper(Math.max(floorW, floorD), Math.max(COLS, ROWS), 0xd5dbd9, 0xe3e7e5);
    gridHelper.position.y = 0.01;
    scene.add(gridHelper);

    // Walls — extruded boxes wherever GRID === 1. Raised a bit taller for a more
    // enclosed feel, but still open-topped so the angled camera can see inside rooms.
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xc9d2cf, roughness: 0.85 });
    const wallHeight = 2.0;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (GRID[r][c] === 1) {
          const { x, z } = worldPos(r, c);
          const wallGeo = new THREE.BoxGeometry(CELL * 0.96, wallHeight, CELL * 0.96);
          const wall = new THREE.Mesh(wallGeo, wallMat);
          wall.position.set(x, wallHeight / 2, z);
          wall.castShadow = true;
          wall.receiveShadow = true;
          scene.add(wall);
        }
      }
    }

    // Room floor tiles (visual distinction + label anchor) + labels + furniture
    const roomMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
    const roomMeshes = {};
    const safeFloor = FLOORS[floor] ? floor : 1;
    const currentRooms = FLOORS[safeFloor].rooms;
    const roomCellKeys = new Set(currentRooms.map((rm) => `${rm.row},${rm.col}`));

    currentRooms.forEach((room) => {
      const { x, z } = worldPos(room.row, room.col);
      const tileGeo = new THREE.BoxGeometry(CELL * 0.9, 0.06, CELL * 0.9);
      const tile = new THREE.Mesh(tileGeo, roomMat.clone());
      tile.position.set(x, 0.03, z);
      tile.receiveShadow = true;
      tile.userData = { kind: "room", roomId: room.id, row: room.row, col: room.col };
      scene.add(tile);
      roomMeshes[room.id] = tile;
      floorTilesRef.current.push(tile);

      // Sprite-based text label floating above the tile
      const label = makeTextSprite(room.label, "#1A1D1F", "#FFFFFF");
      label.position.set(x, 1.05, z);
      scene.add(label);

      // Room-specific furniture, scaled to fit within the cell and pushed
      // slightly toward the back/side of the room so it never blocks the
      // robot's path through the corridor-facing edge of the room.
      const furniture = buildFurniture(roomType(room));
      const furnitureScale = (CELL * 0.9) / 1.6; // normalize footprint to room size
      furniture.scale.setScalar(furnitureScale * 0.62);
      furniture.position.set(x, 0.06, z);
      scene.add(furniture);
    });
    roomMeshesRef.current = roomMeshes;

    // Invisible-but-raycastable tiles over plain corridor cells (walkable,
    // not a labeled room) so the user can click an empty corridor to drop
    // a manual obstacle there.
    const corridorHitMat = new THREE.MeshBasicMaterial({ visible: false });
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (GRID[r][c] === 0 && !roomCellKeys.has(`${r},${c}`)) {
          const { x, z } = worldPos(r, c);
          const hitGeo = new THREE.PlaneGeometry(CELL * 0.95, CELL * 0.95);
          const hitTile = new THREE.Mesh(hitGeo, corridorHitMat);
          hitTile.rotation.x = -Math.PI / 2;
          hitTile.position.set(x, 0.08, z);
          hitTile.userData = { kind: "corridor", row: r, col: c };
          scene.add(hitTile);
          floorTilesRef.current.push(hitTile);
        }
      }
    }

    // Robot — built from primitives: body cylinder + head sphere + direction nub
    const robotGroup = new THREE.Group();
    const bodyGeo = new THREE.CylinderGeometry(0.55, 0.62, 1.05, 24);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x0f7173, roughness: 0.4, metalness: 0.15 });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.62;
    body.castShadow = true;
    robotGroup.add(body);

    const headGeo = new THREE.SphereGeometry(0.34, 24, 24);
    const headMat = new THREE.MeshStandardMaterial({ color: 0xfafaf8, roughness: 0.3 });
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.y = 1.32;
    head.castShadow = true;
    robotGroup.add(head);

    // Sensor band — a thin glowing ring around the head that pulses faster
    // and brighter while HANBEE is "thinking" (planning a route or handling
    // an obstacle), giving a visible signal that it's actively processing.
    const sensorGeo = new THREE.TorusGeometry(0.36, 0.025, 10, 32);
    const sensorMat = new THREE.MeshStandardMaterial({ color: 0x0f7173, emissive: 0x0f7173, emissiveIntensity: 0.6, roughness: 0.3 });
    const sensor = new THREE.Mesh(sensorGeo, sensorMat);
    sensor.position.y = 1.32;
    sensor.rotation.x = Math.PI / 2.3;
    robotGroup.add(sensor);
    robotSensorRef.current = sensor;

    // Direction indicator — a small nub showing heading, placed toward +Z initially
    const nubGeo = new THREE.ConeGeometry(0.13, 0.3, 12);
    const nubMat = new THREE.MeshStandardMaterial({ color: 0xff6b5c });
    const nub = new THREE.Mesh(nubGeo, nubMat);
    nub.position.set(0, 1.32, 0.42);
    nub.rotation.x = Math.PI / 2;
    robotGroup.add(nub);

    // Soft glow ring at base
    const ringGeo = new THREE.RingGeometry(0.65, 0.85, 32);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x0f7173, transparent: true, opacity: 0.35, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    robotGroup.add(ring);

    const startPos = worldPos(robotGridPos.row, robotGridPos.col);
    robotGroup.position.set(startPos.x, 0, startPos.z);
    robotGroup.rotation.y = targetHeadingRef.current;
    scene.add(robotGroup);
    robotRef.current = robotGroup;

    // Dynamic obstacle mesh — hidden until activated
    const obsGeo = new THREE.BoxGeometry(0.9, 0.9, 0.9);
    const obsMat = new THREE.MeshStandardMaterial({ color: 0xff6b5c, roughness: 0.5 });
    const obsMesh = new THREE.Mesh(obsGeo, obsMat);
    const obsPos = worldPos(DYNAMIC_OBSTACLE.row, DYNAMIC_OBSTACLE.col);
    obsMesh.position.set(obsPos.x, 0.45, obsPos.z);
    obsMesh.visible = false;
    obsMesh.castShadow = true;
    scene.add(obsMesh);
    obstacleMeshRef.current = obsMesh;

    sceneRef.current = { scene, camera, renderer };

    // Render loop — also smoothly lerps the robot's rotation toward its target heading
    let pulseT = 0;
    const animate = () => {
      frameRef.current = requestAnimationFrame(animate);
      ring.rotation.z += 0.01;
      updateCameraFromOrbit();

      const r = robotRef.current;
      if (r) {
        const target = targetHeadingRef.current;
        // Shortest-path angle lerp so it doesn't spin the long way around
        let delta = target - r.rotation.y;
        delta = ((delta + Math.PI) % (Math.PI * 2)) - Math.PI;
        r.rotation.y += delta * 0.18;
      }

      // Sensor "thinking" pulse — faster and brighter while planning/handling
      // an obstacle, slow and calm otherwise, so the pause before movement
      // reads as deliberate processing rather than dead time. "Blocked" gets
      // a steady solid-red alert instead of a pulse, since it's not actively
      // working on the problem — it's stopped and waiting on the operator.
      const sensor = robotSensorRef.current;
      if (sensor) {
        const s = statusRef.current;
        const isThinking = s === "planning" || s === "obstacle";
        const isBlocked = s === "blocked";
        pulseT += isThinking ? 0.14 : 0.035;
        const wave = (Math.sin(pulseT) + 1) / 2; // 0..1
        if (isBlocked) {
          sensor.material.emissiveIntensity = 1.1;
        } else {
          sensor.material.emissiveIntensity = isThinking ? 0.5 + wave * 1.1 : 0.45 + wave * 0.25;
        }
        const sensorColor = isBlocked ? 0xc0392b : s === "obstacle" ? 0xff6b5c : 0x0f7173;
        sensor.material.color.set(sensorColor);
        sensor.material.emissive.set(sensorColor);
      }

      renderer.render(scene, camera);
    };
    animate();

    // ---- Manual orbit controls: drag to rotate, wheel/pinch to zoom ----
    const dom = renderer.domElement;
    const pointerState = pointerStateRef.current;

    const raycaster = new THREE.Raycaster();
    const pointerNDC = new THREE.Vector2();

    const handleRaycastClick = (clientX, clientY) => {
      const rect = dom.getBoundingClientRect();
      pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNDC, camera);
      const hits = raycaster.intersectObjects(floorTilesRef.current, false);
      if (hits.length === 0) return;
      const hit = hits[0].object;
      const { kind, roomId, row, col } = hit.userData;
      if (kind === "room" && onRoomClickRef.current) {
        onRoomClickRef.current(roomId);
      } else if (kind === "corridor" && onTileClickRef.current) {
        onTileClickRef.current(row, col);
      }
    };

    const onPointerDown = (e) => {
      pointerState.dragging = true;
      pointerState.lastX = e.clientX;
      pointerState.lastY = e.clientY;
      pointerState.totalMove = 0;
      dom.style.cursor = "grabbing";
    };
    const onPointerMove = (e) => {
      // Hover affordance: lightly highlight the room tile under the cursor
      // even when not dragging, so it's clear rooms are clickable.
      if (!pointerState.dragging) {
        const rect = dom.getBoundingClientRect();
        pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNDC, camera);
        const hits = raycaster.intersectObjects(floorTilesRef.current, false);
        const hoveredId = hits.length > 0 && hits[0].object.userData.kind === "room" ? hits[0].object.userData.roomId : null;
        if (hoveredId !== hoverRoomIdRef.current) {
          // Restore previous hover tile color via the highlight effect's own logic on next pass
          if (hoverRoomIdRef.current && roomMeshesRef.current[hoverRoomIdRef.current]) {
            roomMeshesRef.current[hoverRoomIdRef.current].scale.set(1, 1, 1);
          }
          if (hoveredId && roomMeshesRef.current[hoveredId]) {
            roomMeshesRef.current[hoveredId].scale.set(1, 1.6, 1);
          }
          hoverRoomIdRef.current = hoveredId;
          dom.style.cursor = hoveredId ? "pointer" : "grab";
        }
        return;
      }
      if (!pointerState.dragging) return;
      const dx = e.clientX - pointerState.lastX;
      const dy = e.clientY - pointerState.lastY;
      pointerState.lastX = e.clientX;
      pointerState.lastY = e.clientY;
      pointerState.totalMove += Math.abs(dx) + Math.abs(dy);
      const orbitS = orbitStateRef.current;
      orbitS.theta -= dx * 0.0055;
      orbitS.phi -= dy * 0.0055;
      // Clamp vertical angle so the camera can't flip under the floor or go flat
      orbitS.phi = Math.max(0.25, Math.min(1.45, orbitS.phi));
    };
    const onPointerUp = (e) => {
      const wasMinimalMove = pointerState.totalMove < 10;
      pointerState.dragging = false;
      dom.style.cursor = "grab";
      if (wasMinimalMove) {
        handleRaycastClick(e.clientX, e.clientY);
      }
    };
    const onWheel = (e) => {
      e.preventDefault();
      const orbitS = orbitStateRef.current;
      orbitS.radius += e.deltaY * 0.02;
      orbitS.radius = Math.max(10, Math.min(42, orbitS.radius));
    };

    // Touch pinch-to-zoom support (two-finger only). Single-finger tap/drag is
    // handled exclusively via Pointer Events below — binding both pointer AND
    // touch listeners for single-touch caused conflicting/duplicate state
    // updates, which is why room clicks weren't registering reliably on phones.
    const getTouchDist = (touches) => {
      const dx = touches[0].clientX - touches[1].clientX;
      const dy = touches[0].clientY - touches[1].clientY;
      return Math.sqrt(dx * dx + dy * dy);
    };
    const onTouchStart = (e) => {
      if (e.touches.length === 2) {
        pointerState.dragging = false;
        pointerState.pinchDist = getTouchDist(e.touches);
      }
    };
    const onTouchMove = (e) => {
      if (e.touches.length === 2 && pointerState.pinchDist !== null) {
        const newDist = getTouchDist(e.touches);
        const delta = pointerState.pinchDist - newDist;
        pointerState.pinchDist = newDist;
        const orbitS = orbitStateRef.current;
        orbitS.radius += delta * 0.05;
        orbitS.radius = Math.max(10, Math.min(42, orbitS.radius));
        e.preventDefault();
      }
    };
    const onTouchEnd = (e) => {
      if (e.touches.length < 2) {
        pointerState.pinchDist = null;
      }
    };

    dom.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    dom.addEventListener("wheel", onWheel, { passive: false });
    dom.addEventListener("touchstart", onTouchStart, { passive: true });
    dom.addEventListener("touchmove", onTouchMove, { passive: false });
    dom.addEventListener("touchend", onTouchEnd);

    // Resize handling
    const handleResize = () => {
      if (!mount) return;
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(mount);

    return () => {
      cancelAnimationFrame(frameRef.current);
      resizeObserver.disconnect();
      dom.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      dom.removeEventListener("wheel", onWheel);
      dom.removeEventListener("touchstart", onTouchStart);
      dom.removeEventListener("touchmove", onTouchMove);
      dom.removeEventListener("touchend", onTouchEnd);
      renderer.dispose();
      if (mount) mount.innerHTML = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [floor]);
  useEffect(() => {
    const robot = robotRef.current;
    if (!robot) return;
    const { x, z } = worldPos(robotGridPos.row, robotGridPos.col);
    robot.position.x = x;
    robot.position.z = z;
  }, [robotGridPos]);

  useEffect(() => {
    if (targetHeading === null || targetHeading === undefined) return;
    targetHeadingRef.current = targetHeading;
  }, [targetHeading]);

  // ---- Toggle obstacle visibility ----
  useEffect(() => {
    if (obstacleMeshRef.current) {
      obstacleMeshRef.current.visible = obstacleActive;
    }
  }, [obstacleActive]);

  // ---- Sync manually-placed obstacles (user clicks on corridor tiles) ----
  useEffect(() => {
    const scene = sceneRef.current?.scene;
    if (!scene) return;
    const meshMap = manualObstacleMeshesRef.current;
    const desiredKeys = new Set(manualObstacles.map((o) => `${o.row},${o.col}`));

    // Remove meshes no longer in the list
    Object.keys(meshMap).forEach((key) => {
      if (!desiredKeys.has(key)) {
        scene.remove(meshMap[key]);
        meshMap[key].geometry.dispose();
        meshMap[key].material.dispose();
        delete meshMap[key];
      }
    });

    // Add meshes for any new obstacle
    manualObstacles.forEach(({ row, col }) => {
      const key = `${row},${col}`;
      if (meshMap[key]) return;
      const { x, z } = worldPos(row, col);
      const geo = new THREE.BoxGeometry(0.85, 0.85, 0.85);
      const mat = new THREE.MeshStandardMaterial({ color: 0xff6b5c, roughness: 0.5 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, 0.43, z);
      mesh.castShadow = true;
      scene.add(mesh);
      meshMap[key] = mesh;
    });
  }, [manualObstacles]);

  // ---- Highlight target room + completed rooms ----
  useEffect(() => {
    const meshes = roomMeshesRef.current;
    Object.entries(meshes).forEach(([id, mesh]) => {
      const isTarget = id === currentTargetRoom;
      const isDone = completedRoomIds.includes(id);
      if (isTarget) {
        mesh.material.color.set(0x0f7173);
      } else if (isDone) {
        mesh.material.color.set(0xd9f0ea);
      } else {
        mesh.material.color.set(0xffffff);
      }
    });
  }, [currentTargetRoom, completedRoomIds]);

  return <div ref={mountRef} style={{ width: "100%", height: "100%", borderRadius: 14, overflow: "hidden" }} />;
}

// Helper: canvas-based text sprite for floating room labels
function makeTextSprite(text, color, bg) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const fontSize = 42;
  ctx.font = `600 ${fontSize}px Inter, sans-serif`;
  const padding = 20;
  const textWidth = ctx.measureText(text).width;
  canvas.width = textWidth + padding * 2;
  canvas.height = fontSize + padding * 1.3;

  ctx.font = `600 ${fontSize}px Inter, sans-serif`;
  ctx.fillStyle = bg;
  roundRect(ctx, 0, 0, canvas.width, canvas.height, 16);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.textBaseline = "middle";
  ctx.fillText(text, padding, canvas.height / 2 + 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  const spriteMat = new THREE.SpriteMaterial({ map: texture, depthTest: false });
  const sprite = new THREE.Sprite(spriteMat);
  const scale = 0.011;
  sprite.scale.set(canvas.width * scale, canvas.height * scale, 1);
  return sprite;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Convert a grid-step direction into a Y rotation (radians) for the robot to face.
function headingFromStep(from, to) {
  const dRow = to.row - from.row;
  const dCol = to.col - from.col;
  if (dRow === -1) return Math.PI;       // moving up (north) -> face -Z
  if (dRow === 1) return 0;               // moving down (south) -> face +Z
  if (dCol === -1) return -Math.PI / 2;   // moving left (west)
  if (dCol === 1) return Math.PI / 2;     // moving right (east)
  return 0;
}

// ---------------------------------------------------------------------------
// SIMULATION TAB (3D)
// ---------------------------------------------------------------------------

function SimulationTab3D() {
  const [floor, setFloor] = useState(1);
  const [robotGridPos, setRobotGridPos] = useState({ row: 7, col: 13 });
  const [heading, setHeading] = useState(Math.PI / 2);
  const [currentTask, setCurrentTask] = useState(null);
  const [status, setStatus] = useState("idle");
  const [battery, setBattery] = useState(94);
  const [log, setLog] = useState([
    { t: "09:00:02", msg: "SYSTEM ONLINE — FLOOR 1 MAP LOADED" },
    { t: "09:00:03", msg: "STANDBY AT CHARGING BAY" },
  ]);
  const [path, setPath] = useState([]);
  const [obstacleActive, setObstacleActive] = useState(false);
  const [completedTasks, setCompletedTasks] = useState([]);
  const [manualObstacles, setManualObstacles] = useState([]); // [{row, col}]
  const [showHint, setShowHint] = useState(true);
  const animRef = useRef(null);
  const manualObstaclesRef = useRef([]);
  const robotGridPosRef = useRef(robotGridPos);
  const statusRefForUi = useRef("idle");

  useEffect(() => { manualObstaclesRef.current = manualObstacles; }, [manualObstacles]);
  useEffect(() => { robotGridPosRef.current = robotGridPos; }, [robotGridPos]);
  useEffect(() => { statusRefForUi.current = status; }, [status]);
  useEffect(() => {
    const timer = setTimeout(() => setShowHint(false), 6000);
    return () => clearTimeout(timer);
  }, []);

  const floorRooms = FLOORS[floor].rooms;
  const floorTasks = FLOORS[floor].tasks;
  const baseRoom = floorRooms.find((r) => r.type === "base") || floorRooms[floorRooms.length - 1];

  const addLog = useCallback((msg) => {
    const t = new Date().toLocaleTimeString("en-IN", { hour12: false });
    setLog((prev) => [...prev.slice(-7), { t, msg }]);
  }, []);

  const currentTargetRoomId = currentTask ? currentTask.room : null;
  const completedRoomIds = completedTasks
    .map((tid) => floorTasks.find((t) => t.id === tid)?.room)
    .filter(Boolean);

  const switchFloor = useCallback((newFloor) => {
    if (newFloor === floor || status === "moving" || status === "planning") return;
    setFloor(newFloor);
    const newBase = FLOORS[newFloor].rooms.find((r) => r.type === "base") || FLOORS[newFloor].rooms[FLOORS[newFloor].rooms.length - 1];
    setRobotGridPos({ row: newBase.row, col: newBase.col });
    setCurrentTask(null);
    setStatus("idle");
    setPath([]);
    setObstacleActive(false);
    setCompletedTasks([]);
    setManualObstacles([]);
    setLog([
      { t: new Date().toLocaleTimeString("en-IN", { hour12: false }), msg: `SWITCHED TO FLOOR ${newFloor} — MAP LOADED` },
      { t: new Date().toLocaleTimeString("en-IN", { hour12: false }), msg: "STANDBY AT CHARGING BAY" },
    ]);
  }, [floor, status]);

  const resetSimulation = useCallback(() => {
    if (animRef.current) clearTimeout(animRef.current);
    setRobotGridPos({ row: baseRoom.row, col: baseRoom.col });
    setHeading(Math.PI / 2);
    setCurrentTask(null);
    setStatus("idle");
    setPath([]);
    setObstacleActive(false);
    setCompletedTasks([]);
    setManualObstacles([]);
    setBattery(94);
    setLog([
      { t: new Date().toLocaleTimeString("en-IN", { hour12: false }), msg: "SIMULATION RESET" },
      { t: new Date().toLocaleTimeString("en-IN", { hour12: false }), msg: "STANDBY AT CHARGING BAY" },
    ]);
  }, [baseRoom]);

  const runTask = useCallback((task) => {
    if (status === "moving" || status === "planning") return;
    const room = floorRooms.find((r) => r.id === task.room);
    if (!room) return;

    setCurrentTask(task);
    setStatus("planning");
    addLog(`TASK RECEIVED: ${task.label.toUpperCase()}`);

    setTimeout(() => {
      const computedPath = findPath(GRID, robotGridPos, { row: room.row, col: room.col }, manualObstaclesRef.current);
      if (!computedPath || computedPath.length < 2) {
        addLog("ROUTE BLOCKED — NO PATH TO DESTINATION");
        setStatus("blocked");
        return;
      }
      setPath(computedPath);
      setStatus("moving");
      addLog(`ROUTE PLANNED — ${computedPath.length} WAYPOINTS`);
    }, 700);
  }, [robotGridPos, status, addLog, floorRooms]);

  // Recomputes a path to whatever room currentTask points to, using the given
  // obstacle list. Used both by the "Clear obstacles and retry" button and
  // automatically whenever an obstacle is removed while status is "blocked",
  // so the robot doesn't sit stuck until the operator re-picks the task.
  const retryRoute = useCallback((obstaclesForPath) => {
    if (!currentTask) {
      setStatus("idle");
      return;
    }
    const room = floorRooms.find((r) => r.id === currentTask.room);
    if (!room) {
      setStatus("idle");
      return;
    }
    setStatus("planning");
    setTimeout(() => {
      const computedPath = findPath(GRID, robotGridPosRef.current, { row: room.row, col: room.col }, obstaclesForPath);
      if (!computedPath || computedPath.length < 2) {
        addLog("STILL NO PATH — CHECK FLOOR LAYOUT");
        setStatus("blocked");
        return;
      }
      setPath(computedPath);
      setStatus("moving");
      addLog(`ROUTE PLANNED — ${computedPath.length} WAYPOINTS`);
    }, 500);
  }, [currentTask, floorRooms, addLog]);

  const handleRoomClick = useCallback((roomId) => {
    setShowHint(false);
    const task = floorTasks.find((t) => t.room === roomId);
    if (task) {
      runTask(task);
    } else {
      // Room has no preset task — still let HANBEE travel there directly.
      const room = floorRooms.find((r) => r.id === roomId);
      if (!room || status === "moving" || status === "planning") return;
      setCurrentTask({ id: `visit-${roomId}`, room: roomId, label: `Visit — ${room.label}` });
      setStatus("planning");
      addLog(`DESTINATION SET: ${room.label.toUpperCase()}`);
      setTimeout(() => {
        const computedPath = findPath(GRID, robotGridPos, { row: room.row, col: room.col }, manualObstaclesRef.current);
        if (!computedPath || computedPath.length < 2) {
          addLog("ROUTE BLOCKED — NO PATH TO DESTINATION");
          setStatus("blocked");
          return;
        }
        setPath(computedPath);
        setStatus("moving");
        addLog(`ROUTE PLANNED — ${computedPath.length} WAYPOINTS`);
      }, 700);
    }
  }, [floorTasks, floorRooms, robotGridPos, status, addLog, runTask]);

  const handleTileClick = useCallback((row, col) => {
    setShowHint(false);
    const robotHere = robotGridPosRef.current.row === row && robotGridPosRef.current.col === col;
    if (robotHere) return;
    setManualObstacles((prev) => {
      const exists = prev.some((o) => o.row === row && o.col === col);
      if (exists) {
        const updated = prev.filter((o) => !(o.row === row && o.col === col));
        addLog(`OBSTACLE CLEARED AT (${row},${col})`);
        // If HANBEE was stuck waiting on a clear path, automatically retry
        // the route now rather than leaving it stalled until the operator
        // re-picks the task.
        if (statusRefForUi.current === "blocked") {
          retryRoute(updated);
        }
        return updated;
      }
      addLog(`OBSTACLE PLACED AT (${row},${col}) BY OPERATOR`);
      return [...prev, { row, col }];
    });
  }, [addLog, retryRoute]);

  useEffect(() => {
    if (status !== "moving" || path.length < 2) return;
    let step = 1;
    let cancelled = false;

    const advance = () => {
      if (cancelled || step >= path.length) return;
      const prev = path[step - 1];
      const next = path[step];

      const manualHit = manualObstaclesRef.current.find((o) => o.row === next.row && o.col === next.col);
      const scriptedHit =
        !obstacleActive &&
        path.length > 6 &&
        step === Math.floor(path.length / 2) &&
        Math.abs(next.row - DYNAMIC_OBSTACLE.row) <= 1 &&
        Math.abs(next.col - DYNAMIC_OBSTACLE.col) <= 2;

      if (manualHit || scriptedHit) {
        setObstacleActive(scriptedHit || obstacleActive);
        setStatus("obstacle");
        addLog(manualHit ? "OBSTACLE DETECTED — OPERATOR-PLACED BLOCKAGE" : "OBSTACLE DETECTED — TROLLEY IN CORRIDOR");
        setTimeout(() => {
          const allBlocked = [...manualObstaclesRef.current, ...(scriptedHit ? [DYNAMIC_OBSTACLE] : [])];
          const rerouted = findPath(GRID, prev, path[path.length - 1], allBlocked);
          if (rerouted) {
            setPath((prevPath) => [...prevPath.slice(0, step), ...rerouted]);
            addLog("REROUTED AROUND OBSTACLE — RESUMING");
            setStatus("moving");
          } else {
            // No detour exists at all — stop cleanly instead of silently
            // retrying the same blocked step forever.
            addLog("ROUTE BLOCKED — NO ALTERNATE PATH AVAILABLE");
            setStatus("blocked");
            setPath([]);
          }
        }, 1100);
        return;
      }

      setHeading(headingFromStep(prev, next));
      setRobotGridPos(next);
      step += 1;

      if (step >= path.length) {
        setStatus("arrived");
        addLog("ARRIVED — TASK COMPLETE");
        setObstacleActive(false);
        setBattery((b) => Math.max(8, b - (3 + Math.floor(Math.random() * 3))));
        setCompletedTasks((prevC) => (currentTask ? [...prevC, currentTask.id] : prevC));
        setTimeout(() => {
          setStatus("idle");
          setCurrentTask(null);
          setPath([]);
        }, 1600);
      } else {
        animRef.current = setTimeout(advance, 340);
      }
    };

    animRef.current = setTimeout(advance, 340);
    return () => {
      cancelled = true;
      clearTimeout(animRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, path]);

  const statusColor = {
    idle: "#0F7173", planning: "#0F7173", moving: "#0F7173",
    obstacle: "#FF6B5C", arrived: "#2E9E6B", blocked: "#C0392B",
  }[status];

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12, marginBottom: 18 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <span className="mono" style={{ fontSize: 11, color: "#6B7280", letterSpacing: "0.02em" }}>{FLOORS[floor].name.toUpperCase()} · 3D VIEW</span>
          <div style={{ display: "flex", gap: 4, background: "#F0F1EF", borderRadius: 9, padding: 3 }}>
            {[1, 2].map((f) => (
              <button
                key={f}
                onClick={() => switchFloor(f)}
                disabled={status === "moving" || status === "planning"}
                style={{
                  padding: "5px 12px", borderRadius: 6, border: "none", cursor: "pointer",
                  background: floor === f ? "#0F7173" : "transparent",
                  color: floor === f ? "#FFFFFF" : "#6B7280",
                  fontSize: 11.5, fontWeight: 600, opacity: (status === "moving" || status === "planning") && floor !== f ? 0.4 : 1,
                }}
              >
                Floor {f}
              </button>
            ))}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <button
            onClick={resetSimulation}
            disabled={status === "moving" || status === "planning"}
            style={{
              display: "flex", alignItems: "center", gap: 5,
              padding: "5px 11px", borderRadius: 7, cursor: "pointer",
              border: "1px solid #E8ECEB", background: "#FFFFFF", color: "#6B7280",
              fontSize: 11, fontWeight: 600,
              opacity: (status === "moving" || status === "planning") ? 0.4 : 1,
            }}
          >
            <RotateCcw size={12} />
            Reset
          </button>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <Battery size={16} color={battery < 25 ? "#FF6B5C" : "#0F7173"} />
            <span className="mono" style={{ fontSize: 13, fontWeight: 600, color: battery < 25 ? "#FF6B5C" : "#1A1D1F" }}>{battery}%</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: statusColor, display: "inline-block", animation: status === "obstacle" ? "pulse-ring-alert 1.4s infinite" : "pulse-ring 1.8s infinite" }} />
            <span className="mono" style={{ fontSize: 11, fontWeight: 600, color: statusColor, letterSpacing: "0.03em" }}>{STATUS_MESSAGES[status]}</span>
          </div>
        </div>
      </div>

      <div style={{ display: "flex", gap: 24, flexWrap: "wrap", alignItems: "flex-start" }}>
        {/* 3D viewport */}
        <div style={{ flex: "1 1 600px", background: "#FFFFFF", border: "1px solid #E8ECEB", borderRadius: 16, padding: 16, minWidth: 320 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 12, flexWrap: "wrap", gap: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: "#6B7280", textTransform: "uppercase", letterSpacing: "0.04em" }}>3D Floor View</span>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              {currentTask && (
                <span className="mono" style={{ fontSize: 11, color: "#0F7173", fontWeight: 600 }}>
                  TARGET: {floorRooms.find((r) => r.id === currentTask.room)?.label.toUpperCase()}
                </span>
              )}
              {status === "blocked" && (
                <button
                  onClick={() => {
                    setManualObstacles([]);
                    addLog("OBSTACLES CLEARED — RETRYING ROUTE");
                    retryRoute([]);
                  }}
                  style={{ fontSize: 10.5, fontWeight: 600, color: "#0F7173", background: "#F0F7F6", border: "1px solid #BFE0DC", borderRadius: 6, padding: "4px 8px", cursor: "pointer" }}
                >
                  Clear obstacles and retry
                </button>
              )}
              {manualObstacles.length > 0 && status !== "blocked" && (
                <button
                  onClick={() => { setManualObstacles([]); addLog("ALL OPERATOR OBSTACLES CLEARED"); }}
                  style={{ fontSize: 10.5, fontWeight: 600, color: "#FF6B5C", background: "#FFF1EF", border: "1px solid #FFD4CE", borderRadius: 6, padding: "4px 8px", cursor: "pointer" }}
                >
                  Clear {manualObstacles.length} obstacle{manualObstacles.length > 1 ? "s" : ""}
                </button>
              )}
            </div>
          </div>
          <div style={{ width: "100%", height: 440, background: "#EEF1F0", borderRadius: 12, position: "relative", overflow: "hidden" }}>
            <ThreeScene
              robotGridPos={robotGridPos}
              targetHeading={heading}
              obstacleActive={obstacleActive}
              currentTargetRoom={currentTargetRoomId}
              completedRoomIds={completedRoomIds}
              floor={floor}
              onRoomClick={handleRoomClick}
              onTileClick={handleTileClick}
              manualObstacles={manualObstacles}
              status={status}
            />
            <div
              style={{
                position: "absolute", top: 14, left: 14, right: 14,
                display: "flex", justifyContent: "center", pointerEvents: "none",
                opacity: showHint ? 1 : 0,
                transform: showHint ? "translateY(0)" : "translateY(-6px)",
                transition: "opacity 0.5s ease, transform 0.5s ease",
              }}
            >
              <div style={{
                display: "flex", alignItems: "center", gap: 8,
                background: "rgba(19,23,26,0.88)", color: "#FAFAF8",
                padding: "9px 16px", borderRadius: 999, fontSize: 12, fontWeight: 500,
                boxShadow: "0 4px 14px rgba(0,0,0,0.18)", backdropFilter: "blur(2px)",
              }}>
                <MousePointerClick size={14} color="#7FB8B5" />
                <span>Click a room to send HANBEE, or tap a corridor to test obstacle avoidance</span>
              </div>
            </div>
          </div>
          <div style={{ marginTop: 10, fontSize: 11, color: "#9CA3AF" }}>
            Drag to rotate · scroll/pinch to zoom · click a room to send HANBEE · click a corridor to drop an obstacle
          </div>
        </div>

        {/* Right console — unchanged from 2D version */}
        <div style={{ flex: "1 1 320px", display: "flex", flexDirection: "column", gap: 16, minWidth: 280 }}>
          <div style={{ background: "#FFFFFF", border: "1px solid #E8ECEB", borderRadius: 16, padding: 18 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: "#6B7280", textTransform: "uppercase", letterSpacing: "0.04em", marginBottom: 12 }}>
              Assign a task
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {floorTasks.map((task) => {
                const Icon = task.icon;
                const done = completedTasks.includes(task.id);
                const active = currentTask?.id === task.id;
                return (
                  <button
                    key={task.id}
                    className="task-btn"
                    onClick={() => runTask(task)}
                    disabled={status === "moving" || status === "planning" || status === "obstacle"}
                    style={{
                      display: "flex", alignItems: "center", gap: 10,
                      padding: "10px 12px", borderRadius: 10,
                      border: `1.5px solid ${active ? "#0F7173" : "#E8ECEB"}`,
                      background: active ? "#F0F7F6" : "#FFFFFF",
                      cursor: "pointer", textAlign: "left",
                    }}
                  >
                    {done ? <CheckCircle2 size={16} color="#2E9E6B" /> : <Icon size={16} color="#6B7280" />}
                    <span style={{ fontSize: 13, fontWeight: 500, color: done ? "#2E9E6B" : "#1A1D1F" }}>{task.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ background: "#13171A", border: "1px solid #1F2426", borderRadius: 16, padding: 18, flex: 1, minHeight: 200 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
              <Activity size={14} color="#0F7173" />
              <span className="mono" style={{ fontSize: 11, fontWeight: 600, color: "#7FB8B5", letterSpacing: "0.05em" }}>LIVE TELEMETRY</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
              {log.map((entry, i) => (
                <div key={i} className="log-line mono" style={{ fontSize: 11.5, color: i === log.length - 1 ? "#E8ECEB" : "#5C6566", lineHeight: 1.5 }}>
                  <span style={{ color: "#3D4548" }}>{entry.t}</span>{"  "}{entry.msg}
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: "flex", gap: 10 }}>
            <StatCard icon={CheckCircle2} label="Tasks done" value={`${completedTasks.length}/${floorTasks.length}`} />
            <StatCard icon={Battery} label="Battery" value={`${battery}%`} />
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, label, value }) {
  return (
    <div style={{ flex: 1, background: "#FFFFFF", border: "1px solid #E8ECEB", borderRadius: 14, padding: "14px 16px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
        <Icon size={13} color="#0F7173" />
        <span style={{ fontSize: 10.5, color: "#9CA3AF", textTransform: "uppercase", letterSpacing: "0.04em", fontWeight: 600 }}>{label}</span>
      </div>
      <div className="mono" style={{ fontSize: 19, fontWeight: 700, color: "#1A1D1F" }}>{value}</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// ROI CALCULATOR TAB (same logic as the 2D build)
// ---------------------------------------------------------------------------

const TASK_MINUTES = 6;
const HANBEE_OFFLOAD_RATE = 0.45;
const AVG_HOURLY_WAGE = 180;
const HANBEE_MONTHLY_COST = 25000;

function RoiCalculatorTab() {
  const [staffCount, setStaffCount] = useState(12);
  const [tasksPerStaffPerDay, setTasksPerStaffPerDay] = useState(15);
  const [shiftsPerDay, setShiftsPerDay] = useState(2);

  const results = useMemo(() => {
    const totalDailyTasks = staffCount * tasksPerStaffPerDay * (shiftsPerDay / 2);
    const offloadedTasks = totalDailyTasks * HANBEE_OFFLOAD_RATE;
    const minutesSavedPerDay = offloadedTasks * TASK_MINUTES;
    const hoursSavedPerDay = minutesSavedPerDay / 60;
    const hoursSavedPerMonth = hoursSavedPerDay * 30;
    const monthlySavings = hoursSavedPerMonth * AVG_HOURLY_WAGE;
    const netMonthlySavings = monthlySavings - HANBEE_MONTHLY_COST;
    const paybackMonths = HANBEE_MONTHLY_COST > 0 ? Math.max(0.1, HANBEE_MONTHLY_COST / Math.max(monthlySavings, 1)) : 0;
    return {
      totalDailyTasks: Math.round(totalDailyTasks),
      offloadedTasks: Math.round(offloadedTasks),
      hoursSavedPerDay: hoursSavedPerDay.toFixed(1),
      hoursSavedPerMonth: Math.round(hoursSavedPerMonth),
      monthlySavings: Math.round(monthlySavings),
      netMonthlySavings: Math.round(netMonthlySavings),
      paybackMonths: paybackMonths.toFixed(1),
    };
  }, [staffCount, tasksPerStaffPerDay, shiftsPerDay]);

  return (
    <div>
      <div style={{ marginBottom: 18 }}>
        <span className="mono" style={{ fontSize: 11, color: "#6B7280", letterSpacing: "0.02em" }}>WORKLOAD OFFLOAD ESTIMATE · HOSPITAL FLOOR</span>
      </div>
      <div style={{ display: "flex", gap: 24, flexWrap: "wrap", alignItems: "flex-start" }}>
        <div style={{ flex: "1 1 340px", background: "#FFFFFF", border: "1px solid #E8ECEB", borderRadius: 16, padding: 22, minWidth: 300 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: "#6B7280", textTransform: "uppercase", letterSpacing: "0.04em", marginBottom: 18 }}>
            Your floor, your numbers
          </div>
          <SliderField icon={Users} label="Support staff on this floor" value={staffCount} min={2} max={40} step={1} onChange={setStaffCount} suffix=" staff" />
          <SliderField icon={Package} label="Delivery/round tasks per staff, per shift" value={tasksPerStaffPerDay} min={5} max={40} step={1} onChange={setTasksPerStaffPerDay} suffix=" tasks" />
          <SliderField icon={Clock} label="Shifts covered per day" value={shiftsPerDay} min={1} max={3} step={1} onChange={setShiftsPerDay} suffix={shiftsPerDay === 1 ? " shift" : " shifts"} />
          <div style={{ marginTop: 16, padding: "12px 14px", background: "#F4F6F5", borderRadius: 10, fontSize: 11.5, color: "#6B7280", lineHeight: 1.6 }}>
            Assumes HANBEE absorbs <strong style={{ color: "#0F7173" }}>{Math.round(HANBEE_OFFLOAD_RATE * 100)}%</strong> of repetitive delivery/round tasks, at ~{TASK_MINUTES} min/task, against an illustrative ₹{AVG_HOURLY_WAGE}/hr staff cost. Adjust to your actual figures before presenting externally.
          </div>
        </div>

        <div style={{ flex: "1 1 340px", display: "flex", flexDirection: "column", gap: 12, minWidth: 280 }}>
          <div style={{ background: "#13171A", borderRadius: 16, padding: 22, color: "#FAFAF8" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
              <TrendingDown size={15} color="#7FB8B5" />
              <span className="mono" style={{ fontSize: 11, fontWeight: 600, color: "#7FB8B5", letterSpacing: "0.05em" }}>ESTIMATED IMPACT</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <ResultStat label="Tasks offloaded / day" value={results.offloadedTasks} sub={`of ${results.totalDailyTasks} total`} />
              <ResultStat label="Staff hours saved / day" value={results.hoursSavedPerDay} sub="hours" />
              <ResultStat label="Hours saved / month" value={results.hoursSavedPerMonth} sub="hours" />
              <ResultStat label="Payback period" value={results.paybackMonths} sub="months" />
            </div>
          </div>
          <div style={{ background: "#F0F7F6", border: "1.5px solid #0F7173", borderRadius: 16, padding: "18px 22px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
            <div>
              <div style={{ fontSize: 11.5, color: "#0F7173", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.03em" }}>Net monthly savings</div>
              <div style={{ fontSize: 11.5, color: "#5C7A78", marginTop: 2 }}>after illustrative HANBEE cost</div>
            </div>
            <div className="mono" style={{ fontSize: 26, fontWeight: 700, color: "#0F7173", display: "flex", alignItems: "center" }}>
              <IndianRupee size={20} style={{ marginRight: 2 }} />
              {results.netMonthlySavings.toLocaleString("en-IN")}
            </div>
          </div>
          <div style={{ fontSize: 11, color: "#9CA3AF", lineHeight: 1.6, padding: "0 4px" }}>
            These figures are directional estimates for discussion, not a guaranteed outcome — actual savings depend on floor layout, task mix, and staffing model.
          </div>
        </div>
      </div>
    </div>
  );
}

function SliderField({ icon: Icon, label, value, min, max, step, onChange, suffix }) {
  return (
    <div style={{ marginBottom: 18 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
          <Icon size={14} color="#6B7280" />
          <span style={{ fontSize: 12.5, color: "#4B5563", fontWeight: 500 }}>{label}</span>
        </div>
        <span className="mono" style={{ fontSize: 13, fontWeight: 700, color: "#0F7173" }}>{value}{suffix}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} style={{ width: "100%", accentColor: "#0F7173" }} />
    </div>
  );
}

function ResultStat({ label, value, sub }) {
  return (
    <div>
      <div style={{ fontSize: 10.5, color: "#7C8688", textTransform: "uppercase", letterSpacing: "0.03em", marginBottom: 4 }}>{label}</div>
      <div className="mono" style={{ fontSize: 22, fontWeight: 700, color: "#FAFAF8", lineHeight: 1.1 }}>{value}</div>
      <div style={{ fontSize: 10.5, color: "#5C6566", marginTop: 2 }}>{sub}</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// APP WRAPPER
// ---------------------------------------------------------------------------

export default function HanbeePitchApp3D() {
  const [tab, setTab] = useState("sim");

  return (
    <div style={{ fontFamily: "'Inter', system-ui, sans-serif", background: "#FAFAF8", minHeight: "100vh", color: "#1A1D1F" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap');
        * { box-sizing: border-box; }
        .mono { font-family: 'JetBrains Mono', monospace; }
        @keyframes pulse-ring { 0% { box-shadow: 0 0 0 0 rgba(15,113,115,0.45); } 70% { box-shadow: 0 0 0 12px rgba(15,113,115,0); } 100% { box-shadow: 0 0 0 0 rgba(15,113,115,0); } }
        @keyframes pulse-ring-alert { 0% { box-shadow: 0 0 0 0 rgba(255,107,92,0.5); } 70% { box-shadow: 0 0 0 12px rgba(255,107,92,0); } 100% { box-shadow: 0 0 0 0 rgba(255,107,92,0); } }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }
        .log-line { animation: fadeIn 0.25s ease-out; }
        .task-btn { transition: all 0.15s ease; }
        .task-btn:hover:not(:disabled) { border-color: #0F7173 !important; background: #F0F7F6 !important; }
        .task-btn:disabled { opacity: 0.4; cursor: not-allowed; }
        .tab-btn { transition: all 0.15s ease; }
        input[type="range"] { height: 4px; border-radius: 4px; background: #E8ECEB; -webkit-appearance: none; }
        input[type="range"]::-webkit-slider-thumb { -webkit-appearance: none; width: 16px; height: 16px; border-radius: 50%; background: #0F7173; cursor: pointer; border: 2px solid #FAFAF8; box-shadow: 0 0 0 1px #0F7173; }
        @media (prefers-reduced-motion: reduce) { .log-line { animation: none; } }
      `}</style>

      <header style={{ padding: "20px 28px", borderBottom: "1px solid #E8ECEB", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ width: 36, height: 36, borderRadius: 10, background: "#0F7173", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Box size={18} color="#FAFAF8" strokeWidth={2.5} />
          </div>
          <div>
            <div style={{ fontSize: 17, fontWeight: 700, letterSpacing: "-0.01em" }}>HANBEE S1 — 3D Pitch Demo</div>
            <div className="mono" style={{ fontSize: 10.5, color: "#9CA3AF", letterSpacing: "0.02em" }}>TWO-FLOOR HOSPITAL · FREE ORBIT CAMERA · PROTOTYPE</div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 6, background: "#F0F1EF", borderRadius: 11, padding: 4 }}>
          <TabButton active={tab === "sim"} onClick={() => setTab("sim")} icon={LayoutGrid} label="3D Simulation" />
          <TabButton active={tab === "roi"} onClick={() => setTab("roi")} icon={Calculator} label="ROI Calculator" />
        </div>
      </header>

      <div style={{ padding: 24, maxWidth: 1180, margin: "0 auto" }}>
        {tab === "sim" ? <SimulationTab3D /> : <RoiCalculatorTab />}
      </div>

      <footer style={{ textAlign: "center", padding: "8px 24px 28px", color: "#9CA3AF", fontSize: 11.5 }}>
        Prototype built to demonstrate the pitch · Hospital floor layout and figures are illustrative
      </footer>
    </div>
  );
}

function TabButton({ active, onClick, icon: Icon, label }) {
  return (
    <button
      className="tab-btn"
      onClick={onClick}
      style={{
        display: "flex", alignItems: "center", gap: 6,
        padding: "8px 14px", borderRadius: 8, border: "none",
        background: active ? "#FFFFFF" : "transparent",
        color: active ? "#0F7173" : "#6B7280",
        fontWeight: 600, fontSize: 12.5, cursor: "pointer",
        boxShadow: active ? "0 1px 3px rgba(0,0,0,0.08)" : "none",
      }}
    >
      <Icon size={14} />
      {label}
    </button>
  );
}
