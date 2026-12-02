import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createReadStream } from 'node:fs';
import { readFile, mkdtemp, copyFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import crypto from 'node:crypto';
import http from 'node:http';
import express from 'express';
import bodyParser from 'body-parser';
import initialize from '../week6/app.js';

let server, fixture, base, addr;
const methods = 'GET,POST,PUT,PATCH,OPTIONS,DELETE';
before(async () => {
  server = initialize(express, bodyParser, createReadStream, crypto, http).listen(0, '127.0.0.1');
  fixture = http.createServer((req, res) => res.end('resource: Привет\n')).listen(0, '127.0.0.1');
  await Promise.all([once(server, 'listening'), once(fixture, 'listening')]);
  base = `http://127.0.0.1:${server.address().port}`;
  addr = `http://127.0.0.1:${fixture.address().port}/value`;
});
after(async () => {
  await Promise.all([new Promise(r => server.close(r)), new Promise(r => fixture.close(r))]);
});
const cors = response => {
  assert.equal(response.headers.get('access-control-allow-origin'), '*');
  assert.equal(response.headers.get('access-control-allow-methods'), methods);
};
test('week6 factory takes exactly five injected dependencies', () => assert.equal(initialize.length, 5));
test('week6 login and catch-all cover all requested methods', async () => {
  for (const method of methods.split(',')) {
    const r = await fetch(base + '/unknown/', { method });
    assert.equal(r.status, 200);
    cors(r);
    assert.equal(await r.text(), 'katyaritm');
  }
  const r = await fetch(base + '/login/');
  assert.equal(await r.text(), 'katyaritm');
  assert.equal(r.headers.get('content-type'), 'text/plain; charset=UTF-8');
});
test('week6 code returns exact current app.js', async () => {
  const r = await fetch(base + '/code/');
  assert.equal(r.status, 200);
  cors(r);
  assert.equal(await r.text(), await readFile(new URL('../week6/app.js', import.meta.url), 'utf8'));
});
test('week6 code works from a directory with spaces and Unicode', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'week6 исходник '));
  let relocatedServer;
  try {
    const sourceURL = pathToFileURL(join(directory, 'app.mjs'));
    await copyFile(new URL('../week6/app.js', import.meta.url), sourceURL);
    const { default: relocatedInitialize } = await import(sourceURL.href);
    relocatedServer = relocatedInitialize(express, bodyParser, createReadStream, crypto, http).listen(0, '127.0.0.1');
    await once(relocatedServer, 'listening');
    const r = await fetch(`http://127.0.0.1:${relocatedServer.address().port}/code/`);
    assert.equal(r.status, 200);
    assert.equal(await r.text(), await readFile(sourceURL, 'utf8'));
  } finally {
    if (relocatedServer) await new Promise(resolve => relocatedServer.close(resolve));
    await rm(directory, { recursive: true, force: true });
  }
});
test('week6 slash redirects stay on the same origin', async () => {
  for (const path of ['//example.org', '///example.org', '/\\example.org']) {
    const response = await new Promise((resolve, reject) => {
      http.get(base, { path: path + '?addr=keep%2Fvalue' }, res => {
        res.resume();
        res.on('end', () => resolve(res));
      }).on('error', reject);
    });
    assert.equal(response.statusCode, 308);
    assert.equal(response.headers.location, '/example.org/?addr=keep%2Fvalue');
    assert.equal(new URL(response.headers.location, base).origin, base);
  }
});
test('week6 SHA1 matches independent known vectors and decodes URL', async () => {
  for (const [input, hash] of [
    ['abc', 'a9993e364706816aba3e25717850c26c9cd0d89d'],
    ['hello%20world', '2aae6c35c94fcfb415dbe95f408b9ce91ee846ed']
  ]) {
    const r = await fetch(base + '/sha1/' + input + '/');
    cors(r);
    assert.equal(await r.text(), hash);
  }
});
test('week6 req supports GET query and POST form', async () => {
  const get = await fetch(base + '/req/?addr=' + encodeURIComponent(addr));
  cors(get);
  assert.equal(await get.text(), 'resource: Привет\n');
  const post = await fetch(base + '/req/', { method: 'POST', body: new URLSearchParams({ addr }) });
  cors(post);
  assert.equal(await post.text(), 'resource: Привет\n');
});
test('week6 trailing slash preserves query and POST body', async () => {
  const r = await fetch(base + '/req?addr=' + encodeURIComponent(addr), { redirect: 'manual' });
  assert.equal(r.status, 308);
  cors(r);
  assert.equal(r.headers.get('location'), '/req/?addr=' + encodeURIComponent(addr));
  const post = await fetch(base + '/req', { method: 'POST', body: new URLSearchParams({ addr }) });
  assert.equal(await post.text(), 'resource: Привет\n');
});
test('week6 errors keep CORS headers', async () => {
  const missing = await fetch(base + '/req/');
  assert.equal(missing.status, 400);
  cors(missing);
  const malformed = await fetch(base + '/req/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' });
  assert.equal(malformed.status, 400);
  cors(malformed);
});
