/**
 * Tic-Tac-Toe Game Logic
 * Simple, clean implementation with separate functions
 * Shared across all clients for consistency
 */

export type Player = 'X' | 'O';
export type CellValue = Player | null;
export type Board = CellValue[][];
export type GameStatus = 'playing' | 'X_WON' | 'O_WON' | 'DRAW';

export interface GameState {
  board: Board;
  currentPlayer: Player;
  status: GameStatus;
}

/**
 * Initialize a 3x3 board with all null values
 */
export function initializeBoard(): Board {
  return [
    [null, null, null],
    [null, null, null],
    [null, null, null]
  ];
}

/**
 * Display the board in console (for debugging)
 */
export function printBoard(board: Board): void {
  console.log('\n--- Board ---');
  for (let row = 0; row < 3; row++) {
    let line = '  ';
    for (let col = 0; col < 3; col++) {
      const cell = board[row][col] || ' ';
      line += cell + (col < 2 ? ' | ' : '');
    }
    console.log(line);
    if (row < 2) {
      console.log('  ---------');
    }
  }
}

/**
 * Place a mark (X or O) on the board at the specified position
 * Returns true if successful, false if cell is already taken
 */
export function placeMark(
  board: Board,
  row: number,
  col: number,
  player: Player
): boolean {
  // Check if position is valid
  if (row < 0 || row > 2 || col < 0 || col > 2) {
    return false;
  }

  // Check if cell is already taken
  if (board[row][col] !== null) {
    return false;
  }

  // Place the mark
  board[row][col] = player;
  return true;
}

/**
 * Check if a player has won
 * Checks: 3 in a row horizontally, vertically, or diagonally
 */
export function checkWinner(board: Board): Player | null {
  // Check rows (horizontal)
  for (let row = 0; row < 3; row++) {
    if (
      board[row][0] &&
      board[row][0] === board[row][1] &&
      board[row][1] === board[row][2]
    ) {
      return board[row][0] as Player;
    }
  }

  // Check columns (vertical)
  for (let col = 0; col < 3; col++) {
    if (
      board[0][col] &&
      board[0][col] === board[1][col] &&
      board[1][col] === board[2][col]
    ) {
      return board[0][col] as Player;
    }
  }

  // Check diagonals
  // Top-left to bottom-right
  if (
    board[0][0] &&
    board[0][0] === board[1][1] &&
    board[1][1] === board[2][2]
  ) {
    return board[0][0] as Player;
  }

  // Top-right to bottom-left
  if (
    board[0][2] &&
    board[0][2] === board[1][1] &&
    board[1][1] === board[2][0]
  ) {
    return board[0][2] as Player;
  }

  return null;
}

/**
 * Check if the board is full (draw condition)
 */
export function checkDraw(board: Board): boolean {
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      if (board[row][col] === null) {
        return false; // Found an empty cell
      }
    }
  }
  return true; // Board is full
}

/**
 * Switch player from X to O or O to X
 */
export function switchPlayer(currentPlayer: Player): Player {
  return currentPlayer === 'X' ? 'O' : 'X';
}

/**
 * Process a move: place mark, check for winner/draw, switch player
 * Returns the updated game state
 */
export function processMove(
  board: Board,
  row: number,
  col: number,
  currentPlayer: Player
): GameState {
  // Create a copy of the board to avoid mutating the original
  const newBoard: Board = board.map(row => [...row]);

  // Place the mark
  const success = placeMark(newBoard, row, col, currentPlayer);
  if (!success) {
    throw new Error('Invalid move: cell is already taken');
  }

  // Check for winner
  const winner = checkWinner(newBoard);
  if (winner) {
    return {
      board: newBoard,
      currentPlayer,
      status: winner === 'X' ? 'X_WON' : 'O_WON'
    };
  }

  // Check for draw
  if (checkDraw(newBoard)) {
    return {
      board: newBoard,
      currentPlayer,
      status: 'DRAW'
    };
  }

  // Game continues, switch player
  return {
    board: newBoard,
    currentPlayer: switchPlayer(currentPlayer),
    status: 'playing'
  };
}





