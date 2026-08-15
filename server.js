const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

app.use(express.static(path.join(__dirname, 'public')));

const players = {};
const bullets = [];

io.on('connection', (socket) => {
    console.log(`🔫 Player ${socket.id} joined the dark web!`);

    // Init player
    players[socket.id] = {
        id: socket.id,
        x: Math.random() * 800,
        y: Math.random() * 600,
        angle: 0,
        health: 100,
        kills: 0
    };

    // Send current players to new player
    socket.emit('currentPlayers', players);
    
    // Broadcast new player to others
    socket.broadcast.emit('newPlayer', players[socket.id]);

    // Handle player movement
    socket.on('playerMovement', (data) => {
        if (players[socket.id]) {
            players[socket.id].x = data.x;
            players[socket.id].y = data.y;
            players[socket.id].angle = data.angle;
            socket.broadcast.emit('playerMoved', players[socket.id]);
        }
    });

    // Handle shooting
    socket.on('shoot', (data) => {
        const bullet = {
            id: Date.now() + Math.random(),
            x: data.x,
            y: data.y,
            angle: data.angle,
            speed: 10,
            owner: socket.id
        };
        bullets.push(bullet);
        io.emit('newBullet', bullet);
    });

    // Handle hit detection
    socket.on('playerHit', (data) => {
        const target = players[data.targetId];
        const shooter = players[socket.id];
        
        if (target && shooter) {
            target.health -= data.damage;
            
            // Check if target is dead
            if (target.health <= 0) {
                shooter.kills = (shooter.kills || 0) + 1;
                io.emit('playerDied', { 
                    targetId: data.targetId, 
                    shooterId: socket.id,
                    kills: shooter.kills
                });
                
                // Respawn target
                setTimeout(() => {
                    if (players[data.targetId]) {
                        players[data.targetId].health = 100;
                        players[data.targetId].x = Math.random() * 800;
                        players[data.targetId].y = Math.random() * 600;
                        io.emit('playerRespawned', players[data.targetId]);
                    }
                }, 2000);
            }
            
            io.emit('updateHealth', {
                id: data.targetId,
                health: target.health
            });
        }
    });

    // Disconnect
    socket.on('disconnect', () => {
        delete players[socket.id];
        io.emit('playerDisconnected', socket.id);
        console.log(`💀 Player ${socket.id} left the dark web!`);
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`
━━━━━━━━━━━━━━━━━━━━━━━━━━━
   🎮 DARK WEB SHOOTER
━━━━━━━━━━━━━━━━━━━━━━━━━━━
   Server running at:
   http://localhost:${PORT}
━━━━━━━━━━━━━━━━━━━━━━━━━━━
    `);
});
