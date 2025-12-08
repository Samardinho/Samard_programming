# Quick Start Guide

## 1. Install Everything

```bash
npm run setup
```

## 2. Start Backend Services

In one terminal:
```bash
npm run start:services
```

This starts all 4 services:
- User Service (3001)
- Room Service (3002)  
- Game Rules Service (3003)
- WebSocket Gateway (3000)

## 3. Start a Client

### Option A: Web Client (Easiest)
```bash
cd clients/web-client
npm run dev
```
Open http://localhost:5173

### Option B: CLI Client
```bash
cd clients/cli-client
npm start
```

### Option C: Mobile Client
See SETUP.md for detailed Android setup instructions.

## 4. Play!

1. Open two browser windows (or use CLI + Web)
2. Login with different usernames
3. One player creates a room
4. Other player joins the room
5. Play Tic-Tac-Toe!

## Troubleshooting

**Services won't start?**
- Check if ports 3000-3003 are free
- Make sure you ran `npm run setup`
- Try building services: `npm run build:services`

**WebSocket connection fails?**
- Ensure WebSocket Gateway is running (port 3000)
- Check browser console for errors
- Verify all services are running

**Need to restart?**
- Stop services (Ctrl+C)
- Restart: `npm run start:services`

