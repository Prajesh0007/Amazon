const env = require('./config/env');
const app = require('./app');

// Vercel imports the app and handles requests itself. Only a direct `node server.js` listens on a port.
if (require.main === module) {
  app.listen(env.port, () => console.log(`API ready at http://localhost:${env.port}`));
}

module.exports = app;
