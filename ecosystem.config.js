module.exports = {
  apps: [
    {
      name: 'claude-manager-server',
      cwd: '/home/victalejo/Claude-Code-Manager/apps/server',
      script: 'bun',
      args: 'run dist/index.js',
      env: {
        PORT: 3001,
        DATABASE_URL: '/home/victalejo/Claude-Code-Manager/data/claude-manager.db',
        JWT_SECRET: 'e151e317495cd5134fcc2c129649c139baf775697df32b3047006e7aa9149d73',
        NODE_ENV: 'production',
        MAX_CONCURRENT_SESSIONS: 10,
        MAX_COST_PER_DAY_USD: 50,
      },
      watch: false,
      instances: 1,
      autorestart: true,
      max_memory_restart: '1G',
    },
    {
      name: 'claude-manager-web',
      cwd: '/home/victalejo/Claude-Code-Manager/apps/web',
      // Use Node (not Bun) to run Next — `next start` uses Node-internal APIs that
      // crash under Bun's runtime with "Cannot read properties of undefined (reading 'bind')".
      script: 'node_modules/.bin/next',
      args: 'start',
      interpreter: '/home/victalejo/.nvm/versions/node/v25.9.0/bin/node',
      env: {
        PORT: 3000,
        NODE_ENV: 'production',
        NEXT_PUBLIC_API_URL: 'https://code.victalejo.dev',
        NEXT_PUBLIC_WS_URL: 'wss://code.victalejo.dev',
      },
      watch: false,
      instances: 1,
      autorestart: true,
      max_memory_restart: '500M',
    },
  ],
};
