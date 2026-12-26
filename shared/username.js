export const USERNAME_MIN = 3;
export const USERNAME_MAX = 18;
export const USERNAME_REGEX = /^[a-zA-Z0-9_]+$/;

const RANDOM_PREFIXES = [
  'Royal', 'Nova', 'Apex', 'Lucky', 'Swift', 'Golden', 'Cosmic', 'Brave',
  'Mighty', 'Silent', 'Turbo', 'Prime', 'Vortex', 'Blaze', 'Crown', 'Echo',
];

const RANDOM_SUFFIXES = [
  'Roller', 'King', 'Ace', 'Star', 'Hero', 'Knight', 'Titan', 'Spark',
  'Dash', 'Champ', 'Fox', 'Wolf', 'Tiger', 'Hawk', 'Pro', 'Legend',
];

export function normalizeUsername(raw) {
  return typeof raw === 'string' ? raw.trim() : '';
}

const RESERVED_USERNAMES = new Set([
  'admin', 'administrator', 'moderator', 'mod', 'system', 'support', 'staff', 'owner', 'server',
]);

export function validateUsername(raw) {
  const name = normalizeUsername(raw);
  if (!name) {
    return { valid: false, error: 'Please enter a username.' };
  }
  if (name.length < USERNAME_MIN) {
    return { valid: false, error: `Username must be at least ${USERNAME_MIN} characters.` };
  }
  if (name.length > USERNAME_MAX) {
    return { valid: false, error: `Username must be ${USERNAME_MAX} characters or fewer.` };
  }
  if (!USERNAME_REGEX.test(name)) {
    return { valid: false, error: 'Use only letters, numbers, and underscores (_).' };
  }
  if (/^\d+$/.test(name)) {
    return { valid: false, error: 'Username must include at least one letter.' };
  }
  if (RESERVED_USERNAMES.has(name.toLowerCase())) {
    return { valid: false, error: 'That username is reserved. Please pick another one.' };
  }
  return { valid: true, username: name };
}

export function suggestUsername() {
  const p = RANDOM_PREFIXES[Math.floor(Math.random() * RANDOM_PREFIXES.length)];
  const s = RANDOM_SUFFIXES[Math.floor(Math.random() * RANDOM_SUFFIXES.length)];
  const num = Math.floor(10 + Math.random() * 89);
  return `${p}${s}${num}`.slice(0, USERNAME_MAX);
}
