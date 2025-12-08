# Setup Guide

This guide will help you set up and run the Distributed Game System.

## Prerequisites

- Node.js (v18 or higher)
- npm (comes with Node.js)
- For mobile client: Android Studio (for Android builds)

## Step 1: Install Dependencies

Run the following command from the root directory:

```bash
npm run setup
```

This will:
1. Install root dependencies
2. Install all service dependencies
3. Install all client dependencies
4. Build all TypeScript services

Alternatively, you can install manually:

```bash
# Install root dependencies
npm install

# Install service dependencies
npm run install:services

# Install client dependencies
npm run install:clients

# Build services
npm run build:services
```

## Step 2: Start the Backend Services

Start all microservices in separate terminals or use the concurrent script:

```bash
npm run start:services
```

This starts:
- User Service on port 3001
- Room Service on port 3002
- Game Rules Service on port 3003
- WebSocket Gateway on port 3000

Or start them individually:

```bash
npm run start:user      # Terminal 1
npm run start:room      # Terminal 2
npm run start:game      # Terminal 3
npm run start:gateway   # Terminal 4
```

## Step 3: Run Clients

### CLI Client

```bash
cd clients/cli-client
npm start
```

### Web Client

```bash
cd clients/web-client
npm run dev
```

Then open http://localhost:5173 in your browser.

### Mobile Client (Android)

1. Build the web app:
```bash
cd clients/mobile-client
npm run build
```

2. Initialize Capacitor (first time only):
```bash
npx cap init
```

3. Add Android platform:
```bash
npx cap add android
```

4. Sync with Capacitor:
```bash
npx cap sync
```

5. Open in Android Studio:
```bash
npx cap open android
```

6. In Android Studio, build and run on an emulator or device.

**Note:** For mobile client to connect to your server, update the WebSocket URL in `clients/mobile-client/src/App.tsx` or set the `VITE_WS_URL` environment variable to your server's IP address (not localhost).

## Testing the System

1. Start all backend services
2. Open two browser windows/tabs with the web client
3. Login with different usernames in each
4. One player creates a room
5. The other player joins the room
6. Play Tic-Tac-Toe!

## Troubleshooting

### Services won't start
- Make sure ports 3000-3003 are not in use
- Check that all dependencies are installed
- Ensure TypeScript services are built (`npm run build:services`)

### WebSocket connection fails
- Verify the WebSocket Gateway is running on port 3000
- Check that all microservices are running
- For mobile, ensure the WebSocket URL points to the correct server IP

### Mobile client issues
- Make sure you've built the web app (`npm run build`)
- Run `npx cap sync` after any changes
- Check Android Studio console for errors

## Development Mode

For development, you can use `ts-node` to run services without building:

```bash
cd services/user-service
npm run dev
```

Similar for other services.

