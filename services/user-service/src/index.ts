import express, { Request, Response } from 'express';
import cors from 'cors';

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json());

// In-memory storage
interface User {
  id: string;
  username: string;
  createdAt: Date;
}

const users: Map<string, User> = new Map(); // username -> User
const usersById: Map<string, User> = new Map(); // id -> User

// Generate simple ID
function generateId(): string {
  return Math.random().toString(36).substring(2, 15);
}

// Register a new user
app.post('/users/register', (req: Request, res: Response) => {
  const { username } = req.body;

  if (!username || typeof username !== 'string' || username.trim().length === 0) {
    return res.status(400).json({ error: 'Username is required' });
  }

  const normalizedUsername = username.trim().toLowerCase();

  if (users.has(normalizedUsername)) {
    return res.status(409).json({ error: 'Username already exists' });
  }

  const user: User = {
    id: generateId(),
    username: normalizedUsername,
    createdAt: new Date()
  };

  users.set(normalizedUsername, user);
  usersById.set(user.id, user);

  res.status(201).json({
    id: user.id,
    username: user.username
  });
});

// Login (get user by username)
app.post('/users/login', (req: Request, res: Response) => {
  const { username } = req.body;

  if (!username || typeof username !== 'string') {
    return res.status(400).json({ error: 'Username is required' });
  }

  const normalizedUsername = username.trim().toLowerCase();
  const user = users.get(normalizedUsername);

  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  res.json({
    id: user.id,
    username: user.username
  });
});

// Get user by ID
app.get('/users/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const user = usersById.get(id);

  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  res.json({
    id: user.id,
    username: user.username
  });
});

// Get user by username
app.get('/users/username/:username', (req: Request, res: Response) => {
  const { username } = req.params;
  const normalizedUsername = username.trim().toLowerCase();
  const user = users.get(normalizedUsername);

  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  res.json({
    id: user.id,
    username: user.username
  });
});

// List all users (for debugging)
app.get('/users', (req: Request, res: Response) => {
  const userList = Array.from(users.values()).map(u => ({
    id: u.id,
    username: u.username
  }));
  res.json(userList);
});

app.listen(PORT, () => {
  console.log(`User Service running on port ${PORT}`);
});

