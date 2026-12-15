export const useProtectedImage = () => {
  const auth = useAuthStore();
  const config = useRuntimeConfig();
  const urls = new Map<string, string>();

  const load = async (key: string): Promise<string | null> => {
    if (urls.has(key)) return urls.get(key)!;
    try {
      const res = await fetch(
        `${config.public.apiUrl}/files/download?key=${encodeURIComponent(key)}`,
        { headers: { authorization: `Bearer ${auth.token}` } }
      );
      if (!res.ok) return null;
      const url = URL.createObjectURL(await res.blob());
      urls.set(key, url);
      return url;
    } catch {
      return null;
    }
  };

  onBeforeUnmount(() => {
    for (const u of urls.values()) URL.revokeObjectURL(u);
    urls.clear();
  });

  return { load };
};
