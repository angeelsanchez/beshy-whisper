// staging copy of beshy-whisper's ecosystem.config.js — see prod's file for the
// full PM2 gotchas writeup (reread-on-restart, decorative memory limits, the
// node_modules/.bin/next shell-wrapper trap). Same fixes applied here:
// - script points at the real JS entrypoint, not the .bin/next wrapper
// - to apply any change to this file: pm2 delete beshy-whisper-staging &&
//   pm2 start ecosystem.config.js && pm2 save (bare `pm2 restart` will NOT
//   reread this file)
// - max_memory_restart below is a starting guess, not a measured steady-state
//   value; re-check with `ps -o pid,ppid,rss,comm --ppid <pid>` after a few
//   days of real usage before trusting it.

module.exports = {
  apps: [{
    name: 'beshy-whisper-staging',
    script: './node_modules/next/dist/bin/next',
    args: 'start -p 4001',
    cwd: __dirname,
    env_file: '.env.local',
    max_memory_restart: '512M'
  }]
};
