export const useUpload = () => {
  const config = useRuntimeConfig();
  const { csrfHeaders } = useWebSession();

  const upload = async (
    file: File,
    kind: 'document' | 'receipt' | 'photo' | 'video',
    projectId: string
  ): Promise<string> => {
    const MAX_MB = 25;
    if (file.size > MAX_MB * 1024 * 1024) throw new Error(`The file is larger than ${MAX_MB} MB`);

    const body = new FormData();
    body.append('file', file);
    body.append('kind', kind);
    body.append('projectId', projectId);

    const res = await fetch(
      `${config.public.apiUrl}/files/upload?kind=${encodeURIComponent(kind)}`,
      {
        method: 'POST',
        credentials: 'include',
        headers: csrfHeaders(),
        body,
      }
    );

    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((json as any).error || 'Upload failed');
    return (json as any).fileUrl as string;
  };

  return { upload };
};
