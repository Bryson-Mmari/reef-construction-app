export const useTeam = () => {
  const { request } = useApi();

  const people = () =>
    request(`query {
      team(take: 100) {
        id fullName role phone email isActive companyWideAccess
        projects { id name }
      }
    }`);

  const invitations = () =>
    request(`query {
      invitations(take: 100) {
        id role status maxUses usedCount expiresAt createdAt projectName clientName
      }
    }`);

  const invite = (input: {
    role: string;
    projectId?: string | null;
    clientId?: string | null;
    daysValid?: number;
    maxUses?: number;
  }) =>
    request(
      `mutation($input: CreateInvitationInput!) {
        createInvitation(input: $input) { id code role expiresAt }
      }`,
      { input }
    );

  const cancelInvite = (id: string) =>
    request(`mutation($id: ID!) { cancelInvitation(id: $id) }`, { id });

  const setActive = (userId: string, active: boolean) =>
    request(
      `mutation($userId: ID!, $active: Boolean!) { setUserActive(userId: $userId, active: $active) }`,
      { userId, active }
    );

  const setWide = (userId: string, enabled: boolean) =>
    request(
      `mutation($userId: ID!, $enabled: Boolean!) {
        setCompanyWideAccess(userId: $userId, enabled: $enabled) { id }
      }`,
      { userId, enabled }
    );

  const addMember = (projectId: string, userId: string) =>
    request(
      `mutation($projectId: ID!, $userId: ID!) {
        addProjectMember(projectId: $projectId, userId: $userId) { id }
      }`,
      { projectId, userId }
    );

  const removeMember = (projectId: string, userId: string) =>
    request(
      `mutation($projectId: ID!, $userId: ID!) {
        removeProjectMember(projectId: $projectId, userId: $userId)
      }`,
      { projectId, userId }
    );

  return { people, invitations, invite, cancelInvite, setActive, setWide, addMember, removeMember };
};
