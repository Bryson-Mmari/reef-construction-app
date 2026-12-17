export const useOpenFile = () => {
  const config = useRuntimeConfig();

  const open = async (key: string): Promise<string | null> => {
    const res = await fetch(
      `${config.public.apiUrl}/files/download?key=${encodeURIComponent(key)}`,
      { credentials: 'include' }
    );
    if (!res.ok) return 'Could not open the file.';
    const url = URL.createObjectURL(await res.blob());
    window.open(url, '_blank');
    // The new tab keeps its own copy, so the address can be freed shortly after.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return null;
  };

  return { open };
};
