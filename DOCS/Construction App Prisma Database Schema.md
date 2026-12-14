# Construction Tracking App: Prisma Database Schema

This schema defines the PostgreSQL database for the multi-company construction tracking platform, written for Prisma with the PostGIS extension for location checks. Every business table carries a company ID so one company can never see another company's data.

## Setup notes

- IDs are UUIDs, so phones can create records offline and sync later without clashes.
- Money is stored as Decimal, in Tanzanian shillings by default.
- Site and photo locations are stored as latitude and longitude, plus a PostGIS point added through a raw SQL migration for distance checks.
- Add PostgreSQL row-level security on company ID as a second lock behind the server checks.

## Schema

```prisma
generator client {
  provider        = "prisma-client-js"
  previewFeatures = ["postgresqlExtensions"]
}

datasource db {
  provider   = "postgresql"
  url        = env("DATABASE_URL")
  extensions = [postgis]
}

// ---------- Enums ----------

enum Role {
  OWNER
  ENGINEER
  SUPERVISOR
  ACCOUNTANT
  WORKER
  CLIENT
}

enum ClientType {
  PERSON
  COMPANY
}

enum ProjectType {
  HOUSE
  ROAD
  COMMERCIAL
  OTHER
}

enum ProjectPhase {
  PLANNING
  SIGNING
  CONSTRUCTION
  HANDOVER
  COMPLETED
}

enum DocumentCategory {
  BLUEPRINT
  MEASUREMENT
  QUOTATION
  BUDGET
  CONTRACT
  PERMIT
  OTHER
}

enum DocumentStatus {
  DRAFT
  SENT
  SIGNED
  REJECTED
}

enum WorkStatus {
  NOT_STARTED
  IN_PROGRESS
  DONE
  DELAYED
}

enum ReportStatus {
  PENDING_REVIEW
  APPROVED
  REJECTED
}

enum MediaType {
  PHOTO
  VIDEO
  FILE
}

enum InviteStatus {
  PENDING
  USED
  CANCELLED
  EXPIRED
}

// ---------- Company and users ----------

model Company {
  id         String   @id @default(uuid())
  name       String
  logoUrl    String?
  phone      String?
  email      String?
  currency   String   @default("TZS")
  plan       String   @default("free")
  createdAt  DateTime @default(now())

  users        User[]
  clients      Client[]
  projects     Project[]
  invitations  Invitation[]
}

model User {
  id           String   @id @default(uuid())
  companyId    String
  fullName     String
  phone        String?
  email        String?
  passwordHash String?   // optional, because Google users have no password
  googleId     String?   @unique
  role         Role
  isActive     Boolean  @default(true)
  language     String   @default("en") // en or sw
  createdAt    DateTime @default(now())

  company      Company  @relation(fields: [companyId], references: [id])
  client       Client?  @relation(fields: [clientId], references: [id])
  clientId     String?  // set when the user is a client login

  projectMembers ProjectMember[]
  assignedTasks  Task[]          @relation("TaskAssignee")
  reports        ProgressReport[]
  invitesCreated Invitation[]    @relation("InviteCreator")
  expenses       Expense[]

  @@unique([companyId, email])
  @@unique([companyId, phone])
  @@index([companyId])
}

model Invitation {
  id          String       @id @default(uuid())
  companyId   String
  projectId   String?      // optional: limits the invited person to one project
  role        Role
  codeHash    String       @unique // store only a hash of the short code
  status      InviteStatus @default(PENDING)
  maxUses     Int          @default(1)
  usedCount   Int          @default(0)
  expiresAt   DateTime
  createdById String
  createdAt   DateTime     @default(now())

  company     Company      @relation(fields: [companyId], references: [id])
  project     Project?     @relation(fields: [projectId], references: [id])
  createdBy   User         @relation("InviteCreator", fields: [createdById], references: [id])

  @@index([companyId])
}

model Client {
  id        String     @id @default(uuid())
  companyId String
  type      ClientType
  name      String
  phone     String?
  email     String?
  address   String?
  createdAt DateTime   @default(now())

  company   Company    @relation(fields: [companyId], references: [id])
  projects  Project[]
  users     User[]

  @@index([companyId])
}

// ---------- Projects ----------

model Project {
  id          String       @id @default(uuid())
  companyId   String
  clientId    String
  name        String
  type        ProjectType
  phase       ProjectPhase @default(PLANNING)
  description String?
  siteLat     Float
  siteLng     Float
  siteRadiusM Int          @default(200) // allowed distance for photo checks
  totalBudget Decimal      @db.Decimal(15, 2)
  startDate   DateTime?
  endDate     DateTime?
  signedAt    DateTime?    // construction may start only after this is set
  createdAt   DateTime     @default(now())

  company     Company      @relation(fields: [companyId], references: [id])
  client      Client       @relation(fields: [clientId], references: [id])

  members     ProjectMember[]
  documents   Document[]
  stages      Stage[]
  budgetLines BudgetLine[]
  expenses    Expense[]
  invitations Invitation[]

  @@index([companyId])
  @@index([clientId])
}

model ProjectMember {
  id        String  @id @default(uuid())
  projectId String
  userId    String
  role      Role

  project   Project @relation(fields: [projectId], references: [id])
  user      User    @relation(fields: [userId], references: [id])

  @@unique([projectId, userId])
}

// ---------- Documents ----------

model Document {
  id          String           @id @default(uuid())
  companyId   String
  projectId   String
  category    DocumentCategory
  title       String
  version     Int              @default(1)
  fileUrl     String
  status      DocumentStatus   @default(DRAFT)
  isCurrent   Boolean          @default(true)
  signedAt    DateTime?
  uploadedBy  String
  createdAt   DateTime         @default(now())

  project     Project          @relation(fields: [projectId], references: [id])

  @@index([companyId])
  @@index([projectId, category])
}

// ---------- Budget and expenses ----------

model BudgetLine {
  id            String   @id @default(uuid())
  companyId     String
  projectId     String
  stageId       String?  // optional: budget for one stage
  category      String   // materials, labour, equipment, permits
  description   String?
  plannedAmount Decimal  @db.Decimal(15, 2)
  createdAt     DateTime @default(now())

  project       Project  @relation(fields: [projectId], references: [id])
  stage         Stage?   @relation(fields: [stageId], references: [id])
  expenses      Expense[]
  changes       BudgetChange[]

  @@index([companyId])
  @@index([projectId])
}

model BudgetChange {
  id           String   @id @default(uuid())
  companyId    String
  budgetLineId String
  oldAmount    Decimal  @db.Decimal(15, 2)
  newAmount    Decimal  @db.Decimal(15, 2)
  reason       String
  changedBy    String
  createdAt    DateTime @default(now())

  budgetLine   BudgetLine @relation(fields: [budgetLineId], references: [id])
}

model Expense {
  id           String   @id @default(uuid())
  companyId    String
  projectId    String
  budgetLineId String?
  amount       Decimal  @db.Decimal(15, 2)
  description  String
  receiptUrl   String?
  spentOn      DateTime
  recordedById String
  createdAt    DateTime @default(now())

  project      Project     @relation(fields: [projectId], references: [id])
  budgetLine   BudgetLine? @relation(fields: [budgetLineId], references: [id])
  recordedBy   User        @relation(fields: [recordedById], references: [id])

  @@index([companyId])
  @@index([projectId])
}

// ---------- Construction work ----------

model Stage {
  id          String     @id @default(uuid())
  companyId   String
  projectId   String
  name        String     // foundation, walls, roofing, finishing
  position    Int
  status      WorkStatus @default(NOT_STARTED)
  startDate   DateTime?
  endDate     DateTime?

  project     Project    @relation(fields: [projectId], references: [id])
  tasks       Task[]
  budgetLines BudgetLine[]

  @@index([companyId])
  @@index([projectId, position])
}

model Task {
  id          String     @id @default(uuid())
  companyId   String
  stageId     String
  assigneeId  String?
  title       String
  description String?
  status      WorkStatus @default(NOT_STARTED)
  dueDate     DateTime?
  createdAt   DateTime   @default(now())

  stage       Stage      @relation(fields: [stageId], references: [id])
  assignee    User?      @relation("TaskAssignee", fields: [assigneeId], references: [id])
  reports     ProgressReport[]

  @@index([companyId])
  @@index([stageId])
  @@index([assigneeId])
}

model ProgressReport {
  id               String       @id @default(uuid())
  companyId        String
  taskId           String
  authorId         String
  notes            String?
  capturedAt       DateTime     // phone time at capture
  receivedAt       DateTime     @default(now()) // server time at upload
  captureLat       Float
  captureLng       Float
  distanceFromSite Float?       // metres, calculated on the server
  locationVerified Boolean      @default(false)
  mockLocation     Boolean      @default(false)
  status           ReportStatus @default(PENDING_REVIEW)

  task             Task         @relation(fields: [taskId], references: [id])
  author           User         @relation(fields: [authorId], references: [id])
  media            Media[]

  @@index([companyId])
  @@index([taskId])
}

model Media {
  id         String    @id @default(uuid())
  companyId  String
  reportId   String
  type       MediaType
  fileUrl    String
  thumbUrl   String?
  capturedAt DateTime
  createdAt  DateTime  @default(now())

  report     ProgressReport @relation(fields: [reportId], references: [id])

  @@index([companyId])
  @@index([reportId])
}
```

## What each part does

- **Company and User**: users belong to one company, carry a role, and can sign in with phone and password or with Google.
- **Invitation**: an admin creates a code or link with a role, an expiry and a use limit. It can be tied to one project so a worker or client sees only that project. Only a hash of the code is stored.
- **Client**: a person or a company that owns projects. A client login is a user linked to a client record.
- **Project and ProjectMember**: holds the site location, allowed photo distance, total budget and phase. Members control who sees which project.
- **Document**: versioned files with a status from draft to signed.
- **BudgetLine, BudgetChange, Expense**: planned amounts per category, a history of budget changes, and money actually spent, so planned versus spent can be shown per category and per stage.
- **Stage, Task, ProgressReport, Media**: the construction work, with location and time stamps on every report.

## Next steps

1. Run the first Prisma migration and add the PostGIS point column and row-level security through raw SQL.
2. Design permissions per role. CASL is the likely tool.
3. Build the invitation and Google sign-in flow.
