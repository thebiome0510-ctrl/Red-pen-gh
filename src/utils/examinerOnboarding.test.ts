import assert from 'node:assert/strict';
import test from 'node:test';
import {
  emailToAuthExaminerId,
  formatAuthorizedExaminerStatus,
  formatGhanaPhone,
  generateExaminerCode,
  normalizeExaminerEmail,
  resolveEffectiveRole,
  validateAddExaminerInput,
  validateExaminerMomoInput,
} from './examinerOnboarding';

test('normalizeExaminerEmail trims and lowercases email consistently', () => {
  assert.equal(normalizeExaminerEmail('  Kwame.Mensah@WAEC.edu.gh  '), 'kwame.mensah@waec.edu.gh');
});

test('emailToAuthExaminerId matches Firestore rules regex and CEL transform', () => {
  const key = emailToAuthExaminerId('Abigail.Osei+waec@School-GH.org');
  assert.equal(key, 'abigail_osei_waec_school_gh_org');
  assert.match(key, /^[a-zA-Z0-9_-]+$/);
  assert.ok(key.length >= 1 && key.length <= 128);
});

test('validateAddExaminerInput accepts valid English and Core Maths entries with optional NTC license', () => {
  const withoutLicense = validateAddExaminerInput({
    email: '  Examiner.One@gmail.com ',
    fullName: 'Mr. Daniel Owusu',
    subjectSpecialty: 'English Language Paper 2',
  });
  assert.equal(withoutLicense.valid, true);
  if (withoutLicense.valid) {
    assert.equal(withoutLicense.value.email, 'examiner.one@gmail.com');
    assert.equal(withoutLicense.value.emailKey, 'examiner_one_gmail_com');
    assert.equal(withoutLicense.value.ntcLicenseNumber, undefined);
  }

  const withLicense = validateAddExaminerInput({
    email: 'maths.marker@ges.gov.gh',
    fullName: 'Mrs. Akosua Frimpong',
    subjectSpecialty: 'Core Maths Paper 2',
    ntcLicenseNumber: 'NTC-GH-88412',
  });
  assert.equal(withLicense.valid, true);
  if (withLicense.valid) {
    assert.equal(withLicense.value.ntcLicenseNumber, 'NTC-GH-88412');
  }
});

test('validateAddExaminerInput rejects missing email, invalid email, bad subject, or oversized NTC license', () => {
  assert.equal(
    validateAddExaminerInput({
      email: '',
      fullName: 'Valid Name',
      subjectSpecialty: 'English Language Paper 2',
    }).valid,
    false
  );
  assert.equal(
    validateAddExaminerInput({
      email: 'not-an-email',
      fullName: 'Valid Name',
      subjectSpecialty: 'English Language Paper 2',
    }).valid,
    false
  );
  assert.equal(
    validateAddExaminerInput({
      email: 'valid@example.com',
      fullName: 'Valid Name',
      subjectSpecialty: 'Integrated Science Paper 2',
    }).valid,
    false
  );
  assert.equal(
    validateAddExaminerInput({
      email: 'valid@example.com',
      fullName: 'Valid Name',
      subjectSpecialty: 'Core Maths Paper 2',
      ntcLicenseNumber: 'X'.repeat(45),
    }).valid,
    false
  );
});

test('resolveEffectiveRole enforces strict Admin-only Examiner RBAC and instant revocation downgrade', () => {
  // Public user not on allowlist strictly defaults to student
  assert.deepEqual(
    resolveEffectiveRole({ isAdmin: false, authorizedStatus: null }),
    { role: 'student', examinerStatus: 'none' }
  );

  // Pre-added pending examiner automatically assigned examiner role
  assert.deepEqual(
    resolveEffectiveRole({ isAdmin: false, authorizedStatus: 'pending_login' }),
    { role: 'examiner', examinerStatus: 'verified' }
  );

  // Active authorized examiner retains examiner role
  assert.deepEqual(
    resolveEffectiveRole({ isAdmin: false, authorizedStatus: 'active' }),
    { role: 'examiner', examinerStatus: 'verified' }
  );

  // Revoked examiner is immediately downgraded to student
  assert.deepEqual(
    resolveEffectiveRole({ isAdmin: false, authorizedStatus: 'revoked' }),
    { role: 'student', examinerStatus: 'none' }
  );

  // Admin always resolves to admin
  assert.deepEqual(
    resolveEffectiveRole({ isAdmin: true, authorizedStatus: null }),
    { role: 'admin', examinerStatus: 'verified' }
  );
});

test('formatAuthorizedExaminerStatus and generateExaminerCode produce stable labels', () => {
  assert.equal(formatAuthorizedExaminerStatus('pending_login'), 'Pending Login');
  assert.equal(formatAuthorizedExaminerStatus('active'), 'Active');
  assert.equal(formatAuthorizedExaminerStatus('revoked'), 'Revoked');
  assert.match(generateExaminerCode('teacher@waec.edu.gh'), /^EX-GH-\d{3}$/);
});

test('validateAddExaminerInput and validateExaminerMomoInput normalize and validate Ghana MoMo numbers', () => {
  const mtnResult = validateAddExaminerInput({
    email: 'teacher.mtn@waec.edu.gh',
    fullName: 'Mr. Kwabena Mensah',
    subjectSpecialty: 'English Language Paper 2',
    momoNetwork: 'MTN MoMo',
    momoNumber: '024 555 0192',
  });
  assert.equal(mtnResult.valid, true);
  if (mtnResult.valid) {
    assert.equal(mtnResult.value.momoNetwork, 'MTN MoMo');
    assert.equal(mtnResult.value.momoNumber, '0245550192');
    assert.equal(formatGhanaPhone(mtnResult.value.momoNumber), '024 555 0192');
  }

  const telecelResult = validateAddExaminerInput({
    email: 'teacher.telecel@ges.gov.gh',
    fullName: 'Ms. Efua Sackey',
    subjectSpecialty: 'Core Maths Paper 2',
    momoNetwork: 'Telecel Cash',
    momoNumber: '020-811-2233',
  });
  assert.equal(telecelResult.valid, true);
  if (telecelResult.valid) {
    assert.equal(telecelResult.value.momoNetwork, 'Telecel Cash');
    assert.equal(telecelResult.value.momoNumber, '0208112233');
  }

  // Mismatched MTN vs Telecel prefix must be rejected
  assert.equal(validateExaminerMomoInput('MTN MoMo', '0201234567').valid, false);
  assert.equal(validateExaminerMomoInput('Telecel Cash', '0241234567').valid, false);
  // Short / invalid number must be rejected
  assert.equal(validateExaminerMomoInput('MTN MoMo', '024123').valid, false);
  // Invalid network name must be rejected
  assert.equal(validateExaminerMomoInput('AirtelTigo', '0271234567').valid, false);
  // Empty number defaults to valid optional with MTN MoMo
  const omitted = validateExaminerMomoInput(undefined, '');
  assert.equal(omitted.valid, true);
  if (omitted.valid) {
    assert.equal(omitted.network, 'MTN MoMo');
    assert.equal(omitted.number, undefined);
  }
});
