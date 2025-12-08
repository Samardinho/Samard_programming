# Distributed Two Person Game System

A microservices-based distributed game system for a two-player, turn-based game with WebSocket communication.

## Architecture

The system consists of:

### Backend Microservices (HTTP/REST)

1. **User Service** (Port 3001)
   - User registration and authentication
   - In-memory user storage
   - REST endpoints for user management

2. **Room Service** (Port 3002)
   - Game room creation and management
   - Player joining/leaving rooms
   - Room state tracking
   - Communicates with User Service via HTTP

3. **Game Rules Service** (Port 3003)
   - Game logic implementation (Tic-Tac-Toe)
   - Move validation
   - Win/lose/draw detection
   - Game state management per room

4. **WebSocket Gateway** (Port 3000)
   - WebSocket server for real-time client communication
   - Routes messages to appropriate microservices
   - Broadcasts game events to connected clients

### Clients (WebSocket)

1. **CLI Client** - Command-line interface
2. **Web Client** - React + Vite browser application
3. **Mobile Client** - Capacitor-wrapped Android app

## Technology Stack

- **Backend**: TypeScript, Node.js, Express
- **WebSocket**: `ws` library
- **Web Client**: React + Vite + TypeScript
- **Mobile**: Capacitor (Android)

## Setup Instructions

### Prerequisites

- Node.js (v18 or higher)
- npm or yarn

### Installation

```bash
# Install all dependencies
npm run install:all
```

### Running the System

#### Start All Services

```bash
npm run start:services
```

This starts all microservices concurrently:
- User Service: http://localhost:3001
- Room Service: http://localhost:3002
- Game Rules Service: http://localhost:3003
- WebSocket Gateway: ws://localhost:3000

#### Start Individual Services

```bash
npm run start:user      # User Service
npm run start:room      # Room Service
npm run start:game      # Game Rules Service
npm run start:gateway   # WebSocket Gateway
```

### Running Clients

#### CLI Client

```bash
cd clients/cli-client
npm start
```

#### Web Client

```bash
cd clients/web-client
npm run dev
```

Then open http://localhost:5173 in your browser.

#### Mobile Client

```bash
cd clients/mobile-client
npm run build
npx cap sync
npx cap open android
```

## WebSocket Message Protocol

All communication between clients and the WebSocket Gateway uses JSON messages with a `type` and optional `payload` field.

### Client → Server Messages

#### Login
```json
{
  "type": "login",
  "payload": {
    "username": "player1"
  }
}
```

#### Create Room
```json
{
  "type": "createRoom",
  "payload": {
    "roomName": "My Game Room"
  }
}
```

#### Join Room
```json
{
  "type": "joinRoom",
  "payload": {
    "roomId": "abc123"
  }
}
```

#### Make Move
```json
{
  "type": "makeMove",
  "payload": {
    "roomId": "abc123",
    "move": {
      "row": 0,
      "col": 1
    }
  }
}
```

#### Leave Room
```json
{
  "type": "leaveRoom",
  "payload": {
    "roomId": "abc123"
  }
}
```

#### Get Rooms List
```json
{
  "type": "getRooms"
}
```

#### Get Game State
```json
{
  "type": "getGameState",
  "payload": {
    "roomId": "abc123"
  }
}
```

### Server → Client Messages

#### Login Success
```json
{
  "type": "loginSuccess",
  "payload": {
    "userId": "user123",
    "username": "player1"
  }
}
```

#### Room Created
```json
{
  "type": "roomCreated",
  "payload": {
    "room": {
      "id": "abc123",
      "name": "My Game Room",
      "status": "waiting",
      "player1Id": "user123",
      "player2Id": null
    }
  }
}
```

#### Room Joined
```json
{
  "type": "roomJoined",
  "payload": {
    "room": {
      "id": "abc123",
      "status": "active",
      "player1Id": "user123",
      "player2Id": "user456"
    }
  }
}
```

#### State Update
```json
{
  "type": "stateUpdate",
  "payload": {
    "gameState": {
      "roomId": "abc123",
      "board": [["X", "O", null], [null, "X", null], [null, null, null]],
      "status": "playing",
      "currentPlayer": "O",
      "playerXId": "user123",
      "playerOId": "user456"
    },
    "move": {
      "row": 0,
      "col": 0,
      "player": "user123"
    }
  }
}
```

#### Game Over
```json
{
  "type": "gameOver",
  "payload": {
    "gameState": { ... },
    "winner": "user123",
    "status": "X_WON"
  }
}
```

#### Error Messages
```json
{
  "type": "error" | "loginError" | "illegalMove",
  "payload": {
    "message": "Error description"
  }
}
```

## Game: Tic-Tac-Toe

The system implements a simple Tic-Tac-Toe game:
- 3x3 grid
- Two players (X and O)
- Turn-based gameplay
- Win detection (rows, columns, diagonals)
- Draw detection

## Architecture Diagram

```
┌─────────────┐     WebSocket      ┌──────────────────┐
│   Clients   │◄───────────────────►│ WebSocket Gateway│
│             │                     │   (Port 3000)    │
│ - CLI       │                     └────────┬─────────┘
│ - Web       │                              │
│ - Mobile    │                              │ HTTP/REST
└─────────────┘                              │
                                             ▼
                    ┌─────────────────────────────────────┐
                    │                                     │
         ┌───────────┴──────────┐              ┌──────────┴──────────┐
         │                      │              │                    │
    ┌────▼─────┐         ┌──────▼──────┐  ┌───▼──────┐      ┌──────▼──────┐
    │   User   │         │    Room     │  │   Game   │      │   (Future)  │
    │ Service  │         │  Service   │  │  Rules   │      │  Services   │
    │ :3001    │         │   :3002    │  │ Service  │      │             │
    └──────────┘         └────────────┘  │  :3003   │      └─────────────┘
                                         └──────────┘
```

## Project Structure

```
.
├── services/
│   ├── user-service/          # User registration & authentication
│   │   ├── src/
│   │   │   └── index.ts
│   │   ├── package.json
│   │   └── tsconfig.json
│   ├── room-service/          # Game room management
│   │   ├── src/
│   │   │   └── index.ts
│   │   ├── package.json
│   │   └── tsconfig.json
│   ├── game-rules-service/    # Game logic (Tic-Tac-Toe)
│   │   ├── src/
│   │   │   └── index.ts
│   │   ├── package.json
│   │   └── tsconfig.json
│   └── websocket-gateway/     # WebSocket server & coordination
│       ├── src/
│       │   └── index.ts
│       ├── package.json
│       └── tsconfig.json
├── clients/
│   ├── cli-client/            # Command-line interface
│   │   ├── src/
│   │   │   └── index.ts
│   │   ├── package.json
│   │   └── tsconfig.json
│   ├── web-client/            # React web application
│   │   ├── src/
│   │   │   ├── App.tsx
│   │   │   ├── App.css
│   │   │   └── main.tsx
│   │   ├── package.json
│   │   └── vite.config.ts
│   └── mobile-client/         # Capacitor mobile app
│       ├── src/
│       │   ├── App.tsx
│       │   ├── App.css
│       │   └── main.tsx
│       ├── package.json
│       └── capacitor.config.ts
├── package.json              # Root package.json
├── README.md
└── SETUP.md
```

## Development Notes

- All services use in-memory storage (no database)
- Services communicate via HTTP REST APIs
- Clients communicate via WebSocket
- The system is designed for academic demonstration of microservices architecture
- All code is written in TypeScript for type safety
- Services are built before running (TypeScript compilation)

## Quick Start

1. **Install dependencies:**
   ```bash
   npm run setup
   ```

2. **Start all services:**
   ```bash
   npm run start:services
   ```

3. **Run a client:**
   - CLI: `cd clients/cli-client && npm start`
   - Web: `cd clients/web-client && npm run dev`
   - Mobile: See SETUP.md for Android setup

## Service Endpoints

### User Service (Port 3001)
- `POST /users/register` - Register new user
- `POST /users/login` - Login user
- `GET /users/:id` - Get user by ID
- `GET /users/username/:username` - Get user by username
- `GET /users` - List all users

### Room Service (Port 3002)
- `POST /rooms` - Create room
- `GET /rooms` - List all rooms
- `GET /rooms/:id` - Get room by ID
- `POST /rooms/:id/join` - Join room
- `POST /rooms/:id/leave` - Leave room
- `PATCH /rooms/:id/status` - Update room status
- `PATCH /rooms/:id/turn` - Update current turn

### Game Rules Service (Port 3003)
- `GET /games/:roomId` - Get game state
- `POST /games/:roomId/init` - Initialize game
- `POST /games/:roomId/move` - Make a move
- `POST /games/:roomId/reset` - Reset game

### WebSocket Gateway (Port 3000)
- WebSocket connection for real-time communication
- See WebSocket Message Protocol section above

