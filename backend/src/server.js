const app = require('./app');
const config = require('./config');

app.listen(config.port, () => console.log(`Exam API listening on https://turo-online-msv.vercel.app`));