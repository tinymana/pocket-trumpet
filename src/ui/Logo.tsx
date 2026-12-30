import { HORN, LOCKUP, WORDMARK } from './logo-paths';
export function Logo({ className }: { className?: string }) {
  return <svg className={className} viewBox={`0 0 ${LOCKUP.w} ${LOCKUP.h}`} role="img" aria-label="Pocket Trumpet"><path fill="#ffb105" transform={`translate(${LOCKUP.horn[0]} 0)`} d={HORN.d} /><path fill="#fff" transform={`translate(0 ${LOCKUP.word[1]})`} d={WORDMARK.d} /></svg>;
}
export function Wordmark({ className }: { className?: string }) { return <svg className={className} viewBox={`0 0 ${WORDMARK.w} ${WORDMARK.h}`} aria-hidden="true"><path fill="currentColor" d={WORDMARK.d} /></svg>; }
