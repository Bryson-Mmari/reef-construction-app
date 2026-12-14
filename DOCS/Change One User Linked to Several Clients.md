# Change: One User Linked to Several Clients

A person can now represent more than one client. For example, a man logs in for his office, which is a company client, and also for his own home project, which is a personal client, using one account. This file lists only the changes. Earlier documents are unchanged.

## 1. Schema change

Remove the single `clientId` from `User` and add a link table. Each row says that one user represents one client.

```prisma
model User {
  // remove: clientId String? and the client relation
  clientLinks ClientUser[]
  // all other fields stay the same
}

model Client {
  // remove: users User[]
  userLinks ClientUser[]
  // all other fields stay the same
}

model ClientUser {
  id        String   @id @default(uuid())
  companyId String
  userId    String
  clientId  String
  title     String?  // for example: Finance manager, Owner
  isActive  Boolean  @default(true)
  createdAt DateTime @default(now())

  user      User     @relation(fields: [userId], references: [id])
  client    Client   @relation(fields: [clientId], references: [id])

  @@unique([userId, clientId])
  @@index([companyId])
  @@index([clientId])
}
```

Run the migration.

```bash
npx prisma migrate dev --name client_user_links
```

If you already have client users, create the migration with `--create-only` and add SQL that copies each old `clientId` into a new `ClientUser` row before dropping the column.

## 2. Which company do the projects belong to

The client's projects always belong to the construction company that created them, so the company ID on `ClientUser` is the construction company's ID. The user keeps one company for the whole account.

If the same person later wants to use a different construction company, that is a second account for now, with the same Google login not allowed twice. A future version can add multi-company membership. This change covers one construction company with several client records.

## 3. Invitations for clients

Add an optional client to the invitation, so the code links the new person to the right client record.

```prisma
model Invitation {
  // existing fields stay the same
  clientId String?
}
```

In `createInvitation`, when the role is CLIENT, require `clientId` and check that it belongs to the caller's company.

```ts
if (input.role === 'CLIENT') {
  if (!input.clientId) throw fail('Choose the client for this invitation');
  const client = await ctx.prisma.client.findFirst({
    where: { id: input.clientId, companyId: ctx.user.companyId },
  });
  if (!client) throw fail('Client not found', 'NOT_FOUND');
}
```

Add `clientId: ID` to `CreateInvitationInput`, and save it on the invitation.

## 4. Joining when the person already has an account

The man already has an account from his office invitation, and now receives a second code for his personal client record. He must not create a duplicate account. Add a new mutation for a logged-in user to accept another code.

```ts
acceptInvitation(code: String!): User!
```

```ts
acceptInvitation: async (_: unknown, { code }: any, ctx: Context) => {
  const { user } = requireUser(ctx);

  const invite = await ctx.prisma.invitation.findUnique({
    where: { codeHash: hashCode(code) },
  });
  if (
    !invite ||
    invite.status !== 'PENDING' ||
    invite.expiresAt < new Date() ||
    invite.usedCount >= invite.maxUses ||
    invite.companyId !== user.companyId ||
    invite.role !== 'CLIENT' ||
    !invite.clientId
  ) {
    throw fail('This code is invalid, expired, or not for your account');
  }

  await ctx.prisma.$transaction(async (tx) => {
    await tx.clientUser.upsert({
      where: { userId_clientId: { userId: user.userId, clientId: invite.clientId! } },
      update: { isActive: true },
      create: {
        companyId: user.companyId,
        userId: user.userId,
        clientId: invite.clientId!,
      },
    });
    const used = invite.usedCount + 1;
    await tx.invitation.update({
      where: { id: invite.id },
      data: { usedCount: used, status: used >= invite.maxUses ? 'USED' : 'PENDING' },
    });
  });

  return ctx.prisma.user.findUniqueOrThrow({ where: { id: user.userId } });
},
```

In `joinWithCode`, for a CLIENT invitation, also create the `ClientUser` row for the new user, using the invitation's `clientId`.

```ts
if (invite.role === 'CLIENT' && invite.clientId) {
  await tx.clientUser.create({
    data: {
      companyId: invite.companyId,
      userId: created.id,
      clientId: invite.clientId,
    },
  });
}
```

If someone tries `joinWithCode` with a phone or Google account that already exists, the error should say to log in first and use the accept option instead. The app can show this as a friendly message.

## 5. Permissions

In `src/abilities/defineAbility.ts`, change the ability user type so it holds a list of client IDs.

```ts
export type AbilityUser = {
  userId: string;
  companyId: string;
  role: string;
  companyWide: boolean;
  projectIds: string[];
  clientIds: string[]; // replaces clientId
};
```

Change the client rules to use the list.

```ts
if (u.role === 'CLIENT' && u.clientIds.length > 0) {
  const clientProjects = { companyId: u.companyId, clientId: { in: u.clientIds } };
  can('read', 'Project', clientProjects);
  can('read', 'Stage', inMyProjects);
  can('read', 'Document', { ...inMyProjects, status: 'SIGNED' });
  can('read', 'ProgressReport', { companyId: u.companyId, status: 'APPROVED' });
  return build();
}
```

For clients, the project list for the rules must come from their client records, not from project membership. In `src/context.ts`, load the active links and the projects of those clients.

```ts
const links = await prisma.clientUser.findMany({
  where: { userId: dbUser.id, isActive: true },
  select: { clientId: true },
});
const clientIds = links.map((l) => l.clientId);

let projectIds = dbUser.projectMembers.map((m) => m.projectId);
if (dbUser.role === 'CLIENT' && clientIds.length > 0) {
  const clientProjects = await prisma.project.findMany({
    where: { companyId: dbUser.companyId, clientId: { in: clientIds } },
    select: { id: true },
  });
  projectIds = [...projectIds, ...clientProjects.map((p) => p.id)];
}

const ability = defineAbilityFor({ ...user, projectIds, clientIds });
```

Because links are read from the database on every request, removing a link takes effect immediately.

## 6. Removing access

When the man leaves his office, an owner or engineer removes only that link. His own home project stays.

```ts
unlinkClientUser(userId: ID!, clientId: ID!): Boolean!
```

```ts
unlinkClientUser: async (_: unknown, { userId, clientId }: any, ctx: Context) => {
  const { user } = requireUser(ctx);
  if (!['OWNER', 'ENGINEER'].includes(user.role)) throw forbid();
  const result = await ctx.prisma.clientUser.updateMany({
    where: { userId, clientId, companyId: user.companyId },
    data: { isActive: false },
  });
  return result.count > 0;
},
```

The row is deactivated instead of deleted, so you keep a record of who had access and when.

## 7. What the app shows

- After login, a client sees every project from all linked clients, grouped by client name, for example Office Building under Kilimo Ltd and My House under Personal.
- The client can tap a client name to filter projects.
- A new code is entered in a Join another client screen inside the app, which calls the accept mutation.

## 8. Test it

1. Create two clients in one company: a company client and a personal client, each with a project.
2. Invite a person as CLIENT for the company client and join with the code. They see only the office project.
3. Create a second invitation for the personal client. While logged in as that person, accept it. They now see both projects.
4. Unlink the office client. They now see only the home project.
5. A client user of another construction company sees nothing from this one.
