const P: Record<string, string> = {
  back: 'M15 5l-7 7 7 7', close: 'M6 6l12 12M18 6L6 18', play: 'M8 5.5v13l11-6.5z', stop: 'M7 7h10v10H7z', next: 'M9 5l7 7-7 7', check: 'M5 12.5l4.5 4.5L19 7.5',
  sliders: 'M5 4v7M5 15v5M12 4v3M12 11v9M19 4v10M19 18v2M3 13h4M10 9h4M17 16h4', record: 'M12 12m-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0', trash: 'M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12', share: 'M12 15V4M8 8l4-4 4 4M6 13v6h12v-6',
  more: 'M6 12h.01M12 12h.01M18 12h.01', chart: 'M4 7h16M4 12h16M4 17h16M8 5v14M16 5v14', undo: 'M9 7L5 11l4 4M5 11h9a5 5 0 0 1 0 10h-2', ear: 'M8 10a4 4 0 1 1 8 0c0 3-3 3.5-3 6a2.5 2.5 0 0 1-4.5 1.5M11 10a1.5 1.5 0 1 1 2.5 1', keyboard: 'M4 6h16a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 20 18H4a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 4 6M6.5 10h.01M10.2 10h.01M13.8 10h.01M17.5 10h.01M8 14.3h8', hand: 'M8 12V6a1.5 1.5 0 0 1 3 0v5M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V6a1.5 1.5 0 0 1 3 0v8c0 4-2 6-5.5 6S7 18 5 14.5c-.8-1.5 1-2.700 2.200-1.5L8 14',
};
export function Icon({ name }: { name: keyof typeof P | string }) {
  const fill = name === 'play' || name === 'stop' || name === 'record';
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={fill ? 1 : name === 'more' ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round"><path d={P[name]} /></svg>;
}
