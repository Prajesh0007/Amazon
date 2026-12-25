const crypto = require('crypto');
const AppError = require('../utils/AppError');
const { z } = require('../middleware/validate');
const env = require('../config/env');

const tidy = (value) => value.toUpperCase().replace(/[^A-Z0-9]/g, '');
const number = (pattern, message) => z.string().max(30).transform(tidy).pipe(z.string().regex(pattern, message));

/** The numbers as they are printed. Whether they are real is for the admin to look up with the government. */
const papersBody = z.object({
  // The fourth letter of a person's PAN is always P.
  pan: number(/^[A-Z]{3}P[A-Z]\d{4}[A-Z]$/, 'Enter the PAN as on the card, like ABCPE1234F.'),
  licence: number(/^[A-Z]{2}\d{2}(19|20)\d{2}\d{7}$/, 'Enter the licence number as on the card, like MH02 20190012345.').optional(),
  licenceUntil: z.iso.date('Enter the date the licence is valid until.').optional(),
  rc: number(/^([A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}|\d{2}BH\d{4}[A-Z]{1,2})$/, 'Enter the vehicle number as on the RC, like MH 02 AB 1234.').optional(),
});

const drives = (skills) => skills.some((skill) => skill === 'Ride' || skill.endsWith('delivery'));
/** Work inside someone's home, which needs a trade and not a vehicle. */
const isTrade = (skill) => !/Ride|delivery|Stay/.test(skill);
const neededFor = (skills) => ['pan', 'selfie', ...(drives(skills) ? ['licence', 'rc'] : []), ...(skills.some(isTrade) ? ['certificate'] : [])];

/** Bringing a parcel and mending someone's wiring are different jobs, so one account does one or the other. */
const checkOneKind = (skills) => {
  if (skills.some(isTrade) && !skills.every(isTrade)) throw new AppError(400, 'Delivery partners and home help professionals are separate. Choose work of one kind.');
};

/** Stops an application whose papers are not all there. */
const checkPapers = (skills, papers, photos) => {
  checkOneKind(skills);
  if (!papers) throw new AppError(400, 'Enter the numbers of your papers.');
  if (drives(skills)) {
    if (!papers.licence || !papers.licenceUntil || !papers.rc) throw new AppError(400, 'To drive or deliver, enter your licence, the date it is valid until, and your vehicle number.');
    if (papers.licenceUntil < new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10)) throw new AppError(400, 'That licence has expired. Renew it first.');
  }
  const missing = neededFor(skills).filter((kind) => !photos.includes(kind));
  if (missing.length) throw new AppError(400, `Add a photo of your ${missing.map((kind) => ({ pan: 'PAN card', selfie: 'face', licence: 'driving licence', rc: 'RC book', certificate: 'trade certificate' })[kind]).join(', ')}.`);
};

/** One person, one account: the same PAN is noticed without keeping it. */
const panPrint = (pan) => crypto.createHmac('sha256', env.jwtSecret).update(`pan:${pan}`).digest('hex');
/** What is kept once an admin has decided. */
const shorten = (papers) => Object.fromEntries(Object.entries(papers).filter(([, value]) => value).map(([name, value]) => [name, name === 'licenceUntil' ? value : `ending ${value.slice(-4)}`]));

module.exports = { checkOneKind, papersBody, checkPapers, panPrint, shorten };
