export const useAuditText = () => {
  const labels: Record<string, string> = {
    SUPER_LOGIN: 'Signed in',
    SUPER_LOGIN_CODE_SENT: 'Login code sent',
    VIEW_OVERVIEW: 'Viewed the platform overview',
    LIST_COMPANIES: 'Browsed the company list',
    VIEW_COMPANY: 'Opened a company',
    DISABLE_COMPANY: 'Suspended a company',
    ENABLE_COMPANY: 'Reactivated a company',
    END_SUPPORT_SESSION: 'Ended a support session',
  };
  const text = (action: string) => labels[action] ?? action;
  const isChange = (action: string) => ['DISABLE_COMPANY', 'ENABLE_COMPANY'].includes(action);
  return { text, isChange, actions: Object.keys(labels) };
};
