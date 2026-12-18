// Run the site on your own computer: `npm run dev` (reads settings from a .env file).
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const envFile = path.join(__dirname, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const handler = require('./lib/app');
const port = Number(process.env.PORT || 3000);
http.createServer(handler).listen(port, () => console.log(`Running on http://localhost:${port}`));
