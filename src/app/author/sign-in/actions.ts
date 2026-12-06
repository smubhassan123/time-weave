'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

import { signIn, signInAllowed } from '@/server/auth';
import { clientIp } from '@/server/helpers/client-ip';

/** The sign-in form's action: on success the author goes to the workspace, otherwise back with an error code. */
export async function signInAction(formData: FormData): Promise<void> {
  if (!signInAllowed(clientIp(await headers()))) {
    redirect('/author/sign-in?error=too_many');
  }
  const result = await signIn({
    email: formData.get('email'),
    password: formData.get('password'),
  });
  redirect(result.ok ? '/author' : `/author/sign-in?error=${result.error}`);
}
