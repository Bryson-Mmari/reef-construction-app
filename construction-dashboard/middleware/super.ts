export default defineNuxtRouteMiddleware(() => {
  const auth = useAuthStore();
  if (!auth.isSuper) return navigateTo('/super/login');
});
