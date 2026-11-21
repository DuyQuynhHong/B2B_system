export interface WorkspaceRecord {
  id: string;
  code: string;
  name: string;
  status: string;
  owner: string;
  updatedAt: string;
}

export interface WorkspaceModule {
  resource: string;
  eyebrow: string;
  title: string;
  description: string;
  columns: readonly string[];
  records: readonly WorkspaceRecord[];
}

export interface WorkspaceRecordInput {
  code: string;
  name: string;
  owner: string;
  status: string;
}
