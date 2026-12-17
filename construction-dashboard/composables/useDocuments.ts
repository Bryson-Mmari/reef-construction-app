export const useDocuments = () => {
  const { request } = useApi();

  const list = (projectId: string) =>
    request(
      `query($id: ID!) {
        documents(projectId: $id, take: 100) {
          id category title version fileUrl status isCurrent
          signedAt signedByName signedNote createdAt
        }
      }`,
      { id: projectId }
    );

  const versions = (projectId: string, category: string, title: string) =>
    request(
      `query($projectId: ID!, $category: DocumentCategory!, $title: String!) {
        documentVersions(projectId: $projectId, category: $category, title: $title) {
          id version status fileUrl isCurrent uploadedByName signedAt createdAt
        }
      }`,
      { projectId, category, title }
    );

  const save = (input: {
    projectId: string;
    category: string;
    title: string;
    fileUrl: string;
  }) =>
    request(`mutation($input: DocumentInput!) { uploadDocument(input: $input) { id version } }`, {
      input,
    });

  const setStatus = (id: string, status: string, note?: string | null) =>
    request(
      `mutation($id: ID!, $status: DocumentStatus!, $note: String) {
        changeDocumentStatus(id: $id, status: $status, note: $note) { id status }
      }`,
      { id, status, note: note ?? null }
    );

  return { list, versions, save, setStatus };
};
