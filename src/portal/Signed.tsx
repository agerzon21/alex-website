import { useEffect, useState } from 'react';
import Signed, { type SignedCopy } from '../shared/Signed';
import { ApiError, call } from './api';
import { Dots, Go, Top } from './ui';

/** "Your signed copy": the record of a proposal they accepted (server/signed.ts). Only their own; any other number is simply not found. */
export default function SignedHere({ id }: { id: number }) {
  const [c, setC] = useState<SignedCopy | null>(null), [err, setErr] = useState(''), [n, again] = useState(0);
  useEffect(() => { let on = true; setErr(''); call<SignedCopy>(`signed/${id}`).then((x) => on && setC(x), (e: ApiError) => on && setErr(e.message)); return () => { on = false; }; }, [id, n]);
  return <>
    <Top back={[`#proposal/${id}`, 'Your proposal']} title="Your signed copy" sub="What you accepted, exactly as it was kept. Print it or save it as a PDF." />
    <div className="wide body signed-body">{c ? <Signed copy={c} mine /> : err ? <><p className="err" role="alert">{err}</p><p><Go onClick={() => again((x) => x + 1)}>Try again</Go></p></> : <p role="status"><Dots /></p>}</div>
  </>;
}
