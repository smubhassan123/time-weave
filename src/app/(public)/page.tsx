import { strings } from '@/shared/strings';

export default function HomePage() {
  return (
    <>
      <h1>{strings.home.heading}</h1>
      <p>{strings.home.placeholder}</p>
    </>
  );
}
