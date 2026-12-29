export default defineNuxtRouteMiddleware(async () => {
  const auth = useAuthStore();
  if (!auth.ready) await auth.restore();
  if (auth.role !== 'OWNER') return navigateTo('/');
});
