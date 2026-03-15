/**
 * VOID ECHOES - Core Engine
 * High-fidelity 2D Canvas space horror protocol.
 */

// --- CONFIGURATION ---
const TILE_SIZE = 64;
const MAP_COLS = 30;
const MAP_ROWS = 20;

const COLORS = {
    floor: '#0a0a0a',
    wall: '#111111',
    wallHighlight: '#222222',
    playerInner: '#ffdddd',
    playerOuter: '#ff2a2a',
    nodeInner: '#00ffff',
    nodeOuter: '#0088ff',
    enemyCore: '#000000',
    enemyAura: 'rgba(20,0,0,0.8)'
};

// --- AUDIO SYSTEM (Web Audio API) ---
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
const masterGain = audioCtx.createGain();
masterGain.gain.value = 0.5;
masterGain.connect(audioCtx.destination);

let ambientOsc;
let breathingOsc;

function initAudio() {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    
    // Ambient drone
    if (!ambientOsc) {
        ambientOsc = audioCtx.createOscillator();
        ambientOsc.type = 'sine';
        ambientOsc.frequency.value = 45; // Low hum
        
        const ambientGain = audioCtx.createGain();
        ambientGain.gain.value = 0.3;
        
        ambientOsc.connect(ambientGain);
        ambientGain.connect(masterGain);
        ambientOsc.start();
    }
}

function playClang() {
    if (audioCtx.state === 'suspended') return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    osc.type = 'square';
    osc.frequency.setValueAtTime(150, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(40, audioCtx.currentTime + 0.5);
    
    gain.gain.setValueAtTime(0.8, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 1.5);
    
    osc.connect(gain);
    gain.connect(masterGain);
    
    osc.start();
    osc.stop(audioCtx.currentTime + 1.5);
}

function playCaughtSound() {
    if (audioCtx.state === 'suspended') return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(50, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(800, audioCtx.currentTime + 0.5);
    
    gain.gain.setValueAtTime(1.0, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 2.0);
    
    osc.connect(gain);
    gain.connect(masterGain);
    
    osc.start();
    osc.stop(audioCtx.currentTime + 2.0);
}

// --- STATE ---
const state = {
    phase: 'START', // START, PLAYING, GAMEOVER, VICTORY
    keys: {},
    mouse: { x: 0, y: 0 },
    sanity: 100, // 0 to 100
    nodesCollected: 0,
    totalNodes: 3,
    lastTick: performance.now(),
    particles: []
};

// --- ENTITIES ---
const player = {
    x: TILE_SIZE * 2 + TILE_SIZE/2,
    y: TILE_SIZE * 2 + TILE_SIZE/2,
    radius: 12,
    vx: 0, vy: 0,
    speed: 3,
    friction: 0.8,
    angle: 0,
    noiseLevel: 0, // Determines if stalker hears us
    inDarkness: false
};

const stalker = {
    x: TILE_SIZE * (MAP_COLS - 3),
    y: TILE_SIZE * (MAP_ROWS - 3),
    radius: 16,
    speed: 1.5,
    state: 'HUNTING', // IDLE, HUNTING
    targetX: 0, targetY: 0
};

// --- DOM ELEMENTS ---
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d', { alpha: false }); // Optimize for no transparency to DOM

// Offscreen canvas for lighting mask
const lightCanvas = document.createElement('canvas');
const lightCtx = lightCanvas.getContext('2d');

const uiScreenStart = document.getElementById('start-screen');
const uiScreenGameOver = document.getElementById('game-over-screen');
const uiScreenVictory = document.getElementById('victory-screen');
const uiHud = document.getElementById('hud');
const uiNodeCount = document.getElementById('node-count');
const uiSanityFill = document.getElementById('sanity-fill');
const uiSanityGlitch = document.getElementById('sanity-glitch-overlay');

const btnStart = document.getElementById('btn-start');
const btnRestart = document.getElementById('btn-restart');

// --- LEVEL MAP (1 = Wall, 0 = Floor, 2 = Node, 3 = Main Console) ---
let gameMap = [];
const mapLayout = [
    "111111111111111111111111111111",
    "100000100000001000001000000001",
    "103000101111101011101011111101",
    "100000001000100010000000000101",
    "111101111020111110111111110101",
    "100000001111100000100000010101",
    "101111100000001110101111010101",
    "101000111111111000101001010001",
    "101020000000001011101001011101",
    "101111111111101010001111000001",
    "100000000000101010111001111111",
    "111111111110101010100000000001",
    "100000000000001000101111111101",
    "101111111111111111101000000101",
    "101000000000000000001011110101",
    "101011111111111111111010010101",
    "101010000000000000000010210001",
    "101010111111111111111111111111",
    "100000000000000000000000000001",
    "111111111111111111111111111111"
];

// Map nodes dynamically array
let activeNodes = [];
let consoleRect = { x: 0, y: 0, w: TILE_SIZE, h: TILE_SIZE };

function initMap() {
    activeNodes = [];
    gameMap = [];
    for (let r = 0; r < MAP_ROWS; r++) {
        let row = [];
        for (let c = 0; c < MAP_COLS; c++) {
            const cell = parseInt(mapLayout[r][c]);
            row.push(cell === 1 ? 1 : 0); // Store only walls in map logic

            if (cell === 2) {
                activeNodes.push({ x: c * TILE_SIZE + TILE_SIZE/2, y: r * TILE_SIZE + TILE_SIZE/2, active: true });
            } else if (cell === 3) {
                consoleRect = { x: c * TILE_SIZE, y: r * TILE_SIZE, w: TILE_SIZE, h: TILE_SIZE };
            }
        }
        gameMap.push(row);
    }
}

// --- INITIALIZATION ---
function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    lightCanvas.width = window.innerWidth;
    lightCanvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);

function setupInput() {
    window.addEventListener('keydown', e => { state.keys[e.key.toLowerCase()] = true; });
    window.addEventListener('keyup', e => { state.keys[e.key.toLowerCase()] = false; });
    window.addEventListener('mousemove', e => {
        state.mouse.x = e.clientX;
        state.mouse.y = e.clientY;
    });

    btnStart.addEventListener('click', startGame);
    btnRestart.addEventListener('click', startGame);
}

function startGame() {
    initAudio();
    state.phase = 'PLAYING';
    state.sanity = 100;
    state.nodesCollected = 0;
    
    // Reset player
    player.x = TILE_SIZE * 2 + TILE_SIZE/2;
    player.y = TILE_SIZE * 2 + TILE_SIZE/2;
    player.vx = 0; player.vy = 0;
    
    // Reset stalker
    stalker.x = TILE_SIZE * (MAP_COLS - 3);
    stalker.y = TILE_SIZE * (MAP_ROWS - 3);
    stalker.state = 'HUNTING';

    initMap();
    updateHUD();

    // UI transitions
    uiScreenStart.classList.remove('active');
    uiScreenGameOver.classList.remove('active');
    uiScreenVictory.classList.remove('active');
    setTimeout(() => {
        uiScreenStart.classList.add('hidden');
        uiScreenGameOver.classList.add('hidden');
        uiScreenVictory.classList.add('hidden');
        uiHud.classList.remove('hidden');
    }, 500);

    // Initial particles
    initParticles();
}

function gameOver() {
    if(state.phase !== 'GAMEOVER') playCaughtSound();
    state.phase = 'GAMEOVER';
    uiHud.classList.add('hidden');
    uiScreenGameOver.classList.remove('hidden');
    // Force a reflow
    void uiScreenGameOver.offsetWidth;
    uiScreenGameOver.classList.add('active');
}

function victory() {
    state.phase = 'VICTORY';
    uiHud.classList.add('hidden');
    uiScreenVictory.classList.remove('hidden');
    void uiScreenVictory.offsetWidth;
    uiScreenVictory.classList.add('active');
}

function updateHUD() {
    uiNodeCount.innerText = `${state.nodesCollected} / ${state.totalNodes}`;
    uiSanityFill.style.width = `${state.sanity}%`;
    
    if (state.sanity < 30) {
        uiSanityFill.classList.add('warning');
        document.body.classList.add('sanity-shake');
        uiSanityGlitch.style.opacity = (1 - (state.sanity / 30)) * 0.8;
    } else {
        uiSanityFill.classList.remove('warning');
        document.body.classList.remove('sanity-shake');
        uiSanityGlitch.style.opacity = 0;
    }
}

// --- PARTICLES ---
function initParticles() {
    state.particles = [];
    for(let i=0; i<150; i++) {
        state.particles.push({
            x: Math.random() * (MAP_COLS * TILE_SIZE),
            y: Math.random() * (MAP_ROWS * TILE_SIZE),
            size: Math.random() * 2 + 0.5,
            vx: (Math.random() - 0.5) * 0.2,
            vy: (Math.random() - 0.5) * 0.2,
            alpha: Math.random() * 0.5 + 0.1
        });
    }
}

function updateParticles(dt) {
    state.particles.forEach(p => {
        p.x += p.vx * dt * 60;
        p.y += p.vy * dt * 60;
        // Wrap around
        if(p.x < 0) p.x = MAP_COLS * TILE_SIZE;
        if(p.x > MAP_COLS * TILE_SIZE) p.x = 0;
        if(p.y < 0) p.y = MAP_ROWS * TILE_SIZE;
        if(p.y > MAP_ROWS * TILE_SIZE) p.y = 0;
    });
}

function drawParticles(camX, camY) {
    ctx.fillStyle = '#ffffff';
    state.particles.forEach(p => {
        // Only draw if within screen roughly
        if(p.x > camX - 50 && p.x < camX + canvas.width + 50 &&
           p.y > camY - 50 && p.y < camY + canvas.height + 50) {
            ctx.globalAlpha = p.alpha;
            ctx.beginPath();
            ctx.arc(p.x - camX, p.y - camY, p.size, 0, Math.PI * 2);
            ctx.fill();
        }
    });
    ctx.globalAlpha = 1.0;
}

// --- UPDATE LOGIC ---
function checkCollision(x, y, radius) {
    // Check surrounding tiles
    const tc = Math.floor(x / TILE_SIZE);
    const tr = Math.floor(y / TILE_SIZE);

    for (let r = tr - 1; r <= tr + 1; r++) {
        for (let c = tc - 1; c <= tc + 1; c++) {
            if (r >= 0 && r < MAP_ROWS && c >= 0 && c < MAP_COLS) {
                if (gameMap[r][c] === 1) { // Wall
                    const rect = { x: c * TILE_SIZE, y: r * TILE_SIZE, w: TILE_SIZE, h: TILE_SIZE };
                    // Circle-Rect collision
                    let testX = x;
                    let testY = y;
                    if (x < rect.x) testX = rect.x; else if (x > rect.x + rect.w) testX = rect.x + rect.w;
                    if (y < rect.y) testY = rect.y; else if (y > rect.y + rect.h) testY = rect.y + rect.h;
                    
                    const distX = x - testX;
                    const distY = y - testY;
                    const distance = Math.sqrt((distX*distX) + (distY*distY));
                    
                    if (distance <= radius) {
                        return true;
                    }
                }
            }
        }
    }
    return false;
}

function updatePlayer(dt) {
    // Input
    let ax = 0, ay = 0;
    if (state.keys['w'] || state.keys['arrowup']) ay -= 1;
    if (state.keys['s'] || state.keys['arrowdown']) ay += 1;
    if (state.keys['a'] || state.keys['arrowleft']) ax -= 1;
    if (state.keys['d'] || state.keys['arrowright']) ax += 1;

    // Normalize
    if (ax !== 0 && ay !== 0) {
        const len = Math.sqrt(ax * ax + ay * ay);
        ax /= len; ay /= len;
    }

    player.vx += ax * player.speed * (dt * 60);
    player.vy += ay * player.speed * (dt * 60);

    // Apply friction
    player.vx *= player.friction;
    player.vy *= player.friction;

    // Movement calculation to see if we make noise
    const speedSq = player.vx * player.vx + player.vy * player.vy;
    player.noiseLevel = speedSq > 0.5 ? Math.min(1.0, speedSq / (player.speed * player.speed)) : 0;

    // Separation of X and Y collision for sliding against walls
    let nextX = player.x + player.vx;
    let nextY = player.y + player.vy;

    if (!checkCollision(nextX, player.y, player.radius)) {
        player.x = nextX;
    } else {
        player.vx = 0;
    }

    if (!checkCollision(player.x, nextY, player.radius)) {
        player.y = nextY;
    } else {
        player.vy = 0;
    }

    // Keep in bounds entirely
    player.x = Math.max(player.radius, Math.min(MAP_COLS * TILE_SIZE - player.radius, player.x));
    player.y = Math.max(player.radius, Math.min(MAP_ROWS * TILE_SIZE - player.radius, player.y));

    // Calculate facing angle towards mouse (screen space roughly)
    // We assume player is centered on screen
    const pScreenX = canvas.width / 2;
    const pScreenY = canvas.height / 2;
    player.angle = Math.atan2(state.mouse.y - pScreenY, state.mouse.x - pScreenX);

    // Interactions
    // Node Pickup
    activeNodes.forEach(node => {
        if (node.active) {
            const dx = player.x - node.x;
            const dy = player.y - node.y;
            if (Math.sqrt(dx*dx + dy*dy) < player.radius + 15) {
                node.active = false;
                state.nodesCollected++;
                state.sanity = Math.min(100, state.sanity + 20); // Sanity boost on pickup
                updateHUD();
            }
        }
    });

    // Console Dropoff
    if (state.nodesCollected === state.totalNodes) {
        // Player rect overlaps console rect
        if (player.x > consoleRect.x && player.x < consoleRect.x + consoleRect.w &&
            player.y > consoleRect.y && player.y < consoleRect.y + consoleRect.h) {
            victory();
        }
    }

    // Sanity logic
    if (player.noiseLevel < 0.1 && !state.keys['w'] && !state.keys['a'] && !state.keys['s'] && !state.keys['d']) {
        // Standing still, sanity drains faster if in dark? Actually flashlight is always on, 
        // but we assume tension builds
        state.sanity -= 0.5 * dt;
    } else {
        state.sanity -= 0.1 * dt; // Slow drain
    }
    
    if (state.sanity < 0) state.sanity = 0;
}

function updateStalker(dt) {
    if (state.phase !== 'PLAYING') return;

    // Simple AI: Head straight for player
    // In a real stealth game, uses A* pathfinding. For MVP, direct tracing with wall slide or simple following
    const dx = player.x - stalker.x;
    const dy = player.y - stalker.y;
    const dist = Math.sqrt(dx*dx + dy*dy);

    // Hunting Logic
    if (player.noiseLevel > 0.1 || state.sanity < 40) {
        stalker.state = 'HUNTING';
    }

    if (stalker.state === 'HUNTING') {
        // Speed up if sanity is low
        const currentSpeed = stalker.speed + (state.sanity < 30 ? 1 : 0);
        
        // Simple direct follow vector
        if (dist > 0) {
            const dirX = dx / dist;
            const dirY = dy / dist;
            
            // Try to move
            let nextX = stalker.x + dirX * currentSpeed * (dt * 60);
            let nextY = stalker.y + dirY * currentSpeed * (dt * 60);
            
            if (!checkCollision(nextX, stalker.y, stalker.radius)) {
                stalker.x = nextX;
            } else {
                // simple wall slide heuristic
                stalker.x += (Math.random() > 0.5 ? 1 : -1) * currentSpeed;
            }

            if (!checkCollision(stalker.x, nextY, stalker.radius)) {
                stalker.y = nextY;
            } else {
                stalker.y += (Math.random() > 0.5 ? 1 : -1) * currentSpeed;
            }
        }
    }

    // Capture
    if (dist < player.radius + stalker.radius) {
        gameOver();
    }
}

// --- RENDER LOGIC ---
function drawWorld(camX, camY) {
    // Fill background (out of bounds)
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw Map Base
    for (let r = 0; r < MAP_ROWS; r++) {
        for (let c = 0; c < MAP_COLS; c++) {
            const screenX = c * TILE_SIZE - camX;
            const screenY = r * TILE_SIZE - camY;

            // Frustum cull
            if (screenX > canvas.width || screenX + TILE_SIZE < 0 ||
                screenY > canvas.height || screenY + TILE_SIZE < 0) {
                continue;
            }

            if (gameMap[r][c] === 1) { // Wall
                ctx.fillStyle = COLORS.wall;
                ctx.fillRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
                // Draw 3D effect border
                ctx.strokeStyle = COLORS.wallHighlight;
                ctx.lineWidth = 2;
                ctx.strokeRect(screenX + 2, screenY + 2, TILE_SIZE - 4, TILE_SIZE - 4);
                
            } else { // Floor
                ctx.fillStyle = COLORS.floor;
                ctx.fillRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
                
                // Tech grid pattern
                ctx.strokeStyle = '#0d0d0d';
                ctx.lineWidth = 1;
                ctx.strokeRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
            }

            // Draw Console
            if (mapLayout[r][c] === '3') {
                ctx.fillStyle = '#113311';
                ctx.fillRect(screenX + 5, screenY + 5, TILE_SIZE - 10, TILE_SIZE - 10);
                
                // Blinking Light
                const blink = Math.sin(state.lastTick / 200) > 0;
                ctx.fillStyle = blink && state.nodesCollected === state.totalNodes ? '#00ff00' : '#ffff00';
                ctx.fillRect(screenX + TILE_SIZE/2 - 4, screenY + TILE_SIZE/2 - 4, 8, 8);
                
                // Consloe aura
                const grad = ctx.createRadialGradient(screenX + TILE_SIZE/2, screenY + TILE_SIZE/2, 0, screenX + TILE_SIZE/2, screenY + TILE_SIZE/2, 60);
                grad.addColorStop(0, 'rgba(0, 255, 0, 0.2)');
                grad.addColorStop(1, 'rgba(0, 255, 0, 0)');
                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.arc(screenX + TILE_SIZE/2, screenY + TILE_SIZE/2, 60, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }

    // Draw Nodes
    activeNodes.forEach(node => {
        if (node.active) {
            const screenX = node.x - camX;
            const screenY = node.y - camY;
            
            // Pulsing effect
            const pulse = 1 + Math.sin(state.lastTick / 150) * 0.2;
            
            // Aura
            const grad = ctx.createRadialGradient(screenX, screenY, 0, screenX, screenY, 40 * pulse);
            grad.addColorStop(0, 'rgba(0, 200, 255, 0.4)');
            grad.addColorStop(1, 'rgba(0, 200, 255, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(screenX, screenY, 40 * pulse, 0, Math.PI * 2);
            ctx.fill();

            // Core
            ctx.fillStyle = COLORS.nodeInner;
            ctx.beginPath();
            ctx.arc(screenX, screenY, 6 * pulse, 0, Math.PI * 2);
            ctx.fill();
            
            ctx.strokeStyle = COLORS.nodeOuter;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(screenX, screenY, 10, 0, Math.PI * 2);
            ctx.stroke();
        }
    });

    drawParticles(camX, camY);

    // Draw Stalker (will be hidden by fog mostly)
    const sScreenX = stalker.x - camX;
    const sScreenY = stalker.y - camY;
    
    ctx.fillStyle = COLORS.enemyAura; // Inner aura
    ctx.beginPath();
    ctx.arc(sScreenX, sScreenY, stalker.radius * 2 * (1 + Math.random() * 0.2), 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = COLORS.enemyCore;
    ctx.beginPath();
    ctx.arc(sScreenX, sScreenY, stalker.radius, 0, Math.PI * 2);
    ctx.fill();

    // Draw Player
    const pScreenX = player.x - camX;
    const pScreenY = player.y - camY;

    // Player body
    ctx.fillStyle = COLORS.playerOuter;
    ctx.beginPath();
    ctx.arc(pScreenX, pScreenY, player.radius, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.fillStyle = COLORS.playerInner;
    ctx.beginPath();
    ctx.arc(pScreenX, pScreenY, player.radius - 4, 0, Math.PI * 2);
    ctx.fill();
}

function drawLighting(camX, camY) {
    const pScreenX = player.x - camX;
    const pScreenY = player.y - camY;

    // Save context to draw darkness overlay on offscreen canvas
    lightCtx.globalCompositeOperation = 'source-over';
    
    // Draw solid black overlay covering EVERYTHING on the LIGHT canvas
    lightCtx.fillStyle = '#000000';
    lightCtx.fillRect(0, 0, lightCanvas.width, lightCanvas.height);

    // Now carve out the light using destination-out on the LIGHT canvas
    lightCtx.globalCompositeOperation = 'destination-out';

    // 1. Ambient glow around player
    const ambientRadius = state.sanity > 50 ? 80 : 50; // Ambient light shrinks as sanity drops
    const ambientPulse = 1 + Math.sin(state.lastTick / 100) * 0.05 * (state.sanity < 30 ? 5 : 1); // Jitter dark when low sanity
    
    const ambientGradient = lightCtx.createRadialGradient(pScreenX, pScreenY, 0, pScreenX, pScreenY, ambientRadius * ambientPulse);
    ambientGradient.addColorStop(0, 'rgba(0,0,0,1)');
    ambientGradient.addColorStop(0.5, 'rgba(0,0,0,0.8)');
    ambientGradient.addColorStop(1, 'rgba(0,0,0,0)');
    
    lightCtx.fillStyle = ambientGradient;
    lightCtx.beginPath();
    lightCtx.arc(pScreenX, pScreenY, ambientRadius * ambientPulse, 0, Math.PI * 2);
    lightCtx.fill();

    // 2. Flashlight Cone
    const coneLength = 350;
    const coneAngle = Math.PI / 3; // 60 degrees

    // Create a path for the flashlight beam
    lightCtx.beginPath();
    lightCtx.moveTo(pScreenX, pScreenY);
    lightCtx.arc(pScreenX, pScreenY, coneLength, player.angle - coneAngle/2, player.angle + coneAngle/2, false);
    lightCtx.closePath();

    // We create a gradient that fades out along the distance of the cone
    const coneGradient = lightCtx.createRadialGradient(pScreenX, pScreenY, 20, pScreenX, pScreenY, coneLength);
    coneGradient.addColorStop(0, 'rgba(0,0,0,1)');
    
    // Add flickering if low sanity
    const flicker = (state.sanity < 30 && Math.random() > 0.9) ? 0.3 : 1.0;
    coneGradient.addColorStop(0.6, `rgba(0,0,0,${0.8 * flicker})`);
    coneGradient.addColorStop(1, 'rgba(0,0,0,0)');

    lightCtx.fillStyle = coneGradient;
    lightCtx.fill();

    // Finally, draw the resulting darkness mask OVER the main game canvas
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(lightCanvas, 0, 0);
}

// --- MAIN LOOP ---
function gameLoop(now) {
    const dt = (now - state.lastTick) / 1000;
    state.lastTick = now;

    if (state.phase === 'START') {
        // Just clear, UI is active
        ctx.fillStyle = '#000';
        ctx.fillRect(0,0, canvas.width, canvas.height);
    } else if (state.phase === 'PLAYING') {
        updatePlayer(dt);
        updateStalker(dt);
        updateParticles(dt);

        // Random Clang
        if (Math.random() < 0.001) {
            playClang();
        }

        // Camera follow player
        let camX = player.x - canvas.width / 2;
        let camY = player.y - canvas.height / 2;
        
        // Add sanity shake to camera
        if (state.sanity < 30) {
            camX += (Math.random() - 0.5) * 5;
            camY += (Math.random() - 0.5) * 5;
        }

        drawWorld(camX, camY);
        drawLighting(camX, camY);

        // Update UI every few frames
        if (Math.floor(now) % 10 === 0) {
            updateHUD();
        }
    }

    requestAnimationFrame(gameLoop);
}

// Kickoff
resize();
setupInput();
requestAnimationFrame(gameLoop);
