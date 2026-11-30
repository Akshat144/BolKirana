const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

// Dynamic ESM loader so Vercel serverless handlers in /api work identically inside Docker
async function runApiHandler(handlerFile, req, res, parsedUrl) {
  req.query = Object.fromEntries(parsedUrl.searchParams.entries());
  res.status = function (code) {
    res.statusCode = code;
    return res;
  };
  res.json = function (obj) {
    if (!res.headersSent) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
    }
    res.end(JSON.stringify(obj));
    return res;
  };
  res.send = function (body) {
    res.end(typeof body === 'string' ? body : JSON.stringify(body));
    return res;
  };

  try {
    const mod = await import('file://' + path.join(__dirname, 'api', handlerFile));
    await mod.default(req, res);
  } catch (err) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: false, error: err.message }));
  }
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = parsedUrl.pathname;

  if (pathname === '/api/stores') {
    return runApiHandler('stores.js', req, res, parsedUrl);
  }
  if (pathname === '/api/whisper') {
    return runApiHandler('whisper.js', req, res, parsedUrl);
  }
  if (pathname === '/api/twilio-voice') {
    return runApiHandler('twilio-voice.js', req, res, parsedUrl);
  }

  // Serve static files from /public
  let safePath = pathname === '/' ? '/index.html' : pathname;
  const filePath = path.join(PUBLIC_DIR, path.normalize(safePath));

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.statusCode = 403;
    return res.end('Forbidden');
  }

  fs.stat(filePath, (err, stats) => {
    const target = !err && stats.isFile() ? filePath : path.join(PUBLIC_DIR, 'index.html');
    const ext = path.extname(target).toLowerCase();
    res.statusCode = 200;
    res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
    res.setHeader('Permissions-Policy', 'microphone=(self)');
    fs.createReadStream(target).pipe(res);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`BolKirana running on http://0.0.0.0:${PORT}`);
});
