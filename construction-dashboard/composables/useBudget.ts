export const useBudget = () => {
  const { request } = useApi();

  const load = (projectId: string) =>
    request(
      `query($id: ID!) {
        budgetSummary(projectId: $id) {
          totalBudget totalPlanned totalSpent unallocated
          lines { id category description plannedAmount spentAmount remaining stageId }
        }
        expenses(projectId: $id, take: 100) {
          id amount description receiptUrl spentOn budgetLineId
        }
        budgetChanges(projectId: $id, take: 50) {
          id category oldAmount newAmount reason changedByName createdAt
        }
        stages(projectId: $id) { id name }
      }`,
      { id: projectId }
    );

  const addLine = (input: {
    projectId: string;
    category: string;
    description?: string | null;
    plannedAmount: string;
    stageId?: string | null;
  }) =>
    request(`mutation($input: BudgetLineInput!) { createBudgetLine(input: $input) { id } }`, {
      input,
    });

  const changeLine = (id: string, newAmount: string, reason: string) =>
    request(
      `mutation($id: ID!, $newAmount: String!, $reason: String!) {
        changeBudgetLine(id: $id, newAmount: $newAmount, reason: $reason) { id }
      }`,
      { id, newAmount, reason }
    );

  const addExpense = (input: {
    projectId: string;
    budgetLineId?: string | null;
    amount: string;
    description: string;
    receiptUrl?: string | null;
    spentOn: string;
  }) =>
    request(`mutation($input: ExpenseInput!) { addExpense(input: $input) { id } }`, { input });

  return { load, addLine, changeLine, addExpense };
};
