<template>
  <div class="flex min-h-screen items-center justify-center bg-charcoal p-4">
    <div class="w-full max-w-md">
      <div class="mb-6 text-center">
        <div class="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand text-2xl font-black text-charcoal">
          C
        </div>
        <h1 class="text-xl font-bold text-white">Construction Platform</h1>
      </div>
      <div class="card"><slot /></div>
    </div>
  </div>
</template>
