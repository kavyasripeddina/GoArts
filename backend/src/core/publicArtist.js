// GoArts AI - Artist fields that are safe to send to other users
export function toPublicArtist(artist) {
  if (!artist) return artist;
  const { _id, email, aadhaarData, adminVerificationNotes, verificationRecord, ...publicFields } = artist;
  return publicFields;
}
