module.exports = {
  apps: [
    {
      name: 'claude-manager-server',
      cwd: '/opt/claude-manager/apps/server',
      script: 'bun',
      args: 'run dist/index.js',
      env: {
        PORT: 3001,
        DATABASE_URL: '/data/claude-manager.db',
        NODE_ENV: 'production'
      },
      watch: false,
      instances: 1,
      autorestart: true,
      max_memory_restart: '1G'
    },
    {
      name: 'claude-manager-web',
      cwd: '/opt/claude-manager/apps/web',
      script: 'npm',
      args: 'start',
      env: {
        PORT: 3000,
        NODE_ENV: 'production',
        NEXT_PUBLIC_API_URL: 'https://desarrollo.victalejo.dev/api',
        NEXT_PUBLIC_WS_URL: 'wss://desarrollo.victalejo.dev'
      },
      watch: false,
      instances: 1,
      autorestart: true,
      max_memory_restart: '500M'
    }
  ]
};
