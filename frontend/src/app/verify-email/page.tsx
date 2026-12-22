import { Suspense } from 'react';
import VerifyEmailStatus from './VerifyEmailStatus';

type VerifyEmailPageProps = {
  searchParams: Promise<{ token?: string | string[] }>;
};

export default function VerifyEmailPage({ searchParams }: VerifyEmailPageProps) {
  return (
    <Suspense fallback={<VerifyEmailStatus token={null} pending />}>
      <VerifyEmailContent searchParams={searchParams} />
    </Suspense>
  );
}

async function VerifyEmailContent({ searchParams }: VerifyEmailPageProps) {
  const { token } = await searchParams;
  return <VerifyEmailStatus token={Array.isArray(token) ? (token[0] ?? null) : (token ?? null)} />;
}