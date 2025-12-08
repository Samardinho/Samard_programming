import express, { Request, Response } from 'express';
import cors from 'cors';
import axios from 'axios';

const app = express();
const PORT = 3003;
const ROOM_SERVICE_URL = 'http://localhost:3002';

app.use(cors());
app.use(express.json());

// Game state storage
export type CellValue = 'X' | 'O' | null;
export type GameStatus = 'playing' | 'X_WON' | 'O_WON' | 'DRAW';

export interface GameState {
  roomId: string;
  board: CellValue[][]; // 3x3 board
  status: GameStatus;
  currentPlayer: 'X' | 'O';
  playerXId: string | null; // userId for player X
  playerOId: string | null; // userId for player O
}

const gameStates: Map<string, GameState> = new Map(); // roomId -> GameState

/**
 * Initialize a 3x3 board - initializeBoard function
 * X always starts
 */
function initializeGame(roomId: string, player1Id: string, player2Id: string): GameState {
  const gameState: GameState = {
    roomId,
    board: [
      [null, null, null],
      [null, null, null],
      [null, null, null]
    ],
    status: 'playing',
    currentPlayer: 'X', // X always starts
    playerXId: player1Id,
    playerOId: player2Id
  };
  gameStates.set(roomId, gameState);
  return gameState;
}

/**
 * Check if a player has won - checkWinner function
 * Winning conditions:
 * - 3 in a row horizontally
 * - 3 in a row vertically
 * - 3 in a row diagonally
 */
function checkWinner(board: CellValue[][]): 'X' | 'O' | null {
  // Check rows (horizontal)
  for (let row = 0; row < 3; row++) {
    if (board[row][0] && board[row][0] === board[row][1] && board[row][1] === board[row][2]) {
      return board[row][0];
    }
  }

  // Check columns (vertical)
  for (let col = 0; col < 3; col++) {
    if (board[0][col] && board[0][col] === board[1][col] && board[1][col] === board[2][col]) {
      return board[0][col];
    }
  }

  // Check diagonals
  // Top-left to bottom-right
  if (board[0][0] && board[0][0] === board[1][1] && board[1][1] === board[2][2]) {
    return board[0][0];
  }
  // Top-right to bottom-left
  if (board[0][2] && board[0][2] === board[1][1] && board[1][1] === board[2][0]) {
    return board[0][2];
  }

  return null;
}

/**
 * Check if the board is full - checkDraw function
 * If the board is full and no one has won, declare a draw
 */
function isBoardFull(board: CellValue[][]): boolean {
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      if (board[row][col] === null) {
        return false; // Found an empty cell
      }
    }
  }
  return true; // Board is full
}

// Get game state for a room
app.get('/games/:roomId', (req: Request, res: Response) => {
  const { roomId } = req.params;
  const gameState = gameStates.get(roomId);

  if (!gameState) {
    return res.status(404).json({ error: 'Game not found for this room' });
  }

  res.json(gameState);
});

// Initialize game for a room
app.post('/games/:roomId/init', async (req: Request, res: Response) => {
  const { roomId } = req.params;

  try {
    // Get room info from Room Service
    const roomResponse = await axios.get(`${ROOM_SERVICE_URL}/rooms/${roomId}`);
    const room = roomResponse.data;

    if (room.status !== 'active' || !room.player1Id || !room.player2Id) {
      return res.status(400).json({ error: 'Room is not ready for game initialization' });
    }

    // Initialize game if not exists
    if (!gameStates.has(roomId)) {
      const gameState = initializeGame(roomId, room.player1Id, room.player2Id);
      res.status(201).json(gameState);
    } else {
      res.json(gameStates.get(roomId));
    }
  } catch (error: any) {
    if (error.response?.status === 404) {
      return res.status(404).json({ error: 'Room not found' });
    }
    res.status(500).json({ error: 'Failed to initialize game' });
  }
});

// Make a move
app.post('/games/:roomId/move', async (req: Request, res: Response) => {
  const { roomId } = req.params;
  const { userId, row, col } = req.body;

  if (typeof row !== 'number' || typeof col !== 'number') {
    return res.status(400).json({ error: 'row and col must be numbers' });
  }

  if (row < 0 || row > 2 || col < 0 || col > 2) {
    return res.status(400).json({ error: 'row and col must be between 0 and 2' });
  }

  let gameState = gameStates.get(roomId);

  // If game doesn't exist, try to initialize it
  if (!gameState) {
    try {
      const roomResponse = await axios.get(`${ROOM_SERVICE_URL}/rooms/${roomId}`);
      const room = roomResponse.data;

      if (room.status !== 'active' || !room.player1Id || !room.player2Id) {
        return res.status(400).json({ error: 'Room is not ready for gameplay' });
      }

      gameState = initializeGame(roomId, room.player1Id, room.player2Id);
    } catch (error: any) {
      return res.status(404).json({ error: 'Room not found' });
    }
  }

  // Check if game is still playing
  if (gameState.status !== 'playing') {
    return res.status(400).json({ error: 'Game is already finished' });
  }

  // Check if it's the player's turn
  const isPlayerX = gameState.playerXId === userId;
  const isPlayerO = gameState.playerOId === userId;

  if (!isPlayerX && !isPlayerO) {
    return res.status(403).json({ error: 'You are not a player in this game' });
  }

  const expectedPlayer = gameState.currentPlayer;
  const playerSymbol = isPlayerX ? 'X' : 'O';

  if (playerSymbol !== expectedPlayer) {
    return res.status(400).json({ error: 'It is not your turn' });
  }

  /**
   * Place mark - placeMark function
   * Prevent players from choosing a cell that is already taken
   */
  if (gameState.board[row][col] !== null) {
    return res.status(400).json({ error: 'Cell is already occupied' });
  }

  // Place the mark
  gameState.board[row][col] = playerSymbol;

  /**
   * After every move, check if the player has won
   * checkWinner function
   */
  const winner = checkWinner(gameState.board);
  if (winner) {
    gameState.status = winner === 'X' ? 'X_WON' : 'O_WON';
    
    // Update room status to finished
    try {
      await axios.patch(`${ROOM_SERVICE_URL}/rooms/${roomId}/status`, { status: 'finished' });
    } catch (error) {
      console.error('Failed to update room status:', error);
    }
  } 
  /**
   * If the board is full and no one has won, declare a draw
   * checkDraw function
   */
  else if (isBoardFull(gameState.board)) {
    gameState.status = 'DRAW';
    
    // Update room status to finished
    try {
      await axios.patch(`${ROOM_SERVICE_URL}/rooms/${roomId}/status`, { status: 'finished' });
    } catch (error) {
      console.error('Failed to update room status:', error);
    }
  } 
  /**
   * Players take turns - switchPlayer function
   */
  else {
    // Switch turns
    gameState.currentPlayer = gameState.currentPlayer === 'X' ? 'O' : 'X';
    
    // Update room's current turn
    try {
      const roomResponse = await axios.get(`${ROOM_SERVICE_URL}/rooms/${roomId}`);
      const room = roomResponse.data;
      const nextPlayerId = gameState.currentPlayer === 'X' ? gameState.playerXId : gameState.playerOId;
      await axios.patch(`${ROOM_SERVICE_URL}/rooms/${roomId}/turn`, { currentTurn: nextPlayerId });
    } catch (error) {
      console.error('Failed to update room turn:', error);
    }
  }

  res.json(gameState);
});

// Reset game
app.post('/games/:roomId/reset', (req: Request, res: Response) => {
  const { roomId } = req.params;
  const gameState = gameStates.get(roomId);

  if (!gameState) {
    return res.status(404).json({ error: 'Game not found' });
  }

  // Reset the board
  gameState.board = [
    [null, null, null],
    [null, null, null],
    [null, null, null]
  ];
  gameState.status = 'playing';
  gameState.currentPlayer = 'X';

  res.json(gameState);
});

app.listen(PORT, () => {
  console.log(`Game Rules Service running on port ${PORT}`);
});

