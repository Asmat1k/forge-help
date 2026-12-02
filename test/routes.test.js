import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { app, clickWithPuppeteer } from '../index.js';
let server, fixture, base, fixtures;
before(async () => {
  fixture = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=UTF-8');
    if (req.url === '/template') res.end('p #{random2}\np #{random3}');
    else if (req.url === '/missing') { res.statusCode = 404; res.end('missing'); }
    else res.end(`<input id="inp"><button id="bt">Go</button><script>
      document.querySelector('#bt').onclick = () => setTimeout(() => {
        document.querySelector('#inp').value = '42';
      }, 100);</script>`);
  }).listen(0, '127.0.0.1');
  server = app.listen(0, '127.0.0.1');
  await Promise.all([once(server, 'listening'), once(fixture, 'listening')]);
  base = `http://127.0.0.1:${server.address().port}`;
  fixtures = `http://127.0.0.1:${fixture.address().port}`;
});
after(async () => { await Promise.all([new Promise(r => server.close(r)), new Promise(r => fixture.close(r))]); });
test('login, CORS and trailing slashes', async () => {
  for (const path of ['/login', '/login/']) {
    const r = await fetch(base + path);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('content-type'), 'text/plain; charset=UTF-8');
    assert.equal(r.headers.get('access-control-allow-origin'), '*');
    assert.equal(await r.text(), 'katyaritm');
  }
});
test('sample returns executable function with the requested this', async () => {
  const r = await fetch(base + '/sample/');
  const task = Function('return (' + await r.text() + ')')();
  assert.equal(task.call(3, 5), 45);
  assert.equal(task.call(-4, 2), 32);
});
test('hour is current Moscow hour', async () => {
  const r = await fetch(base + '/hour');
  assert.equal(await r.text(), new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Europe/Moscow', hour: '2-digit', hourCycle: 'h23'
  }).format(new Date()));
});
test('render accepts object and serialized object and escapes values', async () => {
  for (const data of [{ random2: '<b>', random3: '123' }, JSON.stringify({ random2: '<b>', random3: '123' })]) {
    const r = await fetch(base + '/render/?addr=' + encodeURIComponent(fixtures + '/template'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
    });
    assert.equal(r.status, 200);
    assert.equal(await r.text(), '<p>&lt;b&gt;</p><p>123</p>');
  }
});
test('render reports template HTTP failure', async () => {
  const r = await fetch(base + '/render/?addr=' + encodeURIComponent(fixtures + '/missing'), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}'
  });
  assert.equal(r.status, 500);
});
test('insert requires string fields and MongoDB URL', async () => {
  const r = await fetch(base + '/insert/', { method: 'POST', body: new URLSearchParams({ URL: 'http://example.com' }) });
  assert.equal(r.status, 400);
});
test('test clicks button and waits for asynchronous input update', async () => {
  const r = await fetch(base + '/test/?URL=' + encodeURIComponent(fixtures + '/page'));
  assert.equal(r.status, 200);
  assert.equal(await r.text(), '42');
});

test('Puppeteer itself clicks the button without fallback', async () => {
  assert.equal(await clickWithPuppeteer(fixtures + '/page'), '42');
});

test('insert persists exact string fields in users', { skip: !process.env.TEST_MONGO_URL }, async () => {
  const mongoose = (await import('mongoose')).default;
  const URL = process.env.TEST_MONGO_URL;
  const login = 'integration-' + Date.now();
  const password = 'already-hashed-test-value';
  const r = await fetch(base + '/insert/', {
    method: 'POST', body: new URLSearchParams({ login, password, URL })
  });
  assert.equal(r.status, 200);
  assert.equal(await r.text(), 'ok');
  const conn = await mongoose.createConnection(URL, { useNewUrlParser: true, useUnifiedTopology: true });
  try {
    const user = await conn.collection('users').findOne({ login });
    assert.equal(user.login, login);
    assert.equal(user.password, password);
    await conn.collection('users').deleteOne({ _id: user._id });
  } finally { await conn.close(); }
});

test('WordPress serves HTML and exactly one published post with ID 1', { skip: !process.env.WP_URL || !process.env.TEST_PUBLIC_URL }, async () => {
  const publicURL = new URL(process.env.TEST_PUBLIC_URL);
  const home = await new Promise((resolve, reject) => {
    http.get(base + '/wordpress/', { headers: {
      Host: publicURL.host, 'X-Forwarded-Proto': publicURL.protocol.slice(0, -1)
    } }, response => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', chunk => { body += chunk; });
      response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, body }));
      response.on('error', reject);
    }).on('error', reject);
  });
  assert.equal(home.status, 200);
  assert.match(home.headers['content-type'], /text\/html/);
  assert.match(home.body, /katyaritm/);
  const r = await fetch(base + '/wordpress/wp-json/wp/v2/posts');
  assert.equal(r.status, 200);
  const posts = await r.json();
  assert.equal(posts.length, 1);
  assert.equal(posts[0].id, 1);
  assert.equal(posts[0].title.rendered, 'katyaritm');
});
