// Roles that hold privileged powers. The product owner confirmed that MFA is
// required for them; the rollout flag lets a deployment enable enforcement
// after everyone has enrolled.
export const MFA_REQUIRED_ROLES = ['OWNER', 'ACCOUNTANT'];

export const mfaPendingFor = (
  role: string,
  mfaEnabledAt: Date | null | undefined
) =>
  process.env.MFA_ENFORCE_PRIVILEGED === 'true' &&
  MFA_REQUIRED_ROLES.includes(role) &&
  !mfaEnabledAt;
