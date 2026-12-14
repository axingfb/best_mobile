export const idTypes = [
  'Philippine National ID', "Driver's License", 'Passport', 'UMID', 'PhilHealth ID',
  'SSS(Social Security System) ID', 'Postal ID', 'PRC ID', 'TIN - New Version',
];

export function documents(type) {
  if (!type) return [];
  return type === 'Passport'
    ? [['front', 'Passport Photo Page', 'passport'], ['selfie', 'Selfie with Passport', 'selfie']]
    : [['front', 'Front of ID', 'id-front'], ['back', 'Back of ID', 'id-back'], ['selfie', 'Selfie with ID', 'selfie']];
}

export function kycPreviewStatus(value) {
  if (value === 'reject') return 'rejected';
  return ['basic','review','approved','rejected'].includes(value) ? value : null;
}

export function newVerification(scenario, preview) {
  const initial = scenario === 'unverified' ? 'review' : scenario === 'kyc-rejected' ? 'rejected'
    : scenario.startsWith('vip') ? 'approved' : 'basic';
  const review = kycPreviewStatus(preview) || initial;
  const submission = review === 'rejected' || review === 'approved' ? {
    type:idTypes[0], first:'Maya', middle:'Reyes', last:'Santos', gender:'Female', birth:'1995-08-16',
    nationality:'Philippines', birthplace:'Quezon City', permanent:'18 Sampaguita Street, Quezon City, Metro Manila',
    same:false, current:'24 Acacia Lane, Makati, Metro Manila',
    photos:{front:'assets/kyc/front.svg', back:'assets/kyc/back.svg', selfie:'assets/kyc/selfie.svg'},
  } : null;
  return {review, submission, draft:null};
}

export function startDraft(kyc) {
  kyc.draft = kyc.submission ? structuredClone(kyc.submission) : {
    type:'', photos:{}, nationality:'Philippines', same:true,
  };
}

export function releasePhotos(photos) {
  for (const url of Object.values(photos || {})) {
    if (url.startsWith('blob:')) URL.revokeObjectURL(url);
  }
}

export function discardDraft(kyc) {
  releasePhotos(kyc.draft?.photos);
  kyc.draft = null;
}

export function photosReady(draft) {
  return Boolean(draft.type) && documents(draft.type).every(([key]) => draft.photos[key]);
}

export function hasVerificationChanges(draft, submitted) {
  const normalize = value => typeof value === 'string' ? value.trim() : value;
  return Object.entries(draft).some(([key, value]) => {
    if (key === 'photos') return documents(draft.type).some(([side]) => value[side] !== submitted.photos[side]);
    if (key === 'current' && draft.same) return false;
    return normalize(value) !== normalize(submitted[key]);
  });
}

export function todayInManila() {
  return new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Manila'}).format(new Date());
}

export function validateDetails(data) {
  const errors = {};
  for (const [key, label] of [['first','first name'], ['last','last name'], ['gender','gender'],
    ['birth','date of birth'], ['nationality','nationality'], ['birthplace','place of birth'],
    ['permanent','permanent address'], ['current','current address']]) {
    if (key === 'current' && data.same) continue;
    if (!data[key]?.trim()) errors[key] = (['gender','birth','nationality'].includes(key) ? 'Select' : 'Enter') + ' your ' + label + '.';
    else if (key === 'birth' && data.birth > todayInManila()) errors.birth = 'Select today or an earlier date.';
  }
  return errors;
}
