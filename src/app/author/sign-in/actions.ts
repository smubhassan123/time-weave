'use server';

import { redirect } from 'next/navigation';

import { signIn } from '@/server/auth';

/** The sign-in form's action: on success the author goes to the workspace, otherwise back with an error code. */
export async function signInAction(formData: FormData): Promise<void> {
  const result = await signIn({
    email: formData.get('email'),
    password: formData.get('password'),
  });
  redirect(result.ok ? '/author' : `/author/sign-in?error=${result.error}`);
}
