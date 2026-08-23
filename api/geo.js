/**
 * Returns the visitor's country from Vercel's edge geo headers.
 *
 * The site already guesses a country from the browser time zone before this
 * runs, so a failure here is harmless — the client just keeps its guess.
 * Never cached at the CDN: the answer differs for every visitor.
 *
 * CommonJS on purpose: there is no package.json, so `.js` files run as
 * CommonJS and `export default` would fail to parse.
 */
module.exports = function handler(req, res) {
  const h = req.headers || {};
  const city = h['x-vercel-ip-city'];

  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.status(200).json({
    country: h['x-vercel-ip-country'] || null,
    region: h['x-vercel-ip-country-region'] || null,
    city: city ? decodeURIComponent(city) : null
  });
};
