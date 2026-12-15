export default defineNuxtRouteMiddleware(async () => {
  const auth = useAuthStore();
  // super token is stored in sessionStorage and restored by store state init
  if (!auth.isSuper) return navigateTo('/super/login');
});
