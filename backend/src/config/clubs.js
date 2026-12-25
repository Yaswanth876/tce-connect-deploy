const CLUB_ENV_CONFIG = [
  { envVar: 'CLUB_AI_ASSOCIATION_EMAIL', name: 'AI Association' },
  { envVar: 'CLUB_FORGE_EMAIL', name: 'FORGE Club' },
  { envVar: 'CLUB_DATA_INTELLIGENCE_EMAIL', name: 'Data Intelligence Club' },
];

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function getClubEmailMap() {
  const map = new Map();
  for (const { envVar, name } of CLUB_ENV_CONFIG) {
    const email = normalizeEmail(process.env[envVar]);
    if (email) {
      map.set(email, name);
    }
  }
  return map;
}

function resolveOrganizerClub(email, clubName) {
  const dbClub = typeof clubName === 'string' ? clubName.trim() : '';
  if (dbClub) return dbClub;
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  return getClubEmailMap().get(normalized) || null;
}

function isAuthorizedClubEmail(email, clubName) {
  return resolveOrganizerClub(email, clubName) !== null;
}

module.exports = {
  CLUB_ENV_CONFIG,
  normalizeEmail,
  getClubEmailMap,
  resolveOrganizerClub,
  isAuthorizedClubEmail,
};
