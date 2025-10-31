const express = require("express");
const http = require("http");
const socketIO = require("socket.io");
const cors = require("cors");

const app = express();
app.use(cors());

const server = http.createServer(app);
const io = socketIO(server, {
  cors: {
    origin: "*"
  }
});

// Store rooms and players
const rooms = {};

io.on("connection", (socket) => {
  console.log("Client connected:", socket.id);

  socket.on("join-room", ({ roomId }) => {
    if (!rooms[roomId]) {
      rooms[roomId] = { players: [] };
    }
    if (rooms[roomId].players.length < 2) {
      rooms[roomId].players.push({ id: socket.id, move: null, score: 0 });
      socket.join(roomId);
      io.to(roomId).emit("players", rooms[roomId].players.map(p => p.id));
      if (rooms[roomId].players.length === 2) {
        io.to(roomId).emit("start-game");
      }
    }
  });

  socket.on("move", ({ roomId, hand }) => {
    const room = rooms[roomId];
    if (!room) return;
    const player = room.players.find(p => p.id === socket.id);
    if (player) player.move = hand;

    // Check if both moves in
    if (room.players.length === 2 && room.players.every(p => p.move)) {
      // Game logic
      const [p1, p2] = room.players;
      const outcome = playRound(p1.move, p2.move);
      if (outcome === 1) p1.score++;
      if (outcome === 2) p2.score++;
      io.to(roomId).emit("round-result", {
        moves: [p1.move, p2.move],
        scores: [p1.score, p2.score],
        outcome
      });
      // Reset moves
      room.players.forEach(p => (p.move = null));
    }
  });

  socket.on("disconnect", () => {
    for (const roomId in rooms) {
      const room = rooms[roomId];
      const idx = room.players.findIndex(p => p.id === socket.id);
      if (idx !== -1) {
        room.players.splice(idx, 1);
        io.to(roomId).emit("players", room.players.map(p => p.id));
        if (room.players.length === 0) delete rooms[roomId];
        break;
      }
    }
    console.log("Client disconnected:", socket.id);
  });
});

// Rock=0, Paper=1, Scissors=2
function playRound(a, b) {
  if (a === b) return 0;
  if (
    (a === "rock" && b === "scissors") ||
    (a === "paper" && b === "rock") ||
    (a === "scissors" && b === "paper")
  )
    return 1; // player 1 wins
  return 2; // player 2 wins
}

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  console.log(`Server started on port ${PORT}`);
});
