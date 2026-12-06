import { addAuthorHadithCollection } from '@/server/author';
import { authorRoute } from '@/server/http';
import { newHadithCollectionSchema } from '@/shared/model';

/** Adds a hadith collection the author's passages can name (M54, FU-189). */
export const POST = authorRoute({ body: newHadithCollectionSchema }, ({ author, body }) =>
  addAuthorHadithCollection(author.db, body),
);
