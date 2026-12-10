import { LoadingArea } from '@/client/components/loading';

/**
 * Weave v2 while the page reads its data: the shell stays, and only the area under the header
 * shows the spinner, whichever state (landing or canvas) is on its way.
 */
export default function Loading() {
  return <LoadingArea fill />;
}
