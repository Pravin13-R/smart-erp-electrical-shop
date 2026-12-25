import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { createApp } from './app.js';

async function start() {
  try {
    const conn = await connectDB();
    console.log(`Connected to MongoDB: ${conn.host}:${conn.port}/${conn.name}`);

    const app = createApp();
    const server = app.listen(env.PORT, () => {
      console.log(`Smart ERP server listening on http://localhost:${env.PORT}`);
    });

    const shutdown = async () => {
      console.log('Shutting down gracefully...');
      server.close(async () => {
        await disconnectDB();
        process.exit(0);
      });
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
}

start();
