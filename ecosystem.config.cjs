module.exports = {
  apps: [
    {
      name: 'verimem-api',
      script: './dist/cli.js',
      args: 'serve',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '300M',
      env: {
        NODE_ENV: 'production',
        PORT: 3456,
        DB_PATH: './data/verimem.db'
      }
    }
  ]
};
