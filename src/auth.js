import crypto from 'crypto';

const digest = (value) => crypto.createHash('sha256').update(String(value)).digest();

/**
 * HTTP Basic Auth for the whole app (classic UI, dashboard, API, CSV files).
 * - DASHBOARD_PASSWORD set: every request needs the username and password.
 * - Not set, NODE_ENV=production: everything is refused, so a deployment can
 *   never be public by accident.
 * - Not set, local use: no login, same as before.
 */
export function createAuth({
  user = process.env.DASHBOARD_USER || 'admin',
  password = process.env.DASHBOARD_PASSWORD || '',
  production = process.env.NODE_ENV === 'production'
} = {}) {
  const expected = digest(`${user}:${password}`);

  return (req, res, next) => {
    if (!password) {
      if (!production) return next();
      return res.status(503).type('text').send('DASHBOARD_PASSWORD is not set. Add it to the environment variables and restart the app.');
    }

    const [scheme, encoded] = (req.headers.authorization || '').split(' ');
    const given = /^basic$/i.test(scheme) && encoded ? Buffer.from(encoded, 'base64').toString('utf-8') : '';
    if (!crypto.timingSafeEqual(digest(given), expected)) {
      res.set('WWW-Authenticate', 'Basic realm="Dashboard", charset="UTF-8"');
      return res.status(401).type('text').send('Login required');
    }

    // Browsers attach Basic credentials to cross-site requests too, so block
    // other websites from starting runs or changing settings.
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.headers['sec-fetch-site'] === 'cross-site') {
      return res.status(403).type('text').send('Cross-site request blocked');
    }
    return next();
  };
}
