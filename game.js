const socket = io();
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

canvas.width = 900;
canvas.height = 650;

const keys = {};
const player = {
    x: canvas.width/2,
    y: canvas.height/2,
    angle: 0,
    health: 100,
    kills: 0
};

const players = {};
const bullets = [];

// Socket events
socket.on('currentPlayers', (data) => {
    Object.keys(data).forEach(id => {
        if (id !== socket.id) {
            players[id] = data[id];
        }
    });
});

socket.on('newPlayer', (data) => {
    if (data.id !== socket.id) {
        players[data.id] = data;
    }
});

socket.on('playerMoved', (data) => {
    if (players[data.id]) {
        players[data.id].x = data.x;
        players[data.id].y = data.y;
        players[data.id].angle = data.angle;
    }
});

socket.on('newBullet', (data) => {
    bullets.push(data);
});

socket.on('playerDisconnected', (id) => {
    delete players[id];
});

socket.on('playerDied', (data) => {
    if (data.targetId === socket.id) {
        player.health = 0;
        document.getElementById('healthFill').style.width = '0%';
    }
    if (data.shooterId === socket.id) {
        player.kills = data.kills || 0;
        document.getElementById('killsDisplay').textContent = `KILLS: ${player.kills}`;
    }
});

socket.on('playerRespawned', (data) => {
    if (data.id === socket.id) {
        player.x = data.x;
        player.y = data.y;
        player.health = 100;
        document.getElementById('healthFill').style.width = '100%';
    } else if (players[data.id]) {
        players[data.id].x = data.x;
        players[data.id].y = data.y;
        players[data.id].health = 100;
    }
});

socket.on('updateHealth', (data) => {
    if (data.id === socket.id) {
        player.health = data.health;
        const healthPercent = Math.max(0, (player.health / 100) * 100);
        document.getElementById('healthFill').style.width = healthPercent + '%';
    } else if (players[data.id]) {
        players[data.id].health = data.health;
    }
});

// Input handling
document.addEventListener('keydown', (e) => keys[e.key] = true);
document.addEventListener('keyup', (e) => keys[e.key] = false);

canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    
    const dx = mouseX - player.x;
    const dy = mouseY - player.y;
    const angle = Math.atan2(dy, dx);
    
    socket.emit('shoot', {
        x: player.x,
        y: player.y,
        angle: angle
    });
});

canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    player.angle = Math.atan2(mouseY - player.y, mouseX - player.x);
});

// Game loop
function update() {
    // Player movement
    let dx = 0, dy = 0;
    if (keys['w'] || keys['ArrowUp']) dy = -4;
    if (keys['s'] || keys['ArrowDown']) dy = 4;
    if (keys['a'] || keys['ArrowLeft']) dx = -4;
    if (keys['d'] || keys['ArrowRight']) dx = 4;
    
    if (dx !== 0 || dy !== 0) {
        player.x = Math.max(20, Math.min(canvas.width - 20, player.x + dx));
        player.y = Math.max(20, Math.min(canvas.height - 20, player.y + dy));
        
        socket.emit('playerMovement', {
            x: player.x,
            y: player.y,
            angle: player.angle
        });
    }
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Grid
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 1;
    for (let i = 0; i < canvas.width; i += 50) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, canvas.height);
        ctx.stroke();
    }
    for (let i = 0; i < canvas.height; i += 50) {
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(canvas.width, i);
        ctx.stroke();
    }
    
    // Draw bullets
    bullets.forEach((bullet, index) => {
        ctx.fillStyle = '#ff0040';
        ctx.shadowBlur = 20;
        ctx.shadowColor = '#ff0040';
        ctx.beginPath();
        ctx.arc(bullet.x, bullet.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        
        // Move bullet
        bullet.x += Math.cos(bullet.angle) * bullet.speed;
        bullet.y += Math.sin(bullet.angle) * bullet.speed;
        
        // Check collision with players
        Object.keys(players).forEach(id => {
            const target = players[id];
            const dist = Math.hypot(bullet.x - target.x, bullet.y - target.y);
            if (dist < 25 && bullet.owner !== id) {
                socket.emit('playerHit', {
                    targetId: id,
                    damage: 20
                });
                bullets.splice(index, 1);
            }
        });
        
        // Remove if out of bounds
        if (bullet.x < 0 || bullet.x > canvas.width || 
            bullet.y < 0 || bullet.y > canvas.height) {
            bullets.splice(index, 1);
        }
    });
    
    // Draw other players
    Object.keys(players).forEach(id => {
        const p = players[id];
        if (p.health > 0) {
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.angle);
            
            // Body
            ctx.fillStyle = '#ff4444';
            ctx.shadowBlur = 15;
            ctx.shadowColor = '#ff4444';
            ctx.fillRect(-12, -12, 24, 24);
            
            // Gun
            ctx.fillStyle = '#ff8800';
            ctx.fillRect(12, -3, 20, 6);
            
            // Health bar above player
            ctx.restore();
            
            ctx.fillStyle = '#00ff41';
            ctx.fillRect(p.x - 20, p.y - 35, (p.health / 100) * 40, 4);
            
            // Name
            ctx.fillStyle = '#888';
            ctx.font = '10px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(id.slice(0, 6), p.x, p.y - 40);
        }
    });
    
    // Draw self
    if (player.health > 0) {
        ctx.save();
        ctx.translate(player.x, player.y);
        ctx.rotate(player.angle);
        
        // Body
        ctx.fillStyle = '#00ff41';
        ctx.shadowBlur = 25;
        ctx.shadowColor = '#00ff41';
        ctx.fillRect(-15, -15, 30, 30);
        
        // Gun
        ctx.fillStyle = '#ff8800';
        ctx.fillRect(15, -4, 25, 8);
        
        // Target line
        ctx.strokeStyle = 'rgba(0, 255, 65, 0.2)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(20, 0);
        ctx.lineTo(80, 0);
        ctx.stroke();
        
        ctx.restore();
        
        // Health bar
        const healthPercent = Math.max(0, (player.health / 100) * 100);
        ctx.fillStyle = '#00ff41';
        ctx.fillRect(player.x - 25, player.y - 45, 50, 6);
        ctx.fillStyle = '#ff0040';
        ctx.fillRect(player.x - 25, player.y - 45, (1 - healthPercent/100) * 50, 6);
    }
    
    // Update players count
    document.getElementById('playersCount').textContent = 
        `PLAYERS: ${Object.keys(players).length + 1}`;
}

function gameLoop() {
    update();
    draw();
    requestAnimationFrame(gameLoop);
}

gameLoop();

// Update players count when someone joins/leaves
socket.on('newPlayer', () => {
    document.getElementById('playersCount').textContent = 
        `PLAYERS: ${Object.keys(players).length + 1}`;
});

socket.on('playerDisconnected', () => {
    document.getElementById('playersCount').textContent = 
        `PLAYERS: ${Object.keys(players).length + 1}`;
});

console.log('🔥 DARK WEB SHOOTER ACTIVATED!');
console.log('🔫 Kill or be killed, bitch!');
