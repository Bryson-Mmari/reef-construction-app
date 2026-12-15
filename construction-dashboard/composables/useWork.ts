export const useWork = () => {
  const { request } = useApi();

  const createStage = (input: {
    projectId: string;
    name: string;
    position?: number | null;
    startDate?: string | null;
    endDate?: string | null;
  }) => request(`mutation($input: StageInput!) { createStage(input: $input) { id } }`, { input });

  const updateStage = (id: string, patch: { name?: string; status?: string }) =>
    request(
      `mutation($id: ID!, $name: String, $status: WorkStatus) {
        updateStage(id: $id, name: $name, status: $status) { id name status }
      }`,
      { id, ...patch }
    );

  const createTask = (input: {
    stageId: string;
    title: string;
    description?: string | null;
    assigneeId?: string | null;
    priority?: number;
    dueDate?: string | null;
  }) => request(`mutation($input: TaskInput!) { createTask(input: $input) { id } }`, { input });

  const assignTask = (id: string, assigneeId: string | null) =>
    request(
      `mutation($id: ID!, $assigneeId: ID) {
        assignTask(id: $id, assigneeId: $assigneeId) { id }
      }`,
      { id, assigneeId }
    );

  const setTaskStatus = (id: string, status: string) =>
    request(
      `mutation($id: ID!, $status: WorkStatus!) {
        updateTaskStatus(id: $id, status: $status) { id status }
      }`,
      { id, status }
    );

  return { createStage, updateStage, createTask, assignTask, setTaskStatus };
};
