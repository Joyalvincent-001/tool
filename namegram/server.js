const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const { generateNames, generateAlternativeHandles, toInstagramHandle } = require('./engine');
const {
  checkAllInternet,
  checkBatchInternet,
  findAvailableAlternatives
} = require('./availabilityChecker');

const PORT = Number(process.env.PORT) || 3456;
const STATIC_DIR = __dirname;
const ALLOWED_STATIC = new Set(['/index.html', '/styles.css', '/app.js', '/engine.js']);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(req, res, pathname) {
  const relPath = pathname === '/' ? '/index.html' : pathname;
  if (!ALLOWED_STATIC.has(relPath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const fullPath = path.join(STATIC_DIR, relPath);
  fs.readFile(fullPath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const { pathname } = parsedUrl;

  try {
    if (req.method === 'POST' && pathname === '/api/generate') {
      const body = await readJsonBody(req);
      const items = generateNames({
        keywords: body.keywords || '',
        description: body.description || '',
        style: body.style || 'auto',
        randomness: body.randomness || 'medium',
        length: body.length || 'any',
        count: Math.min(36, Math.max(6, Number(body.count) || 18)),
        excludeNames: Array.isArray(body.excludeNames) ? body.excludeNames : []
      });
      return sendJson(res, 200, { items });
    }

    if (req.method === 'POST' && pathname === '/api/check-internet') {
      const body = await readJsonBody(req);
      const handles = Array.isArray(body.handles) ? body.handles.slice(0, 36) : [];
      const results = await checkBatchInternet(handles, 3);
      return sendJson(res, 200, { results });
    }

    if (req.method === 'POST' && pathname === '/api/alternatives') {
      const body = await readJsonBody(req);
      const baseName = String(body.name || '');
      const keywords = Array.isArray(body.keywords) ? body.keywords : [];
      const altHandles =
        Array.isArray(body.altHandles) && body.altHandles.length
          ? body.altHandles
          : generateAlternativeHandles(baseName, keywords);

      const handleCheck = await findAvailableAlternatives(altHandles, 3, 4);
      const replacementCandidates = generateNames({
        keywords: keywords.join(' ') || baseName,
        description: body.description || '',
        style: body.style || 'auto',
        randomness: 'medium',
        length: body.length || 'any',
        count: 4,
        excludeNames: [baseName, ...(Array.isArray(body.excludeNames) ? body.excludeNames : [])]
      });

      const repHandles = replacementCandidates.map(c => c.instagramHandle);
      const repResults = await checkBatchInternet(repHandles, 2);
      const replacementNames = replacementCandidates.map(c => ({
        ...c,
        availability: repResults[c.instagramHandle] || null
      }));

      return sendJson(res, 200, {
        baseHandle: toInstagramHandle(baseName),
        handleAlternatives: handleCheck.available.length
          ? handleCheck.available
          : handleCheck.checked.slice(0, 3),
        replacementNames
      });
    }

    if (req.method === 'GET' && pathname === '/api/check-single') {
      const handle = parsedUrl.searchParams.get('handle') || '';
      const result = await checkAllInternet(handle);
      let alternatives = [];
      if (result.needsAlternative) {
        const altList = generateAlternativeHandles(handle, []);
        const altCheck = await findAvailableAlternatives(altList, 3, 4);
        alternatives = altCheck.available.length
          ? altCheck.available
          : altCheck.checked.slice(0, 3);
      }
      return sendJson(res, 200, { result, alternatives });
    }

    if (req.method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, service: 'NameGram' });
    }

    if (req.method === 'GET') {
      return serveStatic(req, res, pathname);
    }

    res.writeHead(405);
    res.end('Method Not Allowed');
  } catch (err) {
    sendJson(res, 400, { error: err.message || 'Bad request' });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`NameGram running at http://localhost:${PORT}`);
});
