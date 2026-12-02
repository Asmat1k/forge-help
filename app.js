export default (express, bodyParser, createReadStream, crypto, http) => {
  const app = express();
  const login = 'asmat1k';
  const text = (res, value, status = 200) => {
    res.status(status).set('Content-Type', 'text/plain; charset=UTF-8').end(value);
  };

  app.enable('strict routing');
  app.use((req, res, next) => {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,OPTIONS,DELETE');
    res.set('Access-Control-Allow-Headers', 'Content-Type');
    if (!req.path.endsWith('/')) {
      const query = req.originalUrl.indexOf('?');
      const path = query === -1 ? req.originalUrl : req.originalUrl.slice(0, query);
      const suffix = query === -1 ? '' : req.originalUrl.slice(query);
      const localPath = path.replace(/^[\\/]+/, '/');
      res.status(308).set('Location', localPath + '/' + suffix);
      return text(res, login, 308);
    }
    next();
  });
  app.use(bodyParser.urlencoded({ extended: false }));
  app.use(bodyParser.json());

  app.get('/login/', (req, res) => text(res, login));
  app.get('/code/', (req, res) => {
    res.set('Content-Type', 'text/plain; charset=UTF-8');
    const path = decodeURIComponent(import.meta.url.substring(process.platform === 'win32' ? 8 : 7));
    const source = createReadStream(path);
    source.on('error', () => {
      if (res.headersSent) res.destroy();
      else text(res, 'Source unavailable', 500);
    });
    source.pipe(res);
  });
  app.get('/sha1/:input/', (req, res) => {
    text(res, crypto.createHash('sha1').update(req.params.input, 'utf8').digest('hex'));
  });

  const requestResource = (req, res) => {
    const addr = req.query.addr ?? req.body?.addr;
    let url;
    try {
      url = new URL(addr);
      if (url.protocol !== 'http:') throw new Error();
    } catch {
      return text(res, 'addr must be an HTTP URL', 400);
    }
    const outgoing = http.get(url, incoming => {
      res.status(incoming.statusCode || 200).set('Content-Type', 'text/plain; charset=UTF-8');
      incoming.on('error', () => res.destroy());
      incoming.pipe(res);
    });
    outgoing.setTimeout(10000, () => outgoing.destroy(new Error('Request timed out')));
    outgoing.on('error', () => {
      if (res.headersSent) res.destroy();
      else text(res, 'Resource unavailable', 502);
    });
    res.on('close', () => outgoing.destroy());
  };

  app.get('/req/', requestResource);
  app.post('/req/', requestResource);
  app.all('*', (req, res) => text(res, login));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    text(res, 'Invalid request', error.status || 500);
  });
  return app;
};
