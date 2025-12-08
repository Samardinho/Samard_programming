import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import http from 'http';
import cors from 'cors';
import axios from 'axios';

const PORT = 3000;
const USER_SERVICE_URL = 'http://localhost:3001';
const ROOM_SERVICE_URL = 'http://localhost:3002';
const GAME_SERVICE_URL = 'http://localhost:3003';

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

// Store connected clients: userId -> WebSocket
const clients: Map<string, WebSocket> = new Map();
// Store room subscriptions: roomId -> Set of userIds
const roomSubscriptions: Map<string, Set<string>> = new Map();

// WebSocket message types
interface ClientMessage {
  type: 'login' | 'createRoom' | 'joinRoom' | 'makeMove' | 'leaveRoom' | 'getRooms' | 'getGameState';
  payload?: any;
}

interface ServerMessage {
  type: 'loginSuccess' | 'loginError' | 'roomCreated' | 'roomJoined' | 'stateUpdate' | 
        'illegalMove' | 'gameOver' | 'error' | 'roomsList' | 'gameState';
  payload?: any;
}

// Send message to client
function sendMessage(ws: WebSocket, message: ServerMessage) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(message));
  }
}

// Broadcast message to all clients in a room
function broadcastToRoom(roomId: string, message: ServerMessage, excludeUserId?: string) {
  const subscribers = roomSubscriptions.get(roomId);
  if (subscribers) {
    console.log(`Broadcasting ${message.type} to room ${roomId}, subscribers:`, Array.from(subscribers), `excluding:`, excludeUserId);
    subscribers.forEach(userId => {
      if (userId !== excludeUserId) {
        const client = clients.get(userId);
        if (client) {
          console.log(`Sending ${message.type} to user ${userId}`);
          sendMessage(client, message);
        } else {
          console.warn(`Client not found for user ${userId} in room ${roomId}`);
        }
      }
    });
  } else {
    console.warn(`No subscribers found for room ${roomId}`);
  }
}

// Subscribe user to room updates
function subscribeToRoom(userId: string, roomId: string) {
  if (!roomSubscriptions.has(roomId)) {
    roomSubscriptions.set(roomId, new Set());
  }
  roomSubscriptions.get(roomId)!.add(userId);
}

// Unsubscribe user from room
function unsubscribeFromRoom(userId: string, roomId: string) {
  const subscribers = roomSubscriptions.get(roomId);
  if (subscribers) {
    subscribers.delete(userId);
    if (subscribers.size === 0) {
      roomSubscriptions.delete(roomId);
    }
  }
}

// Handle login
async function handleLogin(ws: WebSocket, username: string) {
  try {
    // Try to login first
    let response;
    try {
      response = await axios.post(`${USER_SERVICE_URL}/users/login`, { username });
    } catch (error: any) {
      // If user doesn't exist, register them
      if (error.response?.status === 404) {
        response = await axios.post(`${USER_SERVICE_URL}/users/register`, { username });
      } else {
        throw error;
      }
    }

    const user = response.data;
    clients.set(user.id, ws);
    (ws as any).userId = user.id;
    (ws as any).username = user.username;

    sendMessage(ws, {
      type: 'loginSuccess',
      payload: {
        userId: user.id,
        username: user.username
      }
    });
  } catch (error: any) {
    sendMessage(ws, {
      type: 'loginError',
      payload: {
        message: error.response?.data?.error || 'Login failed'
      }
    });
  }
}

// Handle create room
async function handleCreateRoom(ws: WebSocket, userId: string, roomName?: string) {
  try {
    const response = await axios.post(`${ROOM_SERVICE_URL}/rooms`, {
      userId,
      roomName
    });

    const room = response.data;
    subscribeToRoom(userId, room.id);

    sendMessage(ws, {
      type: 'roomCreated',
      payload: { room }
    });
  } catch (error: any) {
    sendMessage(ws, {
      type: 'error',
      payload: {
        message: error.response?.data?.error || 'Failed to create room'
      }
    });
  }
}

// Handle join room
async function handleJoinRoom(ws: WebSocket, userId: string, roomId: string) {
  try {
    // First check if user is already in the room
    let roomResponse;
    try {
      roomResponse = await axios.get(`${ROOM_SERVICE_URL}/rooms/${roomId}`);
      const existingRoom = roomResponse.data;
      
      // If user is already in the room, just send them the current state
      if (existingRoom.player1Id === userId || existingRoom.player2Id === userId) {
        subscribeToRoom(userId, roomId);
        
        // Send roomJoined message
        sendMessage(ws, {
          type: 'roomJoined',
          payload: { room: existingRoom }
        });
        
        // If room is active, send game state
        if (existingRoom.status === 'active') {
          try {
            const gameResponse = await axios.get(`${GAME_SERVICE_URL}/games/${roomId}`);
            sendMessage(ws, {
              type: 'gameState',
              payload: { gameState: gameResponse.data }
            });
          } catch (error) {
            // Game might not be initialized yet
          }
        }
        return;
      }
    } catch (error) {
      // Room doesn't exist, continue with join logic
    }

    // User is not in the room, proceed with join
    const response = await axios.post(`${ROOM_SERVICE_URL}/rooms/${roomId}/join`, {
      userId
    });

    const room = response.data;
    subscribeToRoom(userId, roomId);

    // If room became active, initialize game
    let gameState = null;
    if (room.status === 'active' && room.player1Id && room.player2Id) {
      try {
        const initResponse = await axios.post(`${GAME_SERVICE_URL}/games/${roomId}/init`);
        gameState = initResponse.data;
      } catch (error) {
        console.error('Failed to initialize game:', error);
      }
    }

    // Notify the joining player
    sendMessage(ws, {
      type: 'roomJoined',
      payload: { room }
    });

    // If game was initialized, send gameState to all players in the room
    if (gameState) {
      // Debug: Log the initial gameState being sent
      console.log(`Sending initial gameState with board:`, JSON.stringify(gameState.board, null, 2));
      
      // Send gameState to the joining player
      sendMessage(ws, {
        type: 'gameState',
        payload: { gameState }
      });

      // Explicitly notify the room creator (player1Id) if they exist
      if (room.player1Id && room.player1Id !== userId) {
        const creatorWs = clients.get(room.player1Id);
        if (creatorWs) {
          console.log(`Sending roomJoined and gameState to room creator ${room.player1Id}`);
          sendMessage(creatorWs, {
            type: 'roomJoined',
            payload: { room }
          });
          sendMessage(creatorWs, {
            type: 'gameState',
            payload: { gameState }
          });
        } else {
          console.warn(`Room creator ${room.player1Id} not found in clients map`);
        }
      }

      // Also broadcast to room subscriptions as backup (for any other edge cases)
      broadcastToRoom(roomId, {
        type: 'roomJoined',
        payload: { room }
      }, userId);

      broadcastToRoom(roomId, {
        type: 'gameState',
        payload: { gameState }
      }, userId);
    } else {
      // Notify other player in the room (room not active yet)
      broadcastToRoom(roomId, {
        type: 'stateUpdate',
        payload: { room }
      }, userId);

      // Try to get existing game state if game already exists
      try {
        const gameResponse = await axios.get(`${GAME_SERVICE_URL}/games/${roomId}`);
        const existingGameState = gameResponse.data;
        sendMessage(ws, {
          type: 'gameState',
          payload: { gameState: existingGameState }
        });
        // Broadcast to others too
        broadcastToRoom(roomId, {
          type: 'gameState',
          payload: { gameState: existingGameState }
        }, userId);
      } catch (error) {
        // Game might not be initialized yet, that's okay
      }
    }
  } catch (error: any) {
    sendMessage(ws, {
      type: 'error',
      payload: {
        message: error.response?.data?.error || 'Failed to join room'
      }
    });
  }
}

// Handle make move
async function handleMakeMove(ws: WebSocket, userId: string, roomId: string, move: { row: number; col: number }) {
  try {
    const response = await axios.post(`${GAME_SERVICE_URL}/games/${roomId}/move`, {
      userId,
      row: move.row,
      col: move.col
    });

    const gameState = response.data;

    // Get room info to find both players
    let room;
    try {
      const roomResponse = await axios.get(`${ROOM_SERVICE_URL}/rooms/${roomId}`);
      room = roomResponse.data;
    } catch (error) {
      console.error('Failed to get room info:', error);
    }

    // Send stateUpdate to both players explicitly to ensure synchronization
    const stateUpdateMessage = {
      type: 'stateUpdate' as const,
      payload: {
        gameState,
        move: { row: move.row, col: move.col, player: userId }
      }
    };

    // Debug: Log the board state being sent
    console.log(`Sending stateUpdate with board:`, JSON.stringify(gameState.board, null, 2));
    console.log(`Move: row=${move.row}, col=${move.col}, player=${userId}, symbol=${gameState.board[move.row][move.col]}`);

    // Send to the player who made the move
    sendMessage(ws, stateUpdateMessage);
    console.log(`Sent stateUpdate to move maker ${userId}`);

    // Send to the opponent (the other player in the room)
    if (room) {
      const opponentId = room.player1Id === userId ? room.player2Id : room.player1Id;
      if (opponentId) {
        const opponentWs = clients.get(opponentId);
        if (opponentWs) {
          sendMessage(opponentWs, stateUpdateMessage);
          console.log(`Sent stateUpdate to opponent ${opponentId}`);
        } else {
          console.warn(`Opponent ${opponentId} not found in clients map`);
        }
      }
    }

    // Also broadcast as backup (in case of any edge cases)
    broadcastToRoom(roomId, stateUpdateMessage, userId);

    // Check if game is over
    if (gameState.status !== 'playing') {
      // Log full gameState to debug
      console.log(`\n=== GAME OVER ===`);
      console.log(`Status: ${gameState.status}`);
      console.log(`GameState object:`, JSON.stringify(gameState, null, 2));
      console.log(`playerXId: ${gameState.playerXId}, type: ${typeof gameState.playerXId}`);
      console.log(`playerOId: ${gameState.playerOId}, type: ${typeof gameState.playerOId}`);
      console.log(`MoveMaker userId: ${userId}, type: ${typeof userId}`);
      
      let winner = null;
      if (gameState.status === 'X_WON') {
        winner = gameState.playerXId;
        console.log(`X won. Winner ID: ${winner}, PlayerXId: ${gameState.playerXId}, MoveMaker: ${userId}`);
        if (!winner) {
          console.error(`ERROR: playerXId is null/undefined but status is X_WON!`);
        }
      } else if (gameState.status === 'O_WON') {
        winner = gameState.playerOId;
        console.log(`O won. Winner ID: ${winner}, PlayerOId: ${gameState.playerOId}, MoveMaker: ${userId}`);
        if (!winner) {
          console.error(`ERROR: playerOId is null/undefined but status is O_WON!`);
        }
      } else if (gameState.status === 'DRAW') {
        console.log(`Game over: DRAW`);
      }

      const gameOverMessage = {
        type: 'gameOver' as const,
        payload: {
          gameState,
          winner,
          status: gameState.status
        }
      };

      console.log(`\nSending gameOver message:`);
      console.log(`  status: ${gameState.status}`);
      console.log(`  winner: ${winner}`);
      console.log(`  moveMaker: ${userId}`);
      console.log(`  moveMaker is winner: ${winner === userId}`);
      console.log(`  GameState.playerXId: ${gameState.playerXId}`);
      console.log(`  GameState.playerOId: ${gameState.playerOId}`);
      
      // Send to both players explicitly
      sendMessage(ws, gameOverMessage);
      console.log(`✓ Sent gameOver to move maker ${userId} (isWinner: ${winner === userId})`);
      
      if (room) {
        const opponentId = room.player1Id === userId ? room.player2Id : room.player1Id;
        if (opponentId) {
          const opponentWs = clients.get(opponentId);
          if (opponentWs) {
            sendMessage(opponentWs, gameOverMessage);
            console.log(`✓ Sent gameOver to opponent ${opponentId} (isWinner: ${winner === opponentId})`);
          } else {
            console.warn(`✗ Opponent ${opponentId} not found in clients map for gameOver`);
          }
        } else {
          console.warn(`✗ Opponent ID is null/undefined`);
        }
      } else {
        console.warn(`✗ Room info not available`);
      }

      // Also broadcast as backup
      broadcastToRoom(roomId, gameOverMessage);
      console.log(`=== END GAME OVER ===\n`);
    }
  } catch (error: any) {
    if (error.response?.status === 400) {
      sendMessage(ws, {
        type: 'illegalMove',
        payload: {
          message: error.response.data.error || 'Invalid move'
        }
      });
    } else {
      sendMessage(ws, {
        type: 'error',
        payload: {
          message: error.response?.data?.error || 'Failed to make move'
        }
      });
    }
  }
}

// Handle leave room
async function handleLeaveRoom(ws: WebSocket, userId: string, roomId: string) {
  try {
    await axios.post(`${ROOM_SERVICE_URL}/rooms/${roomId}/leave`, { userId });
    unsubscribeFromRoom(userId, roomId);

    sendMessage(ws, {
      type: 'stateUpdate',
      payload: { message: 'Left room successfully' }
    });
  } catch (error: any) {
    sendMessage(ws, {
      type: 'error',
      payload: {
        message: error.response?.data?.error || 'Failed to leave room'
      }
    });
  }
}

// Handle get rooms
async function handleGetRooms(ws: WebSocket) {
  try {
    const response = await axios.get(`${ROOM_SERVICE_URL}/rooms`);
    sendMessage(ws, {
      type: 'roomsList',
      payload: { rooms: response.data }
    });
  } catch (error: any) {
    sendMessage(ws, {
      type: 'error',
      payload: {
        message: 'Failed to get rooms list'
      }
    });
  }
}

// Handle get game state
async function handleGetGameState(ws: WebSocket, roomId: string) {
  try {
    const response = await axios.get(`${GAME_SERVICE_URL}/games/${roomId}`);
    sendMessage(ws, {
      type: 'gameState',
      payload: { gameState: response.data }
    });
  } catch (error: any) {
    sendMessage(ws, {
      type: 'error',
      payload: {
        message: 'Game not found or not initialized'
      }
    });
  }
}

// WebSocket connection handler
wss.on('connection', (ws: WebSocket) => {
  console.log('New WebSocket connection');

  ws.on('message', async (data: Buffer) => {
    try {
      const message: ClientMessage = JSON.parse(data.toString());
      const userId = (ws as any).userId;

      switch (message.type) {
        case 'login':
          await handleLogin(ws, message.payload?.username);
          break;

        case 'createRoom':
          if (!userId) {
            sendMessage(ws, { type: 'error', payload: { message: 'Please login first' } });
            break;
          }
          await handleCreateRoom(ws, userId, message.payload?.roomName);
          break;

        case 'joinRoom':
          if (!userId) {
            sendMessage(ws, { type: 'error', payload: { message: 'Please login first' } });
            break;
          }
          await handleJoinRoom(ws, userId, message.payload?.roomId);
          break;

        case 'makeMove':
          if (!userId) {
            sendMessage(ws, { type: 'error', payload: { message: 'Please login first' } });
            break;
          }
          await handleMakeMove(ws, userId, message.payload?.roomId, message.payload?.move);
          break;

        case 'leaveRoom':
          if (!userId) {
            sendMessage(ws, { type: 'error', payload: { message: 'Please login first' } });
            break;
          }
          await handleLeaveRoom(ws, userId, message.payload?.roomId);
          break;

        case 'getRooms':
          await handleGetRooms(ws);
          break;

        case 'getGameState':
          await handleGetGameState(ws, message.payload?.roomId);
          break;

        default:
          sendMessage(ws, {
            type: 'error',
            payload: { message: 'Unknown message type' }
          });
      }
    } catch (error: any) {
      sendMessage(ws, {
        type: 'error',
        payload: { message: 'Invalid message format' }
      });
    }
  });

  ws.on('close', () => {
    const userId = (ws as any).userId;
    if (userId) {
      clients.delete(userId);
      // Unsubscribe from all rooms
      roomSubscriptions.forEach((subscribers, roomId) => {
        subscribers.delete(userId);
        if (subscribers.size === 0) {
          roomSubscriptions.delete(roomId);
        }
      });
      console.log(`Client disconnected: ${userId}`);
    }
  });

  ws.on('error', (error) => {
    console.error('WebSocket error:', error);
  });
});

server.listen(PORT, () => {
  console.log(`WebSocket Gateway running on port ${PORT}`);
});

