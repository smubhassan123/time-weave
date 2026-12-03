'use client';

import { useEffect, useState } from 'react';

import { authorApi } from './author-api';

/**
 * Whether the person viewing a public page is the signed-in author. Public pages are cached per
 * release and never read cookies, so the page cannot know: it asks the author API after it has
 * loaded, and only a 200 turns the author's buttons on. Everyone else sees nothing different.
 */
export function useIsAuthor(): boolean {
  const [isAuthor, setIsAuthor] = useState(false);
  useEffect(() => {
    let current = true;
    void authorApi.session().then((result) => {
      if (current) {
        setIsAuthor(result.ok);
      }
    });
    return () => {
      current = false;
    };
  }, []);
  return isAuthor;
}
