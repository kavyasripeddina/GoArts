// GoArts AI - ID verification: the one place that records a submission or a decision, so the
// customer, artist and admin accounts always agree about who is verified.
import crypto from 'node:crypto';
import { db, newId, now, saveItem, updateById } from '../db/inMemoryDb.js';
import { AppError, BadRequestError, NotFoundError } from './errors.js';
import { isCelebrityName } from './celebrityNames.js';
import { withLock } from './locks.js';
import { notify, notifyAdmins } from './notify.js';
import { deleteVaultFile, saveVaultFile } from './vaultStorage.js';

export const ID_TYPES = ['Aadhaar (UIDAI)', 'Passport', 'Voter ID', 'PAN Card', 'Driving Licence'];
export const DECISIONS = ['approved', 'rejected', 'needs_info', 'under_review'];
// ID photos share the vault's database space with everything else, so keep each one small.
export const MAX_ID_FILE_BYTES = 3 * 1024 * 1024;

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');
const text = (value, max = 300) => String(value ?? '').trim().slice(0, max);
const textList = (value) => (Array.isArray(value) ? value : []).map((v) => text(v, 500)).filter(Boolean).slice(0, 20);

// ── Reading verification state ─────────────────────────────

/** An artist can be booked and paid only while this is true. */
export function isArtistIdVerified(artist) {
  return Boolean(
    artist && (artist.verified || artist.aadhaarVerified) && !['rejected', 'needs_info'].includes(artist.verificationStatus)
  );
}

/** What an account may use depends on this. Managers book and post gigs, so they count as customers. */
export function isAccountVerified(user) {
  if (!user) return false;
  if (user.role === 'admin' || user.role === 'super_admin') return true;
  if (user.role === 'artist') return isArtistIdVerified(db.artists.find((a) => a.userId === user.id));
  return Boolean(user.aadhaarVerified);
}

/** Where the account stands: verified, under_review, needs_info, rejected or unverified. */
export function accountIdStatus(user) {
  if (isAccountVerified(user)) return 'verified';
  const artist = user.role === 'artist' ? db.artists.find((a) => a.userId === user.id) : null;
  const status = artist?.verificationStatus || user.aadhaarStatus;
  return ['under_review', 'needs_info', 'rejected'].includes(status) ? status : 'unverified';
}

export const ID_NEEDED = {
  unverified: 'Please verify your ID first. Send a photo of your government ID, and you can use this once GoArts approves it.',
  under_review: 'GoArts is checking your ID. You can use this as soon as it is approved.',
  needs_info: 'Your ID needs a change before you can use this. Open your account to see what to fix.',
  rejected: 'Your ID was not approved. Open your account to see why and send it again.',
};

/** Throws for an account that may look around but not use a feature yet. */
export function assertAccountVerified(user) {
  const status = accountIdStatus(user);
  if (status !== 'verified') throw new AppError(ID_NEEDED[status], 403, 'ID_VERIFICATION_REQUIRED');
}

export const isCustomerRecord = (v) => v.role === 'customer' || v.verificationTrack === 'customer_kyc';

export function findRecord(user) {
  const artist = user.role === 'artist' ? db.artists.find((a) => a.userId === user.id) : null;
  return (db.verifications || []).find((v) =>
    user.role === 'artist'
      ? !isCustomerRecord(v) && (v.userId === user.id || (artist && v.artistId === artist.id))
      : v.userId === user.id
  ) || null;
}

/** True when an admin can open a real ID file. A pasted web link does not count. */
export const hasIdDocument = (v) => Boolean(v?.idProofDocKey || String(v?.idProofDoc || '').startsWith('data:'));

/** A record without the file or the hashes: an ID number's hash is easy to reverse. */
export function withoutSecrets(record) {
  if (!record) return record;
  const { _id, idProofDoc, idProofDocKey, idProofDocHash, idProofHash, aadhaarHash, ...rest } = record;
  return { ...rest, hasDocument: hasIdDocument(record) };
}

// ── Checking what was submitted ────────────────────────────

// Aadhaar numbers end in a Verhoeff check digit, so a mistyped or invented number can be spotted.
const D = ['0123456789', '1234067895', '2340178956', '3401289567', '4012395678', '5987604321', '6598710432', '7659821043', '8765932104', '9876543210'];
const P = ['0123456789', '1576283094', '5803796142', '8916043527', '9453126870', '4286573901', '2793806415', '7046913258'];
export function aadhaarChecksumValid(number) {
  const digits = String(number).split('').reverse();
  return /^[2-9]/.test(number) && digits.reduce((c, d, i) => Number(D[c][Number(P[i % 8][Number(d)])]), 0) === 0;
}

function checkIdNumber(idType, rawNumber) {
  const clean = String(rawNumber || '').replace(/[\s-]/g, '').toUpperCase();
  const type = idType.toLowerCase();
  if (!clean) throw new BadRequestError('Please enter your ID number.');

  const patterns = {
    aadhaar: [/^\d{12}$/, 'Please enter a valid 12-digit Aadhaar number.'],
    pan: [/^[A-Z]{5}\d{4}[A-Z]$/, 'Please enter a valid PAN, for example ABCDE1234F.'],
    passport: [/^[A-Z0-9]{7,12}$/, 'Please enter a valid passport number.'],
    voter: [/^[A-Z0-9]{7,12}$/, 'Please enter a valid Voter ID number.'],
    driving: [/^[A-Z0-9/]{8,20}$/, 'Please enter a valid driving licence number.'],
  };
  const kind = Object.keys(patterns).find((k) => type.includes(k));
  const [pattern, message] = patterns[kind];
  if (!pattern.test(clean) || (kind === 'aadhaar' && (/^(\d)\1{11}$/.test(clean) || clean === '123456789012'))) {
    throw new BadRequestError(message);
  }
  return {
    hash: sha256(clean),
    masked: kind === 'aadhaar' ? `XXXX-XXXX-${clean.slice(-4)}` : `***${clean.slice(-4)}`,
    isAadhaar: kind === 'aadhaar',
    checksumValid: kind === 'aadhaar' ? aadhaarChecksumValid(clean) : null,
  };
}

const FILE_SIGNATURES = [
  ['image/jpeg', (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ['image/png', (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))],
  ['image/webp', (b) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP'],
  ['application/pdf', (b) => b.toString('latin1', 0, 5) === '%PDF-'],
];

/** Decodes an uploaded ID file and trusts its contents, not the type it claims to be. */
export function readIdFile(dataUrl) {
  const match = /^data:[^,]*;base64,([A-Za-z0-9+/=\s]+)$/.exec(String(dataUrl || '').trim());
  const buffer = match ? Buffer.from(match[1], 'base64') : Buffer.alloc(0);
  const mimeType = FILE_SIGNATURES.find(([, matches]) => matches(buffer))?.[0];
  if (!mimeType) throw new BadRequestError('Please upload your ID as a JPG, PNG or WEBP photo, or a PDF.');
  if (buffer.length > MAX_ID_FILE_BYTES) throw new BadRequestError('Your ID file is too large. Please upload one under 3 MB.');
  return { buffer, mimeType };
}

const LINK_FIELDS = ['instagram', 'youtube', 'spotify', 'website', 'wikipedia'];
function cleanLinks(links) {
  const out = {};
  for (const field of LINK_FIELDS) {
    if (links?.[field] === undefined) continue;
    const value = text(links[field]);
    // Handles such as @name are fine. Anything with a scheme must be a web address.
    out[field] = /^[a-z][a-z0-9+.-]*:/i.test(value) && !/^https?:\/\//i.test(value) ? '' : value;
  }
  return out;
}

// ── Submitting ─────────────────────────────────────────────

/** Records an ID for an admin to check. Nothing here can verify an account. */
export function submitVerification(user, input) {
  return withLock('verification', async () => {
    if (['admin', 'super_admin'].includes(user.role)) throw new BadRequestError('Admin accounts do not need ID verification.');
    const isArtist = user.role === 'artist';
    const role = isArtist ? 'artist' : 'customer';
    const artist = isArtist ? db.artists.find((a) => a.userId === user.id) : null;
    if (isArtist && !artist) throw new NotFoundError('Artist profile not found.');

    const record = findRecord(user);
    const tier = !isArtist
      ? null
      : input.tierRequested === 'established' || input.verificationTrack === 'popular_celebrity'
        ? 'established'
        : input.tierRequested === 'emerging' ? 'emerging' : artist.artistTier || 'emerging';

    const verified = isArtist ? isArtistIdVerified(artist) : Boolean(user.aadhaarVerified);
    // A verified emerging artist can ask for the established tier, and stays verified meanwhile.
    const isUpgrade = verified && isArtist && tier === 'established' && artist.artistTier !== 'established';
    if (verified && !isUpgrade) {
      throw new AppError('Your ID is already verified. You do not need to submit it again.', 409, 'ALREADY_VERIFIED');
    }

    const onFile = Boolean(record && hasIdDocument(record) && (record.idProofHash || record.aadhaarHash));
    const keepId = isUpgrade && onFile;
    const requestedType = text(input.idType) || record?.idProofType || ID_TYPES[0];
    const idType = keepId ? record.idProofType : ID_TYPES.find((t) => t.toLowerCase() === requestedType.toLowerCase());
    if (!idType) throw new BadRequestError('Please choose one of the listed ID types.');
    const legalName = keepId ? record.legalName : text(input.legalName, 100);
    if (legalName.length < 2) throw new BadRequestError('Please enter your full name exactly as it appears on your ID.');

    // When fixing an earlier submission, blank ID fields keep what is already on file.
    const number = text(input.idNumber, 40);
    const sameId = onFile && idType === (record.idProofType || record.idType) && (!number || number === record.idProofNumber);
    const id = keepId || sameId
      ? { hash: record.idProofHash || record.aadhaarHash, masked: record.idProofNumber || record.maskedNumber, isAadhaar: Boolean(record.aadhaarHash), checksumValid: record.securityChecks?.checksumValid ?? null }
      : checkIdNumber(idType, number);

    const sameRole = (v) => v.userId !== user.id && (isCustomerRecord(v) ? 'customer' : 'artist') === role;
    const numberTaken =
      (db.verifications || []).some((v) => sameRole(v) && [v.idProofHash, v.aadhaarHash].includes(id.hash)) ||
      db.users.some((u) => u.id !== user.id && (u.role === 'artist' ? 'artist' : 'customer') === role && u.aadhaarHash === id.hash);
    if (numberTaken) {
      throw new AppError(`This ID is already linked to another ${role} account. Each ID can be used on one ${role} account only.`, 409, 'ID_ALREADY_USED');
    }

    const links = cleanLinks(input.officialLinks);
    const officialLinks = { ...(record?.officialLinks || artist?.socialLinks || {}), ...links };
    const pressArticles = input.pressArticles === undefined ? record?.pressArticles || [] : textList(input.pressArticles);
    const performanceReels = input.performanceReels === undefined ? record?.performanceReels || [] : textList(input.performanceReels);
    if (tier === 'established' && !LINK_FIELDS.some((f) => officialLinks[f]) && !pressArticles.length && !performanceReels.length) {
      throw new BadRequestError('To apply as an established artist, add at least one official link, press article or performance video.');
    }

    // Save the file last, once everything else is known to be valid.
    let file = null;
    if (input.idDocument && !keepId) {
      const { buffer, mimeType } = readIdFile(input.idDocument);
      const hash = sha256(buffer);
      if ((db.verifications || []).some((v) => sameRole(v) && v.idProofDocHash === hash)) {
        throw new AppError(`This exact ID file was already uploaded by another ${role} account.`, 409, 'ID_ALREADY_USED');
      }
      file = { key: `iddoc_${newId()}`, hash, mimeType, name: text(input.idDocumentName, 120) || 'government-id' };
      await saveVaultFile(file.key, buffer);
    } else if (!sameId && !keepId) {
      throw new BadRequestError('Please upload a clear photo or PDF of your ID.');
    }

    const lowerLegal = legalName.toLowerCase();
    const sharesName = (name) => String(name || '').toLowerCase().split(/\s+/).some((w) => w.length >= 3 && lowerLegal.includes(w));
    const flags = [];
    if (id.checksumValid === false) flags.push('This Aadhaar number fails the official check-digit test. It may be mistyped or made up.');
    if (!sharesName(isArtist ? artist.displayName : user.name)) {
      flags.push(isArtist ? 'The stage name is different from the name on the ID.' : 'The account name is different from the name on the ID.');
    }
    if (isArtist && isCelebrityName(artist.displayName)) flags.push('The stage name matches a known celebrity. Check this is really them or their team.');

    const submittedAt = now();
    const oldKey = file ? record?.idProofDocKey : null;
    const next = {
      ...(record || { id: newId(), createdAt: submittedAt }),
      userId: user.id,
      role,
      ...(isArtist ? { artistId: artist.id, artistName: artist.displayName } : { customerName: user.name, customerEmail: user.email }),
      verificationTrack: !isArtist ? 'customer_kyc' : tier === 'established' ? 'popular_celebrity' : 'regular',
      ...(isArtist ? { tierRequested: tier } : {}),
      isUpgrade,
      legalName,
      idType,
      idProofType: idType,
      maskedNumber: id.masked,
      idProofNumber: id.masked,
      idProofHash: id.hash,
      aadhaarHash: id.isAadhaar ? id.hash : null,
      ...(file ? { idProofDoc: '', idProofDocKey: file.key, idProofDocHash: file.hash, idProofDocType: file.mimeType, idProofDocName: file.name } : {}),
      ...(isArtist ? {
        officialLinks,
        pressArticles,
        performanceReels,
        portfolioDocs: input.portfolioDocs === undefined ? record?.portfolioDocs || [] : textList(input.portfolioDocs),
        achievements: input.achievements === undefined ? record?.achievements || '' : text(input.achievements, 3000),
        taxOrUtilityProof: input.taxOrUtilityProof === undefined ? record?.taxOrUtilityProof || '' : text(input.taxOrUtilityProof, 500),
        managementContact: input.managementContact === undefined ? record?.managementContact || '' : text(input.managementContact, 500),
        statementOfAuthenticity: text(input.statementOfAuthenticity, 500) || record?.statementOfAuthenticity || '',
      } : {}),
      securityChecks: { checksumValid: id.checksumValid, suspiciousFlags: flags, checkedAt: submittedAt },
      status: 'under_review',
      verifiedAt: null,
      submittedAt,
      updatedAt: submittedAt,
      auditTrail: [
        ...(record?.auditTrail || []),
        {
          action: record?.submittedAt || record?.auditTrail?.length ? 'resubmitted' : 'submitted',
          by: isArtist ? artist.displayName : user.name,
          notes: isUpgrade ? 'Asked to be listed as an established artist.' : `Sent ${idType} (${id.masked}).`,
          timestamp: submittedAt,
        },
      ],
    };
    await saveItem('verifications', next);
    if (oldKey) await deleteVaultFile(oldKey).catch(() => {});

    if (isArtist) {
      await updateById('artists', artist.id, {
        socialLinks: { ...artist.socialLinks, ...links },
        celebrityClaim: tier === 'established',
        ...(isUpgrade ? {} : { verificationStatus: 'under_review', verified: false, aadhaarVerified: false }),
      });
    }
    if (!isUpgrade) {
      await updateById('users', user.id, {
        aadhaarVerified: false,
        aadhaarStatus: 'under_review',
        isVerified: false,
        aadhaarHash: id.hash,
        aadhaarData: { idType, legalName, maskedNumber: id.masked, submittedAt, verifiedAt: null },
        adminNotes: '',
      });
    }

    const who = isArtist ? `Artist "${artist.displayName}"` : `Customer "${user.name}"`;
    await notifyAdmins(
      isArtist ? 'verification_request' : 'customer_kyc_request',
      isUpgrade ? `${who} asked to be listed as an established artist.` : `${who} sent their ID for verification.`
    );
    await notify(user.id, isArtist ? 'verification_submitted' : 'kyc_submitted',
      isUpgrade
        ? 'We received your request to be listed as an established artist. An admin will review it.'
        : `We received your ${idType}. An admin will check it, and you will be told here when it is done.`);
    return next;
  });
}

// ── Deciding ───────────────────────────────────────────────

const needDocument = (record) => {
  if (hasIdDocument(record)) return;
  throw new AppError(
    'There is no ID photo on file for this account, so it cannot be verified. Choose "Ask for changes" to request one.',
    409,
    'ID_DOCUMENT_REQUIRED'
  );
};

const USER_STATUS = { approved: 'verified', rejected: 'rejected', needs_info: 'needs_info', under_review: 'under_review', unverified: 'unverified' };

/** Writes one outcome to the artist profile, the login account and the record together. */
async function applyOutcome({ user, artist, record, outcome, tier, notes }) {
  const approved = outcome === 'approved';
  if (artist) {
    const established = tier === 'established';
    const updates = {
      artistTier: tier,
      verificationStatus: approved ? (established ? 'celebrity_verified' : 'verified') : USER_STATUS[outcome],
      verified: approved,
      aadhaarVerified: approved,
      adminVerificationNotes: notes,
    };
    if (approved || outcome === 'rejected' || outcome === 'unverified') updates.celebrityClaim = false;
    // Approval lists the profile, but never lifts a suspension.
    if (approved && artist.status !== 'suspended') updates.status = 'approved';
    // Established profiles are only public while verified.
    if (!approved && established && artist.status === 'approved') updates.status = 'pending';
    await updateById('artists', artist.id, updates);
  }
  if (user) {
    await updateById('users', user.id, {
      aadhaarVerified: approved,
      aadhaarStatus: USER_STATUS[outcome],
      isVerified: approved,
      adminNotes: notes,
      ...(user.aadhaarData ? { aadhaarData: { ...user.aadhaarData, verifiedAt: approved ? now() : null } } : {}),
    });
  }
  if (record) {
    await updateById('verifications', record.id, {
      ...(artist && approved ? { tierRequested: tier, verificationTrack: tier === 'established' ? 'popular_celebrity' : 'regular', isUpgrade: false } : {}),
      status: outcome === 'unverified' ? 'rejected' : outcome,
      verifiedAt: approved ? now() : null,
    });
  }
}

function requireReason(status, notes) {
  if (['rejected', 'needs_info'].includes(status) && !notes) {
    throw new BadRequestError('Please write a reason. The person sees it and needs to know what to fix.');
  }
}

/**
 * Records an admin's decision on a submission.
 * `submittedAt` is the version the admin looked at: if the person has sent a newer one, nothing is decided.
 */
export function decideVerification(recordId, admin, { status, artistTier, verificationLevel, adminNotes, submittedAt }) {
  return withLock('verification', async () => {
    const record = (db.verifications || []).find((v) => v.id === recordId);
    if (!record) throw new NotFoundError('Verification record not found.');
    if (!DECISIONS.includes(status)) throw new BadRequestError('Status must be approved, rejected, needs_info, or under_review.');
    const notes = text(adminNotes, 1000);
    requireReason(status, notes);
    if (submittedAt && record.submittedAt && submittedAt !== record.submittedAt) {
      throw new AppError('This person sent a newer ID while you were reviewing. Please open it again.', 409, 'VERIFICATION_CHANGED');
    }

    const isCustomer = isCustomerRecord(record);
    const user = db.users.find((u) => u.id === record.userId);
    const artist = isCustomer ? null : db.artists.find((a) => a.id === record.artistId || a.userId === record.userId);
    if (!user || (!isCustomer && !artist)) throw new NotFoundError('The account for this submission no longer exists.');
    if (status === 'approved') needDocument(record);

    const upgrade = Boolean(record.isUpgrade && isArtistIdVerified(artist));
    const tier = isCustomer
      ? null
      : status !== 'approved'
        ? artist.artistTier || 'emerging'
        : ['established', 'emerging'].includes(artistTier)
          ? artistTier
          : verificationLevel
            ? (verificationLevel === 'celebrity_verified' ? 'established' : 'emerging')
            : record.tierRequested === 'established' ? 'established' : 'emerging';

    await updateById('verifications', record.id, {
      adminNotes: notes,
      reviewedAt: now(),
      reviewedBy: admin.id,
      auditTrail: [
        ...(record.auditTrail || []),
        { action: status, by: admin.name || 'Admin', adminId: admin.id, notes, timestamp: now() },
      ],
    });

    if (upgrade && status !== 'approved') {
      // Turning down an upgrade does not take away the ID check they already passed.
      await updateById('verifications', record.id, { status });
      await updateById('artists', artist.id, { celebrityClaim: status !== 'rejected' });
    } else {
      await applyOutcome({ user, artist, record, outcome: status, tier, notes });
    }

    const messages = upgrade
      ? {
          approved: tier === 'established' ? 'You are now listed as a verified established artist.' : 'Your request was reviewed. You stay listed as emerging talent, and your ID is still verified.',
          rejected: `Your request to be listed as an established artist was not approved. Your ID is still verified. Reason: ${notes}`,
          needs_info: `Your request to be listed as an established artist needs more information: ${notes}`,
          under_review: 'Your request to be listed as an established artist is being reviewed.',
        }
      : {
          approved: isCustomer
            ? 'Your ID is verified. You can now book artists and post gigs.'
            : `Your ID is verified. Customers can now book you as ${tier === 'established' ? 'an established artist' : 'emerging talent'}.`,
          rejected: `Your ID was not approved. Reason: ${notes}`,
          needs_info: `We need something more to verify your ID: ${notes}`,
          under_review: 'Your ID is being reviewed by an admin.',
        };
    await notify(user.id, `${isCustomer ? 'kyc' : 'verification'}_${status}`, messages[status]);

    return {
      record: db.verifications.find((v) => v.id === record.id),
      user: db.users.find((u) => u.id === user.id),
      artist: artist ? db.artists.find((a) => a.id === artist.id) : null,
    };
  });
}

/** Changes an artist's tier or badge from the admin's artist list, under the same rules as a review. */
export function setArtistStanding(artistId, { artistTier, verificationStatus, adminNotes }) {
  return withLock('verification', async () => {
    const artist = db.artists.find((a) => a.id === artistId);
    if (!artist) throw new NotFoundError('Artist not found.');
    const previous = { tier: artist.artistTier, status: artist.verificationStatus };
    if (artistTier && !['established', 'emerging'].includes(artistTier)) {
      throw new BadRequestError('Tier must be established or emerging.');
    }
    const outcomes = { verified: 'approved', celebrity_verified: 'approved', under_review: 'under_review', pending_review: 'under_review', needs_info: 'needs_info', rejected: 'rejected', unverified: 'unverified' };
    if (verificationStatus && !outcomes[verificationStatus]) throw new BadRequestError('Unknown verification status.');

    const user = db.users.find((u) => u.id === artist.userId);
    const record = (db.verifications || []).find((v) => !isCustomerRecord(v) && (v.artistId === artist.id || v.userId === artist.userId)) || null;
    const notes = text(adminNotes, 1000) || artist.adminVerificationNotes || '';
    const wasVerified = isArtistIdVerified(artist);
    const tier = artistTier || artist.artistTier || 'emerging';
    const outcome = verificationStatus ? outcomes[verificationStatus] : wasVerified ? 'approved' : null;

    if (outcome === 'approved' && !wasVerified) needDocument(record);
    if (verificationStatus) requireReason(outcome, text(adminNotes, 1000));

    if (outcome) await applyOutcome({ user, artist, record, outcome, tier, notes });
    else await updateById('artists', artist.id, { artistTier: tier, ...(tier === 'established' && artist.status === 'approved' ? { status: 'pending' } : {}) });
    return { previous, record, artist: db.artists.find((a) => a.id === artist.id) };
  });
}

/** Older submissions kept the whole file inside the record. Move those files to private file storage. */
export async function moveInlineDocuments() {
  for (const v of [...(db.verifications || [])]) {
    if (v.idProofDocKey || !String(v.idProofDoc || '').startsWith('data:')) continue;
    try {
      const { buffer, mimeType } = readIdFile(v.idProofDoc);
      const key = `iddoc_${newId()}`;
      await saveVaultFile(key, buffer);
      await updateById('verifications', v.id, { idProofDocKey: key, idProofDocType: mimeType, idProofDocHash: sha256(buffer), idProofDoc: '' });
    } catch {
      // Left as it was: the admin can still open it.
    }
  }
}
