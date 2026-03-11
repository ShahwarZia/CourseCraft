<template>
  <UContainer class="py-20">
    <UCard variant="soft" class="mx-auto max-w-xl">
      <template #header>
        <div class="prose prose-sm dark:prose-invert">
          <h1>{{ t('login_to_coursecraft') }}</h1>
        </div>
      </template>

      <div class="space-y-4">
        <UForm :state @submit="handleLogin">
          <UFormField :label="t('email')" name="email">
            <UInput
              v-model="state.email"
              type="email"
              :placeholder="t('email_address')"
            />
          </UFormField>

          <UButton
            :label="t('get_one_time_access_code')"
            type="submit"
            color="secondary"
          />
        </UForm>
      </div>
    </UCard>
  </UContainer>
</template>

<script setup lang="ts">
const { auth } = useSupabaseClient();
const { t } = useI18n();
const toast = useToast();

const state = reactive({
  email: '',
});

const handleLogin = async () => {
  const { error } = await auth.signInWithOtp({
    email: state.email,
    options: {
      emailRedirectTo: 'http://localhost:3000/',
    },
  });
  if (error) {
    toast.add({
      title: t('login_failed'),
      description: error.message,
      color: 'error',
    });
  } else {
    toast.add({
      title: t('login_email_sent'),
      description: t('check_email_for_magic_link'),
      color: 'success',
    });
  }
};
</script>
