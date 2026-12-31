import http from 'node:http';
import https from 'node:https';
import assert from 'node:assert/strict';

const hostname = 'centrallog.indiasouthcentral.cloudapp.azure.com';
const origin = `https://${hostname}`;

function request(url, options = {}) {
  return new Promise((resolve, reject) => {
    const transport = url.startsWith('https:') ? https : http;
    const req = transport.request(url, options, response => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', chunk => {
        body += chunk;
        if (body.length > 1048576) req.destroy(new Error('Response exceeds 1 MiB'));
      });
      response.on('error', reject);
      response.on('end', () => resolve({status: response.statusCode, headers: response.headers, body}));
    });
    const deadline = setTimeout(() => req.destroy(new Error('Request timed out')), 15000);
    req.on('close', () => clearTimeout(deadline));
    req.on('error', reject);
    req.end();
  });
}

const checks = [
  ['HTTP redirects to HTTPS', async () => {
    const response = await request(`http://${hostname}/`);
    assert.equal(response.status, 308);
    assert.equal(response.headers.location, `${origin}/`);
  }],
  ['Trusted HTTPS serves the website', async () => {
    assert.equal((await request(`${origin}/`)).status, 200);
  }],
  ['Database readiness', async () => {
    const response = await request(`${origin}/api/ready`);
    assert.equal(response.status, 200);
    assert.deepEqual(JSON.parse(response.body), {status: 'ready', database: 'connected'});
  }],
  ['HTTPS login preflight', async () => {
    const response = await request(`${origin}/api/v1/auth/login`, {
      method: 'OPTIONS',
      headers: {Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type'},
    });
    assert.equal(response.status, 204);
    assert.equal(response.headers['access-control-allow-origin'], origin);
    assert.equal(response.headers['access-control-allow-credentials'], 'true');
  }],
  ...['/metrics', '/api/metrics'].map(path => [`Metrics protected at ${path}`, async () => {
    assert.equal((await request(`${origin}${path}`)).status, 404);
  }]),
];

const results = await Promise.all(checks.map(async ([name, check]) => {
  try {
    await check();
    return {name, passed: true};
  } catch (error) {
    return {name, passed: false, error: error.message};
  }
}));
for (const result of results) console.log(`${result.passed ? 'PASS' : 'FAIL'} ${result.name}${result.error ? `: ${result.error}` : ''}`);
console.log('Successful account login, log filters and live stream require a separate authenticated browser check.');
if (results.some(result => !result.passed)) process.exitCode = 1;
