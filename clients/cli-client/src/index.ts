import WebSocket from 'ws';
import * as readline from 'readline';
import { printBoard, type Board, type Player } from './gameLogic';

const WS_URL = 'ws://localhost:3000';

interface ClientMessage {
  type: string;
  payload?: any;
}

interface ServerMessage {
  type: string;
  payload?: any;
}

class GameClient {
  private ws: WebSocket | null = null;
  private rl: readline.Interface;
  private userId: string | null = null;
  private username: string | null = null;
  private currentRoomId: string | null = null;
  private gameState: any = null;

  constructor() {
    this.rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });
  }

  connect() {
    console.log('Connecting to WebSocket server...');
    this.ws = new WebSocket(WS_URL);

    this.ws.on('open', () => {
      console.log('Connected to server!');
      this.showMainMenu();
    });

    this.ws.on('message', (data: Buffer) => {
      const message: ServerMessage = JSON.parse(data.toString());
      this.handleMessage(message);
    });

    this.ws.on('error', (error) => {
      console.error('WebSocket error:', error.message);
    });

    this.ws.on('close', () => {
      console.log('\nDisconnected from server');
      process.exit(0);
    });
  }

  sendMessage(message: ClientMessage) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    }
  }

  handleMessage(message: ServerMessage) {
    switch (message.type) {
      case 'loginSuccess':
        this.userId = message.payload.userId;
        this.username = message.payload.username;
        console.log(`\n✓ Logged in as: ${this.username} (ID: ${this.userId})`);
        this.showMainMenu();
        break;

      case 'loginError':
        console.log(`\n✗ Login error: ${message.payload.message}`);
        this.promptLogin();
        break;

      case 'roomCreated':
        this.currentRoomId = message.payload.room.id;
        console.log(`\n✓ Room created: ${message.payload.room.id}`);
        console.log(`Room name: ${message.payload.room.name}`);
        console.log(`Status: ${message.payload.room.status}`);
        this.showRoomMenu();
        break;

      case 'roomJoined':
        this.currentRoomId = message.payload.room.id;
        console.log(`\n✓ Joined room: ${message.payload.room.id}`);
        console.log(`Players: ${message.payload.room.player1Id ? 'Player 1' : 'None'}, ${message.payload.room.player2Id ? 'Player 2' : 'None'}`);
        console.log(`Status: ${message.payload.room.status}`);
        if (message.payload.room.status === 'active') {
          this.showGameMenu();
        } else {
          this.showRoomMenu();
        }
        break;

      case 'stateUpdate':
        if (message.payload.gameState) {
          this.gameState = message.payload.gameState;
          this.displayBoard();
          
          // Check if game has ended
          if (this.gameState.status === 'X_WON' || this.gameState.status === 'O_WON' || this.gameState.status === 'DRAW') {
            // Game has ended - determine winner and show appropriate message
            this.handleGameEnd(this.gameState.status, this.gameState);
          } else if (this.gameState.status === 'playing') {
            // Game is still playing, show game menu to allow next move
            this.showGameMenu();
          }
        }
        if (message.payload.room) {
          console.log(`\nRoom status: ${message.payload.room.status}`);
          // Only show game menu if game is still playing
          if (message.payload.room.status === 'active' && this.gameState && this.gameState.status === 'playing') {
            this.showGameMenu();
          }
        }
        break;

      case 'gameState':
        this.gameState = message.payload.gameState;
        this.displayBoard();
        this.showGameMenu();
        break;

      case 'gameOver':
        this.gameState = message.payload.gameState;
        this.displayBoard();
        
        // Get game status and determine winner
        const status = message.payload.status || this.gameState?.status;
        const gameState = message.payload.gameState || this.gameState;
        
        // Handle game end - show appropriate message and stop the game
        this.handleGameEnd(status, gameState, message.payload.winner);
        break;

      case 'illegalMove':
        console.log(`\n✗ Invalid move: ${message.payload.message}`);
        this.showGameMenu();
        break;

      case 'roomsList':
        console.log('\nAvailable rooms:');
        if (message.payload.rooms.length === 0) {
          console.log('  No rooms available');
        } else {
          message.payload.rooms.forEach((room: any) => {
            console.log(`  - ${room.id}: ${room.name} (${room.status}) - Players: ${room.player1Id ? '1' : '0'}/${room.player2Id ? '2' : '0'}`);
          });
        }
        this.showMainMenu();
        break;

      case 'error':
        console.log(`\n✗ Error: ${message.payload.message}`);
        this.showMainMenu();
        break;

      default:
        console.log(`\nUnknown message type: ${message.type}`);
    }
  }

  /**
   * Display the board after each turn - using shared game logic
   */
  displayBoard() {
    if (!this.gameState) return;

    // Use the shared printBoard function for consistent display
    const board: Board = this.gameState.board as Board;
    printBoard(board);

    // Display game information
    if (this.gameState.status === 'playing') {
      const isMyTurn = (this.gameState.currentPlayer === 'X' && this.gameState.playerXId === this.userId) ||
                       (this.gameState.currentPlayer === 'O' && this.gameState.playerOId === this.userId);
      const mySymbol: Player = this.gameState.playerXId === this.userId ? 'X' : 
                               (this.gameState.playerOId === this.userId ? 'O' : 'X');
      console.log(`\nCurrent player: ${this.gameState.currentPlayer} (X always starts)`);
      console.log(`Your symbol: ${mySymbol}`);
      console.log(`Your turn: ${isMyTurn ? 'Yes' : 'No'}`);
    }
  }

  /**
   * Handle game end - display win/loss/draw message and stop the game
   * @param status - Game status: 'X_WON', 'O_WON', or 'DRAW'
   * @param gameState - The game state object containing player IDs
   * @param winnerId - Optional winner ID from server message
   */
  handleGameEnd(status: string, gameState: any, winnerId?: string | null) {
    // Ensure we have a valid userId
    if (!this.userId) {
      console.log('\nGame ended (userId not set)');
      this.showRoomMenu();
      return;
    }

    // Normalize status to uppercase for comparison
    const normalizedStatus = status?.toUpperCase();

    // Handle draw case
    if (normalizedStatus === 'DRAW') {
      console.log('\nIt\'s a draw!');
      this.showRoomMenu();
      return;
    }

    // Handle win/loss cases
    if (normalizedStatus === 'X_WON' || normalizedStatus === 'O_WON') {
      // Determine winner ID - try multiple sources
      let actualWinnerId = winnerId;

      // If no winner ID provided, determine from status and gameState
      if (!actualWinnerId && gameState) {
        if (normalizedStatus === 'X_WON' && gameState.playerXId) {
          actualWinnerId = gameState.playerXId;
        } else if (normalizedStatus === 'O_WON' && gameState.playerOId) {
          actualWinnerId = gameState.playerOId;
        }
      }

      // Compare winner ID with current user ID
      if (actualWinnerId) {
        const isWinner = String(actualWinnerId) === String(this.userId);
        if (isWinner) {
          console.log('\nYou win!');
        } else {
          console.log('\nYou lost!');
        }
      } else {
        // Fallback: determine winner from status and player positions
        if (gameState) {
          const isPlayerX = String(gameState.playerXId) === String(this.userId);
          const isPlayerO = String(gameState.playerOId) === String(this.userId);
          
          if ((normalizedStatus === 'X_WON' && isPlayerX) || (normalizedStatus === 'O_WON' && isPlayerO)) {
            console.log('\nYou win!');
          } else if ((normalizedStatus === 'X_WON' && isPlayerO) || (normalizedStatus === 'O_WON' && isPlayerX)) {
            console.log('\nYou lost!');
          } else {
            // Last resort fallback
            console.log('\nYou lost!');
          }
        } else {
          console.log('\nYou lost!');
        }
      }
    } else {
      // Unknown status - should not happen, but handle gracefully
      console.log('\nGame ended (unknown status)');
    }

    // Stop the game - return to room menu instead of continuing
    this.showRoomMenu();
  }

  promptLogin() {
    this.rl.question('\nEnter username: ', (username) => {
      if (username.trim()) {
        this.sendMessage({
          type: 'login',
          payload: { username: username.trim() }
        });
      } else {
        console.log('Username cannot be empty');
        this.promptLogin();
      }
    });
  }

  showMainMenu() {
    console.log('\n--- Main Menu ---');
    console.log('1. Login');
    console.log('2. Create Room');
    console.log('3. List Rooms');
    console.log('4. Join Room');
    console.log('5. Exit');

    this.rl.question('\nSelect option: ', (answer) => {
      switch (answer.trim()) {
        case '1':
          this.promptLogin();
          break;
        case '2':
          if (!this.userId) {
            console.log('Please login first');
            this.showMainMenu();
          } else {
            this.rl.question('Enter room name (optional): ', (roomName) => {
              this.sendMessage({
                type: 'createRoom',
                payload: { roomName: roomName.trim() || undefined }
              });
            });
          }
          break;
        case '3':
          this.sendMessage({ type: 'getRooms' });
          break;
        case '4':
          if (!this.userId) {
            console.log('Please login first');
            this.showMainMenu();
          } else {
            this.rl.question('Enter room ID: ', (roomId) => {
              this.sendMessage({
                type: 'joinRoom',
                payload: { roomId: roomId.trim() }
              });
            });
          }
          break;
        case '5':
          console.log('Goodbye!');
          if (this.ws) {
            this.ws.close();
          }
          process.exit(0);
          break;
        default:
          console.log('Invalid option');
          this.showMainMenu();
      }
    });
  }

  showRoomMenu() {
    console.log('\n--- Room Menu ---');
    console.log('1. Wait for opponent');
    console.log('2. Leave room');
    console.log('3. Get game state');

    this.rl.question('\nSelect option: ', (answer) => {
      switch (answer.trim()) {
        case '1':
          console.log('Waiting for opponent to join...');
          // Just wait, server will notify when someone joins
          break;
        case '2':
          if (this.currentRoomId) {
            this.sendMessage({
              type: 'leaveRoom',
              payload: { roomId: this.currentRoomId }
            });
            this.currentRoomId = null;
            this.showMainMenu();
          }
          break;
        case '3':
          if (this.currentRoomId) {
            this.sendMessage({
              type: 'getGameState',
              payload: { roomId: this.currentRoomId }
            });
          }
          break;
        default:
          this.showRoomMenu();
      }
    });
  }

  /**
   * Show game menu - getPlayerMove equivalent
   * Players take turns selecting a position
   */
  showGameMenu() {
    if (!this.gameState || this.gameState.status !== 'playing') {
      this.showRoomMenu();
      return;
    }

    const isMyTurn = (this.gameState.currentPlayer === 'X' && this.gameState.playerXId === this.userId) ||
                     (this.gameState.currentPlayer === 'O' && this.gameState.playerOId === this.userId);

    if (isMyTurn) {
      console.log('\n--- Your Turn ---');
      console.log('Enter move as "row col" (e.g., "0 1" for top-middle)');
      console.log('Prevent choosing a cell that is already taken');
      console.log('Or type "menu" to go back');

      this.rl.question('\nEnter move: ', (answer) => {
        if (answer.trim().toLowerCase() === 'menu') {
          this.showRoomMenu();
        } else {
          const parts = answer.trim().split(/\s+/);
          if (parts.length === 2) {
            const row = parseInt(parts[0]);
            const col = parseInt(parts[1]);
            if (!isNaN(row) && !isNaN(col) && row >= 0 && row < 3 && col >= 0 && col < 3) {
              this.sendMessage({
                type: 'makeMove',
                payload: {
                  roomId: this.currentRoomId,
                  move: { row, col }
                }
              });
            } else {
              console.log('Invalid coordinates. Use numbers 0-2 for row and col');
              this.showGameMenu();
            }
          } else {
            console.log('Invalid format. Use "row col" (e.g., "0 1")');
            this.showGameMenu();
          }
        }
      });
    } else {
      console.log('\nWaiting for opponent\'s move...');
      // Just wait, server will notify when opponent moves
    }
  }
}

// Start the client
const client = new GameClient();
client.connect();

