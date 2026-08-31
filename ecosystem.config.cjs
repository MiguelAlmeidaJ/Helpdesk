const path = require('node:path');

const root = __dirname;
const logs = path.join(root, 'logs');

module.exports = {
  apps: [
    {
      name: 'allterus-api',
      cwd: path.join(root, 'apps', 'api'),
      script: 'dist/server.js',
      node_args: '--env-file=.env',
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
      kill_timeout: 10000,
      time: true,
      merge_logs: true,
      out_file: path.join(logs, 'api.out.log'),
      error_file: path.join(logs, 'api.error.log'),
      env_validation: {
        PORT: '3110'
      }
    },
    {
      name: 'allterus-worker',
      cwd: path.join(root, 'apps', 'api'),
      script: 'dist/worker.js',
      node_args: '--env-file=.env',
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '256M',
      time: true,
      merge_logs: true,
      out_file: path.join(logs, 'worker.out.log'),
      error_file: path.join(logs, 'worker.error.log')
    }
  ]
};
