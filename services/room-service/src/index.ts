import express, { Request, Response } from 'express';
import cors from 'cors';
import axios from 'axios';

const app = express();
const PORT = 3002;
const USER_SERVICE_URL = 'http://localhost:3001';

app.use(cors());
app.use(express.json());

// In-memory storage
export interface Room {
  id: string;
  name: string;
  status: 'waiting' | 'active' | 'finished';
  player1Id: string | null;
  player2Id: string | null;
  currentTurn: string | null; // userId of player whose turn it is
  createdAt: Date;
}

const rooms: Map<string, Room> = new Map(); // roomId -> Room

// Generate simple room ID
function generateRoomId(): string {
  return Math.random().toString(36).substring(2, 15);
}

// Validate user exists in User Service
async function validateUser(userId: string): Promise<boolean> {
  try {
    const response = await axios.get(`${USER_SERVICE_URL}/users/${userId}`);
    return response.status === 200;
  } catch (error) {
    return false;
  }
}

// Create a new room
app.post('/rooms', async (req: Request, res: Response) => {
  const { userId, roomName } = req.body;

  if (!userId || typeof userId !== 'string') {
    return res.status(400).json({ error: 'userId is required' });
  }

  // Validate user exists
  const userValid = await validateUser(userId);
  if (!userValid) {
    return res.status(404).json({ error: 'User not found' });
  }

  const room: Room = {
    id: generateRoomId(),
    name: roomName || `Room ${rooms.size + 1}`,
    status: 'waiting',
    player1Id: userId,
    player2Id: null,
    currentTurn: null,
    createdAt: new Date()
  };

  rooms.set(room.id, room);

  res.status(201).json(room);
});

// Get room by ID
app.get('/rooms/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const room = rooms.get(id);

  if (!room) {
    return res.status(404).json({ error: 'Room not found' });
  }

  res.json(room);
});

// List all rooms
app.get('/rooms', (req: Request, res: Response) => {
  const roomList = Array.from(rooms.values());
  res.json(roomList);
});

// Join a room
app.post('/rooms/:id/join', async (req: Request, res: Response) => {
  const { id } = req.params;
  const { userId } = req.body;

  if (!userId || typeof userId !== 'string') {
    return res.status(400).json({ error: 'userId is required' });
  }

  const room = rooms.get(id);
  if (!room) {
    return res.status(404).json({ error: 'Room not found' });
  }

  // Validate user exists
  const userValid = await validateUser(userId);
  if (!userValid) {
    return res.status(404).json({ error: 'User not found' });
  }

  if (room.status !== 'waiting') {
    return res.status(400).json({ error: 'Room is not available for joining' });
  }

  if (room.player1Id === userId) {
    return res.status(400).json({ error: 'You are already in this room' });
  }

  if (room.player1Id && room.player2Id) {
    return res.status(400).json({ error: 'Room is full' });
  }

  // Add player 2
  room.player2Id = userId;
  room.status = 'active';
  room.currentTurn = room.player1Id; // Player 1 goes first

  res.json(room);
});

// Leave a room
app.post('/rooms/:id/leave', async (req: Request, res: Response) => {
  const { id } = req.params;
  const { userId } = req.body;

  if (!userId) {
    return res.status(400).json({ error: 'userId is required' });
  }

  const room = rooms.get(id);
  if (!room) {
    return res.status(404).json({ error: 'Room not found' });
  }

  if (room.player1Id === userId) {
    room.player1Id = null;
  } else if (room.player2Id === userId) {
    room.player2Id = null;
  } else {
    return res.status(400).json({ error: 'User is not in this room' });
  }

  // If room becomes empty or only one player, set to waiting
  if (!room.player1Id && !room.player2Id) {
    room.status = 'waiting';
  } else if (room.status === 'active' && (!room.player1Id || !room.player2Id)) {
    room.status = 'waiting';
  }

  res.json(room);
});

// Update room status
app.patch('/rooms/:id/status', (req: Request, res: Response) => {
  const { id } = req.params;
  const { status } = req.body;

  const room = rooms.get(id);
  if (!room) {
    return res.status(404).json({ error: 'Room not found' });
  }

  if (['waiting', 'active', 'finished'].includes(status)) {
    room.status = status;
    res.json(room);
  } else {
    res.status(400).json({ error: 'Invalid status' });
  }
});

// Update current turn
app.patch('/rooms/:id/turn', (req: Request, res: Response) => {
  const { id } = req.params;
  const { currentTurn } = req.body;

  const room = rooms.get(id);
  if (!room) {
    return res.status(404).json({ error: 'Room not found' });
  }

  room.currentTurn = currentTurn;
  res.json(room);
});

app.listen(PORT, () => {
  console.log(`Room Service running on port ${PORT}`);
});

