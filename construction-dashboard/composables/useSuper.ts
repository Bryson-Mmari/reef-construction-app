export const useSuper = () => {
  const { request } = useApi();
  const call = <T = any>(query: string, variables: Record<string, unknown> = {}) =>
    request<T>(query, variables, { super: true });

  const overview = () =>
    call(`query {
      platformOverview {
        totalCompanies activeCompanies totalUsers totalProjects activeProjects
        reportsToday newCompaniesThisMonth
        recentActivity { id action companyName superAdminName createdAt }
      }
    }`);

  const companies = (search: string | null, skip: number, take: number) =>
    call(
      `query($search: String, $skip: Int, $take: Int) {
        companies(search: $search, skip: $skip, take: $take) {
          id name isActive userCount projectCount lastActivityAt
        }
      }`,
      { search: search || null, skip, take }
    );

  const openCompany = (companyId: string, reason: string) =>
    call(
      `query($companyId: ID!, $reason: String) {
        companyDetail(companyId: $companyId, reason: $reason) {
          id name isActive sessionId sessionExpiresAt
          users { id firstName lastName phone email role isActive }
          projects { id name type phase progressPercent client { name } }
        }
      }`,
      { companyId, reason }
    );

  const setActive = (companyId: string, sessionId: string, active: boolean, reason: string) =>
    call(
      `mutation($companyId: ID!, $sessionId: ID!, $active: Boolean!, $reason: String!) {
        setCompanyActive(companyId: $companyId, sessionId: $sessionId, active: $active, reason: $reason) {
          id isActive
        }
      }`,
      { companyId, sessionId, active, reason }
    );

  const endSession = (sessionId: string) =>
    call(`mutation($sessionId: ID!) { endSupportSession(sessionId: $sessionId) }`, { sessionId });

  const audit = (f: {
    companyId?: string | null;
    action?: string | null;
    hideRoutine?: boolean;
    skip?: number;
    take?: number;
  }) =>
    call(
      `query($companyId: ID, $action: String, $hideRoutine: Boolean, $skip: Int, $take: Int) {
        auditLogs(companyId: $companyId, action: $action, hideRoutine: $hideRoutine, skip: $skip, take: $take) {
          id action companyId companyName superAdminName targetType targetId
          details ipAddress createdAt
        }
      }`,
      {
        companyId: f.companyId || null,
        action: f.action || null,
        hideRoutine: f.hideRoutine ?? false,
        skip: f.skip ?? 0,
        take: f.take ?? 51,
      }
    );

  const taxPacks = () =>
    call(`query {
      taxRulePacks {
        id jurisdiction code name version reviewStatus effectiveFrom effectiveTo
        publishedAt sourceLegislation sourceUrl
      }
    }`);

  const createTaxRulePack = (input: Record<string, unknown>) =>
    call(`mutation($input: TaxRulePackInput!) { createTaxRulePack(input: $input) { id } }`, { input });

  const addTaxCodeVersion = (input: Record<string, unknown>) =>
    call(`mutation($input: TaxCodeVersionInput!) { addTaxCodeVersion(input: $input) { id } }`, { input });

  const publishTaxRulePack = (id: string) =>
    call(`mutation($id: ID!) { publishTaxRulePack(id: $id) { id } }`, { id });

  return {
    overview,
    companies,
    openCompany,
    setActive,
    endSession,
    audit,
    taxPacks,
    createTaxRulePack,
    addTaxCodeVersion,
    publishTaxRulePack,
  };
};
