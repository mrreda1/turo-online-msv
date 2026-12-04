const crypto = require('crypto');

// No 0/O/1/I/L to avoid misreading when tokens are handed out on paper.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const LENGTH = 10;

function generateToken() {
  const bytes = crypto.randomBytes(LENGTH);
  let out = '';
  for (let i = 0; i < LENGTH; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

const normalizeToken = (input) => String(input || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const formatToken = (t) => `${t.slice(0, 5)}-${t.slice(5)}`;

module.exports = { generateToken, normalizeToken, formatToken };
