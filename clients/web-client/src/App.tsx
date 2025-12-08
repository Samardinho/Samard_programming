import { useState, useEffect, useRef } from 'react';
import './App.css';

interface ClientMessage {
  type: string;
  payload?: any;
}

interface ServerMessage {
  type: string;
  payload?: any;
}

interface GameState {
  roomId: string;
  board: (string | null)[][];
  status: string;
  currentPlayer: 'X' | 'O';
  playerXId: string | null;
  playerOId: string | null;
}

interface Room {
  id: string;
  name: string;
  status: string;
  player1Id: string | null;
  player2Id: string | null;
}

type View = 'login' | 'main' | 'room' | 'game';

function App() {
  const [view, setView] = useState<View>('login');
  const [username, setUsername] = useState('');
  const [userId, setUserId] = useState<string | null>(null);
  const [currentRoomId, setCurrentRoomId] = useState<string | null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomName, setRoomName] = useState('');
  const [joinRoomId, setJoinRoomId] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    connectWebSocket();
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  // Debug: Log gameState changes
  useEffect(() => {
    if (gameState) {
      console.log('GameState updated:', {
        status: gameState.status,
        currentPlayer: gameState.currentPlayer,
        board: gameState.board,
        boardString: JSON.stringify(gameState.board),
        boardType: typeof gameState.board,
        boardLength: gameState.board?.length,
        firstRow: gameState.board?.[0],
        firstCell: gameState.board?.[0]?.[0],
        playerXId: gameState.playerXId,
        playerOId: gameState.playerOId
      });
    }
  }, [gameState]);

  const connectWebSocket = () => {
    const ws = new WebSocket('ws://localhost:3000');
    wsRef.current = ws;

    ws.onopen = () => {
      console.log('Connected to WebSocket server');
      setMessage('Connected to server');
    };

    ws.onmessage = (event) => {
      const data: ServerMessage = JSON.parse(event.data);
      handleServerMessage(data);
    };

    ws.onerror = (error) => {
      console.error('WebSocket error:', error);
      setError('Connection error');
    };

    ws.onclose = () => {
      console.log('Disconnected from server');
      setMessage('Disconnected from server');
    };
  };

  const sendMessage = (msg: ClientMessage) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg));
    } else {
      setError('Not connected to server');
    }
  };

  const handleServerMessage = (msg: ServerMessage) => {
    setError('');
    setMessage('');

    switch (msg.type) {
      case 'loginSuccess':
        setUserId(msg.payload.userId);
        setUsername(msg.payload.username);
        setView('main');
        setMessage(`Logged in as ${msg.payload.username}`);
        break;

      case 'loginError':
        setError(msg.payload.message);
        break;

      case 'roomCreated':
        setCurrentRoomId(msg.payload.room.id);
        setView('room');
        setMessage(`Room created: ${msg.payload.room.id}`);
        break;

      case 'roomJoined':
        setCurrentRoomId(msg.payload.room.id);
        if (msg.payload.room.status === 'active') {
          setView('game');
        } else {
          setView('room');
        }
        setMessage(`Joined room: ${msg.payload.room.id}`);
        break;

      case 'stateUpdate':
        if (msg.payload.gameState) {
          // Create a new object to ensure React detects the change
          // Deep copy the board to ensure React re-renders
          const board = msg.payload.gameState.board;
          let newBoard: (string | null)[][];
          
          if (board && Array.isArray(board) && board.length === 3) {
            newBoard = board.map((row: any) => {
              if (Array.isArray(row) && row.length === 3) {
                return row.map((cell: any) => {
                  // Ensure cell is 'X', 'O', or null
                  if (cell === 'X' || cell === 'O') {
                    return cell;
                  }
                  return null;
                });
              }
              return [null, null, null];
            });
          } else {
            newBoard = [[null, null, null], [null, null, null], [null, null, null]];
          }
          
          const newGameState = {
            ...msg.payload.gameState,
            board: newBoard
          };
          
          console.log('Received stateUpdate:', {
            status: newGameState.status,
            currentPlayer: newGameState.currentPlayer,
            board: newGameState.board,
            boardString: JSON.stringify(newGameState.board),
            move: msg.payload.move,
            rawBoard: board
          });
          
          setGameState(newGameState);
          // If we have gameState and room is active, go to game view
          if (msg.payload.room && msg.payload.room.status === 'active') {
            setView('game');
          } else if (newGameState.status !== 'playing') {
            setView('room');
          }
        } else if (msg.payload.room) {
          // If room becomes active but no gameState yet, still go to game view
          // The gameState will be sent separately
          if (msg.payload.room.status === 'active') {
            setView('game');
          }
        }
        break;

      case 'gameState':
        // Create a new object to ensure React detects the change
        // Deep copy the board to ensure React re-renders
        const boardFromServer = msg.payload.gameState.board;
        let newBoardFromServer: (string | null)[][];
        
        if (boardFromServer && Array.isArray(boardFromServer) && boardFromServer.length === 3) {
          newBoardFromServer = boardFromServer.map((row: any) => {
            if (Array.isArray(row) && row.length === 3) {
              return row.map((cell: any) => {
                // Ensure cell is 'X', 'O', or null
                if (cell === 'X' || cell === 'O') {
                  return cell;
                }
                return null;
              });
            }
            return [null, null, null];
          });
        } else {
          newBoardFromServer = [[null, null, null], [null, null, null], [null, null, null]];
        }
        
        const newGameStateFromServer = {
          ...msg.payload.gameState,
          board: newBoardFromServer
        };
        
        console.log('Received gameState:', {
          status: newGameStateFromServer.status,
          currentPlayer: newGameStateFromServer.currentPlayer,
          board: newGameStateFromServer.board,
          boardString: JSON.stringify(newGameStateFromServer.board),
          rawBoard: boardFromServer
        });
        
        setGameState(newGameStateFromServer);
        setView('game');
        break;

      case 'gameOver':
        // Update game state first
        if (msg.payload.gameState) {
          const boardFromGameOver = msg.payload.gameState.board;
          let newBoardFromGameOver: (string | null)[][];
          
          if (boardFromGameOver && Array.isArray(boardFromGameOver) && boardFromGameOver.length === 3) {
            newBoardFromGameOver = boardFromGameOver.map((row: any) => {
              if (Array.isArray(row) && row.length === 3) {
                return row.map((cell: any) => {
                  if (cell === 'X' || cell === 'O') {
                    return cell;
                  }
                  return null;
                });
              }
              return [null, null, null];
            });
          } else {
            newBoardFromGameOver = [[null, null, null], [null, null, null], [null, null, null]];
          }
          
          setGameState({
            ...msg.payload.gameState,
            board: newBoardFromGameOver
          });
        }
        
        setView('room');
        const winner = msg.payload.winner;
        const status = msg.payload.status || msg.payload.gameState?.status;
        
        // Determine winner more reliably
        let actualWinner = winner;
        if (!actualWinner && status !== 'DRAW') {
          // Fallback: determine winner from game state
          if (status === 'X_WON' && msg.payload.gameState?.playerXId) {
            actualWinner = msg.payload.gameState.playerXId;
          } else if (status === 'O_WON' && msg.payload.gameState?.playerOId) {
            actualWinner = msg.payload.gameState.playerOId;
          }
        }
        
        // Debug logging
        console.log('Game Over received:', {
          status,
          winner,
          actualWinner,
          userId,
          playerXId: msg.payload.gameState?.playerXId,
          playerOId: msg.payload.gameState?.playerOId,
          isWinner: actualWinner === userId,
          winnerType: typeof actualWinner,
          userIdType: typeof userId
        });
        
        // Determine message based on game result
        if (status === 'DRAW') {
          setMessage('🤝 It\'s a draw!');
        } else if (actualWinner && userId && String(actualWinner) === String(userId)) {
          // Use String() comparison to handle any type mismatches
          setMessage('🎉 You won!');
        } else if (actualWinner && userId) {
          // There's a winner, but it's not the current user
          setMessage('😢 You lost!');
        } else {
          setMessage('⚠️ Game ended');
        }
        break;

      case 'illegalMove':
        setError(msg.payload.message);
        break;

      case 'roomsList':
        setRooms(msg.payload.rooms);
        break;

      case 'error':
        setError(msg.payload.message);
        break;
    }
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (username.trim()) {
      sendMessage({
        type: 'login',
        payload: { username: username.trim() }
      });
    }
  };

  const handleCreateRoom = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage({
      type: 'createRoom',
      payload: { roomName: roomName.trim() || undefined }
    });
    setRoomName('');
  };

  const handleJoinRoom = (roomId: string) => {
    sendMessage({
      type: 'joinRoom',
      payload: { roomId }
    });
  };

  /**
   * Handle player move - getPlayerMove equivalent
   * Players take turns selecting a position
   */
  const handleMakeMove = (row: number, col: number) => {
    if (!currentRoomId) return;
    
    // Send move to server
    // Server will validate, place mark, check winner/draw, and switch player
    sendMessage({
      type: 'makeMove',
      payload: {
        roomId: currentRoomId,
        move: { row, col }
      }
    });
  };

  const handleLeaveRoom = () => {
    if (currentRoomId) {
      sendMessage({
        type: 'leaveRoom',
        payload: { roomId: currentRoomId }
      });
      setCurrentRoomId(null);
      setGameState(null);
      setView('main');
    }
  };

  const handleGetRooms = () => {
    sendMessage({ type: 'getRooms' });
  };

  const isMyTurn = () => {
    if (!gameState || gameState.status !== 'playing') return false;
    return (gameState.currentPlayer === 'X' && gameState.playerXId === userId) ||
           (gameState.currentPlayer === 'O' && gameState.playerOId === userId);
  };

  const getMySymbol = () => {
    if (!gameState) return null;
    return gameState.playerXId === userId ? 'X' : 'O';
  };

  return (
    <div className="app">
      <div className="container">
        <h1>🎮 Distributed Game System</h1>

        {message && <div className="message">{message}</div>}
        {error && <div className="error">{error}</div>}

        {view === 'login' && (
          <div className="card">
            <h2>Login</h2>
            <form onSubmit={handleLogin}>
              <input
                type="text"
                placeholder="Enter username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
              <button type="submit">Login</button>
            </form>
          </div>
        )}

        {view === 'main' && (
          <div className="card">
            <h2>Welcome, {username}!</h2>
            <div className="button-group">
              <form onSubmit={handleCreateRoom} className="inline-form">
                <input
                  type="text"
                  placeholder="Room name (optional)"
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                />
                <button type="submit">Create Room</button>
              </form>
              <button onClick={handleGetRooms}>List Rooms</button>
            </div>

            {rooms.length > 0 && (
              <div className="rooms-list">
                <h3>Available Rooms</h3>
                {rooms.map((room) => {
                  const isMyRoom = room.player1Id === userId || room.player2Id === userId;
                  const canJoin = room.status === 'waiting' && !isMyRoom && (!room.player1Id || !room.player2Id);
                  return (
                    <div key={room.id} className="room-item">
                      <div>
                        <strong>{room.name}</strong> ({room.id})
                        <br />
                        Status: {room.status} | Players: {room.player1Id ? '1' : '0'}/{room.player2Id ? '2' : '0'}
                        {isMyRoom && <span> (Your room)</span>}
                      </div>
                      <button 
                        onClick={() => handleJoinRoom(room.id)}
                        disabled={!canJoin}
                      >
                        {isMyRoom ? 'Your Room' : canJoin ? 'Join' : 'Unavailable'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="button-group">
              <input
                type="text"
                placeholder="Room ID to join"
                value={joinRoomId}
                onChange={(e) => setJoinRoomId(e.target.value)}
              />
              <button onClick={() => handleJoinRoom(joinRoomId)}>
                Join by ID
              </button>
            </div>
          </div>
        )}

        {view === 'room' && (
          <div className="card">
            <h2>Room: {currentRoomId}</h2>
            <p>Waiting for opponent to join...</p>
            <button onClick={handleLeaveRoom}>Leave Room</button>
          </div>
        )}

        {/* Game View - Display board after each turn */}
        {view === 'game' && gameState && (
          <div className="card">
            <h2>Game - Room: {currentRoomId}</h2>
            <div className="game-info">
              <p>Your symbol: <strong>{getMySymbol()}</strong></p>
              <p>Current player: <strong>{gameState.currentPlayer}</strong> (X always starts)</p>
              <p>Status: <strong>{gameState.status}</strong></p>
            </div>

            {/* Display the board after each turn */}
            <div className="board">
              {gameState.board && gameState.board.length === 3 ? (
                gameState.board.map((row, rowIndex) => (
                  <div key={rowIndex} className="board-row">
                    {row && row.length === 3 ? (
                      row.map((cell, colIndex) => {
                        // Get cell value: explicitly handle null/undefined to show X, O, or empty space
                        const cellValue = (cell === null || cell === undefined || cell === '') ? ' ' : String(cell);
                        const isCellTaken = cell !== null && cell !== undefined && cell !== '';
                        const canClick = isMyTurn() && !isCellTaken && gameState.status === 'playing';
                        
                        // Debug: log cell values
                        if (rowIndex === 0 && colIndex === 0) {
                          console.log('Rendering board - First cell:', { cell, cellValue, isCellTaken, board: gameState.board });
                        }
                        
                        return (
                          <button
                            key={`${rowIndex}-${colIndex}`}
                            className="cell"
                            onClick={() => {
                              // Prevent choosing a cell that is already taken
                              if (canClick) {
                                console.log(`Making move: row=${rowIndex}, col=${colIndex}`);
                                handleMakeMove(rowIndex, colIndex);
                              }
                            }}
                            disabled={!canClick}
                            style={{ 
                              minWidth: '60px', 
                              minHeight: '60px',
                              fontSize: '32px',
                              fontWeight: 'bold',
                              color: cellValue === 'X' ? '#e74c3c' : cellValue === 'O' ? '#3498db' : '#333',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center'
                            }}
                            title={`Cell [${rowIndex}, ${colIndex}]: ${cellValue === ' ' ? 'Empty' : cellValue}`}
                          >
                            {cellValue === ' ' ? '\u00A0' : cellValue}
                          </button>
                        );
                      })
                    ) : (
                      <div>Invalid row data</div>
                    )}
                  </div>
                ))
              ) : (
                <div>Board not initialized properly</div>
              )}
            </div>

            {!isMyTurn() && gameState.status === 'playing' && (
              <p className="waiting">Waiting for opponent's move...</p>
            )}

            <button onClick={handleLeaveRoom}>Leave Game</button>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;

