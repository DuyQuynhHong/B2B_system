import { Workspace } from '@/components/workspace';

export default async function WorkspacePage({
  params,
}: {
  params: Promise<{ segments?: string[] }>;
}) {
  const { segments = [] } = await params;

  return <Workspace resource={segments[0]} recordId={segments[1]} />;
}
